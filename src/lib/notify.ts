/**
 * Who to tell about what. Each function only queues emails (see email.ts), so callers can
 * run them inside the same transaction as the change they describe.
 * No Next.js imports, so the background worker can use it.
 */
import type { DatabaseSync } from "node:sqlite";
import { decryptField } from "./crypto";
import { composeEmail, queueEmail } from "./email";
import { distanceKm, geohashNeighbourhood } from "./geo";
import { isVaccinationCurrent, nowLocal } from "./time";
import type { LatLng } from "../types";

type Recipient = { id: number; name: string; email: string };

/** How far lost cat alerts reach. Kept within what a 3×3 block of precision-4 geohash cells always covers. */
export const LOST_ALERT_KM = 10;

/** Owners with a cat going to (and, optionally, waiting for) a meetup who want notifications. */
export function meetupRecipients(db: DatabaseSync, meetupId: number, opts: { includeWaitlist?: boolean; exclude?: number } = {}) {
  const rows = db
    .prepare(
      `SELECT DISTINCT o.id, o.name, o.email FROM owners o
       WHERE o.email IS NOT NULL AND o.email_notifications = 1 AND o.suspended_at IS NULL AND o.id != ?
         AND (o.id IN (SELECT owner_id FROM rsvps WHERE meetup_id = ?)
              ${opts.includeWaitlist ? "OR o.id IN (SELECT owner_id FROM waitlist WHERE meetup_id = ?)" : ""})`,
    )
    .all(...(opts.includeWaitlist ? [opts.exclude ?? -1, meetupId, meetupId] : [opts.exclude ?? -1, meetupId])) as Recipient[];
  return rows;
}

export function notifyMeetup(
  db: DatabaseSync,
  meetupId: number,
  message: { subject: string; lines: string[]; action?: string },
  opts: { includeWaitlist?: boolean; exclude?: number } = {},
) {
  for (const r of meetupRecipients(db, meetupId, opts)) {
    queueEmail(
      db,
      composeEmail({
        to: r.email,
        subject: message.subject,
        greeting: `Hi ${r.name},`,
        lines: message.lines,
        action: { label: message.action ?? "See the meetup", path: `/meetups/${meetupId}` },
      }),
    );
  }
}

/** True if either owner has blocked the other. */
export function isBlockedBetween(db: DatabaseSync, a: number, b: number) {
  return !!db.prepare("SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)").get(a, b, b, a);
}

/**
 * Moves cats from the waitlist into free spots, oldest first, skipping any that are no
 * longer eligible. Call inside a transaction, after spots open up. Returns how many moved.
 */
export function promoteWaitlist(db: DatabaseSync, meetupId: number) {
  const meetup = db
    .prepare("SELECT id, title, host_id, max_cats, starts_at, cancelled_at, requires_vaccination FROM meetups WHERE id = ?")
    .get(meetupId) as
    | { id: number; title: string; host_id: number; max_cats: number; starts_at: string; cancelled_at: string | null; requires_vaccination: number }
    | undefined;
  if (!meetup || meetup.cancelled_at || meetup.starts_at < nowLocal()) return 0;

  let free = meetup.max_cats - (db.prepare("SELECT COUNT(*) AS n FROM rsvps WHERE meetup_id = ?").get(meetupId) as { n: number }).n;
  if (free <= 0) return 0;

  const waiting = db
    .prepare(
      `SELECT w.cat_id, w.owner_id, c.name AS cat_name, c.vaccinated_on, o.name AS owner_name, o.email, o.email_notifications
       FROM waitlist w JOIN cats c ON c.id = w.cat_id JOIN owners o ON o.id = w.owner_id
       WHERE w.meetup_id = ? AND o.suspended_at IS NULL ORDER BY w.created_at`,
    )
    .all(meetupId) as {
    cat_id: number;
    owner_id: number;
    cat_name: string;
    vaccinated_on: string | null;
    owner_name: string;
    email: string | null;
    email_notifications: number;
  }[];

  const moved = new Map<number, { name: string; email: string | null; notify: number; cats: string[] }>();
  for (const w of waiting) {
    if (free <= 0) break;
    if (meetup.requires_vaccination && !isVaccinationCurrent(w.vaccinated_on)) continue;
    if (isBlockedBetween(db, w.owner_id, meetup.host_id)) continue;
    db.prepare("INSERT OR IGNORE INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)").run(meetupId, w.cat_id, w.owner_id);
    db.prepare("DELETE FROM waitlist WHERE meetup_id = ? AND cat_id = ?").run(meetupId, w.cat_id);
    free--;
    const entry = moved.get(w.owner_id) ?? { name: w.owner_name, email: w.email, notify: w.email_notifications, cats: [] };
    entry.cats.push(w.cat_name);
    moved.set(w.owner_id, entry);
  }

  for (const o of moved.values()) {
    if (!o.email || !o.notify) continue;
    queueEmail(
      db,
      composeEmail({
        to: o.email,
        subject: `A spot opened up: ${meetup.title}`,
        greeting: `Hi ${o.name},`,
        lines: [`Purrfect news! ${o.cats.join(" and ")} moved off the waitlist and ${o.cats.length > 1 ? "are" : "is"} now going to "${meetup.title}".`, "Can't make it any more? Please cancel your RSVP so the next cat can go."],
        action: { label: "See the meetup", path: `/meetups/${meetup.id}` },
      }),
    );
  }
  return [...moved.values()].reduce((n, o) => n + o.cats.length, 0);
}

