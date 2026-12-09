/**
 * Background worker, started once per server process from src/instrumentation.ts.
 *
 * - Delivers queued email from the `jobs` outbox, retrying failures with exponential backoff.
 * - Every few minutes, sweeps for day-before meetup reminders and after-meetup check-ins.
 *
 * Both are idempotent: a meetup's reminder_sent_at / checkin_sent_at is set in the same
 * transaction that queues its emails, so a crash or a second worker can't send twice.
 * Jobs are claimed by pushing their run_at forward first (a lease), so if two processes
 * run, only one sends each email.
 *
 * Uses its own database connection; no Next.js imports.
 */
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db";
import { composeEmail, deliverEmail, queueEmail } from "./email";
import { hoursFromNow, nowLocal } from "./time";
import type { Email } from "../types";

const TICK_MS = 15_000;
const SWEEP_EVERY_TICKS = 20; // every 5 minutes
const MAX_ATTEMPTS = 6;

const g = globalThis as unknown as { cabinWorker?: { timer: NodeJS.Timeout } };

export function startWorker() {
  if (g.cabinWorker || process.env.CABIN_DISABLE_WORKER === "1") return;
  const db = openDb();
  let ticks = 0;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      if (ticks++ % SWEEP_EVERY_TICKS === 0) sweep(db);
      await processJobs(db);
    } catch (e) {
      console.error("[worker]", e);
    } finally {
      running = false;
    }
  };
  g.cabinWorker = { timer: setInterval(tick, TICK_MS) };
  g.cabinWorker.timer.unref?.();
  void tick();
}

function transaction(db: DatabaseSync, fn: () => void) {
  db.exec("BEGIN IMMEDIATE");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export async function processJobs(db: DatabaseSync, limit = 25) {
  const due = db
    .prepare(
      `SELECT id, payload, attempts, run_at FROM jobs
       WHERE done_at IS NULL AND failed_at IS NULL AND run_at <= datetime('now')
       ORDER BY run_at LIMIT ?`,
    )
    .all(limit) as { id: number; payload: string; attempts: number; run_at: string }[];

  for (const job of due) {
    // Claim it: only the process whose update matches the old run_at gets to send.
    const claimed = db
      .prepare("UPDATE jobs SET run_at = datetime('now', '+5 minutes') WHERE id = ? AND run_at = ? AND done_at IS NULL")
      .run(job.id, job.run_at);
    if (claimed.changes !== 1) continue;
    try {
      await deliverEmail(JSON.parse(job.payload) as Email);
      db.prepare("UPDATE jobs SET done_at = datetime('now'), attempts = attempts + 1, last_error = NULL WHERE id = ?").run(job.id);
    } catch (e) {
      const attempts = job.attempts + 1;
      const message = e instanceof Error ? e.message.slice(0, 500) : String(e);
      if (attempts >= MAX_ATTEMPTS) {
        db.prepare("UPDATE jobs SET attempts = ?, last_error = ?, failed_at = datetime('now') WHERE id = ?").run(attempts, message, job.id);
        console.error(`[worker] gave up on job ${job.id}: ${message}`);
      } else {
        // 2, 4, 8, 16, 32 minutes.
        db.prepare("UPDATE jobs SET attempts = ?, last_error = ?, run_at = datetime('now', ?) WHERE id = ?").run(
          attempts,
          message,
          `+${2 ** attempts} minutes`,
          job.id,
        );
      }
    }
  }
}

type Attendee = { meetup_id: number; owner_id: number; name: string; email: string; cats: string };

function attendeesOf(db: DatabaseSync, meetupId: number) {
  return db
    .prepare(
      `SELECT r.meetup_id, o.id AS owner_id, o.name, o.email, group_concat(c.name, ' and ') AS cats
       FROM rsvps r JOIN owners o ON o.id = r.owner_id JOIN cats c ON c.id = r.cat_id
       WHERE r.meetup_id = ? AND o.email IS NOT NULL AND o.email_notifications = 1 AND o.suspended_at IS NULL
       GROUP BY o.id`,
    )
    .all(meetupId) as Attendee[];
}

export function sweep(db: DatabaseSync) {
  const now = nowLocal();

  // Day-before reminders.
  const soon = db
    .prepare(
      `SELECT id, title, venue, city, starts_at FROM meetups
       WHERE cancelled_at IS NULL AND reminder_sent_at IS NULL AND starts_at > ? AND starts_at <= ?`,
    )
    .all(now, hoursFromNow(24)) as { id: number; title: string; venue: string; city: string; starts_at: string }[];
  for (const m of soon) {
    transaction(db, () => {
      const updated = db.prepare("UPDATE meetups SET reminder_sent_at = datetime('now') WHERE id = ? AND reminder_sent_at IS NULL").run(m.id);
      if (updated.changes !== 1) return;
      for (const a of attendeesOf(db, m.id)) {
        queueEmail(
          db,
          composeEmail({
            to: a.email,
            subject: `Tomorrow: ${m.title}`,
            greeting: `Hi ${a.name},`,
            lines: [
              `Just a reminder that ${a.cats} ${a.cats.includes(" and ") ? "are" : "is"} going to "${m.title}" at ${m.venue}, ${m.city} (${m.starts_at.replace("T", " at ")}).`,
              "Bring a carrier as a safe space, some water and a favourite toy. And it's always fine to leave early if your cat seems stressed.",
              "Can't make it? Please cancel so a cat on the waitlist can go.",
            ],
            action: { label: "See the meetup", path: `/meetups/${m.id}` },
          }),
        );
      }
    });
  }

  // "How did it go?" check-ins, a few hours after a meetup starts (up to a week later).
  const finished = db
    .prepare(
      `SELECT id, title FROM meetups
       WHERE cancelled_at IS NULL AND checkin_sent_at IS NULL AND starts_at <= ? AND starts_at >= ?`,
    )
    .all(hoursFromNow(-3), hoursFromNow(-24 * 7)) as { id: number; title: string }[];
  for (const m of finished) {
    transaction(db, () => {
      const updated = db.prepare("UPDATE meetups SET checkin_sent_at = datetime('now') WHERE id = ? AND checkin_sent_at IS NULL").run(m.id);
      if (updated.changes !== 1) return;
      for (const a of attendeesOf(db, m.id)) {
        queueEmail(
          db,
          composeEmail({
            to: a.email,
            subject: `How did ${a.cats} do at "${m.title}"?`,
            greeting: `Hi ${a.name},`,
            lines: [
              "We hope it was pawsome! Take ten seconds to tell us how your cat felt. It's private: only you see it, and it helps you pick the right meetups next time.",
            ],
            action: { label: "Check in", path: `/meetups/${m.id}#checkin` },
          }),
        );
      }
    });
  }
}