/**
 * Emails owners who asked for lost cat alerts and live within LOST_ALERT_KM of where the
 * cat was last seen. Candidates come from an index range scan on the coarse alert cell;
 * exact distance needs the encrypted location, so only those few rows are decrypted.
 */
export function notifyLostCatNearby(db: DatabaseSync, lost: { id: number; owner_id: number; cat_name: string; at: LatLng }) {
  const cells = geohashNeighbourhood(lost.at, 4);
  const candidates = db
    .prepare(
      `SELECT id, name, email, location_enc FROM owners
       WHERE lost_alerts = 1 AND email IS NOT NULL AND suspended_at IS NULL AND id != ?
         AND (${cells.map(() => "(alert_cell >= ? AND alert_cell < ?)").join(" OR ")})
         AND id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
         AND id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)
       LIMIT 2000`,
    )
    .all(lost.owner_id, ...cells.flatMap((c) => [c, `${c}~`]), lost.owner_id, lost.owner_id) as (Recipient & { location_enc: string })[];

  let sent = 0;
  for (const c of candidates) {
    const json = decryptField(c.location_enc, `owners.location:${c.id}`);
    if (!json) continue;
    const km = distanceKm(lost.at, JSON.parse(json) as LatLng);
    if (km > LOST_ALERT_KM) continue;
    queueEmail(
      db,
      composeEmail({
        to: c.email,
        subject: `🚨 Lost cat near you: ${lost.cat_name}`,
        greeting: `Hi ${c.name},`,
        lines: [
          `${lost.cat_name} has gone missing about ${km < 2 ? "less than 2" : Math.round(km)} km from you.`,
          "Could you keep an eye out, and check sheds, garages and under cars nearby? If you spot them, please add a sighting so their family knows where to look.",
        ],
        action: { label: "See the alert", path: `/lost/${lost.id}` },
      }),
    );
    sent++;
  }
  return sent;
}

/**
 * Cancels a meetup and tells everyone going or waiting. Keeps the row (and RSVPs) so the
 * page can still say what happened. Call inside a transaction. Returns false if it was
 * already cancelled.
 */
export function cancelMeetupNow(db: DatabaseSync, meetupId: number, reason: string, by: "host" | "moderator") {
  const m = db.prepare("SELECT title, starts_at, host_id FROM meetups WHERE id = ? AND cancelled_at IS NULL").get(meetupId) as
    | { title: string; starts_at: string; host_id: number }
    | undefined;
  if (!m) return false;
  db.prepare("UPDATE meetups SET cancelled_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(meetupId);
  notifyMeetup(
    db,
    meetupId,
    {
      subject: `Cancelled: ${m.title}`,
      lines: [
        by === "host"
          ? `Sorry, the host has cancelled "${m.title}" (${m.starts_at.replace("T", " at ")}).`
          : `"${m.title}" (${m.starts_at.replace("T", " at ")}) has been cancelled by Cabin's moderators.`,
        ...(reason ? [`Their note: “${reason}”`] : []),
        "Plenty more playdates to find. Have a look for another one nearby!",
      ],
      action: "Find another meetup",
    },
    // The host cancelled it, so they don't need telling; after a moderator cancels, they do.
    { includeWaitlist: true, exclude: by === "host" ? m.host_id : undefined },
  );
  db.prepare("DELETE FROM waitlist WHERE meetup_id = ?").run(meetupId);
  return true;
}

/** Emails the moderators listed in CABIN_ADMIN_EMAILS (verified accounts only). */
export function notifyAdmins(db: DatabaseSync, subject: string, lines: string[], path: string) {
  const emails = adminEmails();
  if (emails.length === 0) return;
  const admins = db
    .prepare(`SELECT name, email FROM owners WHERE email_verified_at IS NOT NULL AND email IN (${emails.map(() => "?").join(",")})`)
    .all(...emails) as { name: string; email: string }[];
  for (const a of admins) {
    queueEmail(db, composeEmail({ to: a.email, subject, greeting: `Hi ${a.name},`, lines, action: { label: "Open moderation", path } }));
  }
}

export const adminEmails = () =>
  (process.env.CABIN_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
