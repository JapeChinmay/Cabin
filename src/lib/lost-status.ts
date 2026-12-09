/**
 * Status changes on a lost cat alert: found, closed, reopened.
 *
 * Plain functions over a database connection, with no Next.js imports, so the rules can be
 * tested on an in-memory database. Callers run them inside a transaction (lost-actions.ts),
 * so the status, the timeline post, the counters, the credits and the emails all change
 * together or not at all.
 *
 * Allowed changes: missing → found, missing → closed, and found/closed → missing within
 * REOPEN_DAYS, only for alerts the owner resolved themselves.
 */
import type { DatabaseSync } from "node:sqlite";
import type { FoundVia, PostEvent } from "../types/index.ts";
import { composeEmail, queueEmail } from "./email.ts";
import { FOUND_VIA_LABELS, POST_MAX, postLength, REOPEN_DAYS } from "./posts.ts";

type Result = { ok: true; postId: number } | { ok: false; error: string };
type Me = { id: number; name: string };
type AlertRow = { id: number; cat_id: number; cat_name: string; status: string };

const fail = (error: string): Result => ({ ok: false, error });

const ownAlert = (conn: DatabaseSync, lostId: number, ownerId: number) =>
  conn
    .prepare("SELECT l.id, l.cat_id, c.name AS cat_name, l.status FROM lost_cats l JOIN cats c ON c.id = l.cat_id WHERE l.id = ? AND l.owner_id = ?")
    .get(lostId, ownerId) as AlertRow | undefined;

const blockedBetween = (conn: DatabaseSync, a: number, b: number) =>
  !!conn.prepare("SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)").get(a, b, b, a);

/** Adds a status post (found, closed or reopened) to the alert's timeline. */
function addEventPost(conn: DatabaseSync, lostId: number, authorId: number, event: PostEvent, body: string) {
  const id = Number(
    conn.prepare("INSERT INTO lost_posts (lost_cat_id, author_id, kind, event, body) VALUES (?, ?, 'post', ?, ?)").run(lostId, authorId, event, body)
      .lastInsertRowid,
  );
  conn.prepare("UPDATE lost_posts SET conversation_id = id WHERE id = ?").run(id);
  conn.prepare("UPDATE lost_cats SET post_count = post_count + 1 WHERE id = ?").run(lostId);
  return id;
}

/** Distinct authors of live posts on an alert, other than the owner. */
function authorsOf(conn: DatabaseSync, lostId: number, ownerId: number, sightingsOnly: boolean) {
  return new Set(
    (
      conn
        .prepare(
          `SELECT DISTINCT author_id FROM lost_posts
           WHERE lost_cat_id = ? AND author_id != ? AND deleted_at IS NULL AND removed_at IS NULL ${sightingsOnly ? "AND kind = 'sighting'" : ""}`,
        )
        .all(lostId, ownerId) as { author_id: number }[]
    ).map((r) => r.author_id),
  );
}

/**
 * Marks an alert found: the "is home" post, the status (only from missing), the phone number
 * deleted, helpers recorded and credited (people who posted a sighting, and anyone the owner
 * thanked who posted on the alert), and emails to everyone who posted.
 */
export function markFound(
  conn: DatabaseSync,
  { lostId, me, note, via, thanked }: { lostId: number; me: Me; note: string; via: FoundVia | null; thanked: number[] },
): Result {
  if (postLength(note) > POST_MAX) return fail(`Keep the note to ${POST_MAX} characters.`);
  if (via && !(via in FOUND_VIA_LABELS)) return fail("Pick how they were found, or leave it empty.");
  const lost = ownAlert(conn, lostId, me.id);
  if (!lost) return fail("This alert isn't yours or no longer exists.");
  if (lost.status !== "missing") return fail("This alert is already closed.");

  const postId = addEventPost(conn, lostId, me.id, "found", note);
  const changed = conn
    .prepare(
      `UPDATE lost_cats SET status = 'found', resolved_at = datetime('now'), found_via = ?, resolved_post_id = ?, contact_enc = NULL
       WHERE id = ? AND status = 'missing'`,
    )
    .run(via, postId, lostId).changes;
  // Checked above in the same transaction, so this only fails if something is badly wrong.
  if (changed !== 1) throw new Error(`Alert ${lostId} changed while being marked found`);

  const canThank = authorsOf(conn, lostId, me.id, false);
  const thanks = new Set(thanked.filter((id) => canThank.has(id) && !blockedBetween(conn, me.id, id)));
  const helpers = new Set([...authorsOf(conn, lostId, me.id, true), ...thanks]);
  const add = conn.prepare("INSERT INTO lost_cat_helpers (lost_cat_id, owner_id, thanked) VALUES (?, ?, ?) ON CONFLICT DO NOTHING");
  const credit = conn.prepare("UPDATE owners SET helped_count = helped_count + 1 WHERE id = ?");
  for (const id of helpers) {
    if (add.run(lostId, id, thanks.has(id) ? 1 : 0).changes === 1) credit.run(id);
  }

  notifyFound(conn, { lostId, postId, catName: lost.cat_name, me, note, thanks });
  return { ok: true, postId };
}

/** Emails everyone who posted on the alert; the people the owner thanked get a personal note. */
function notifyFound(conn: DatabaseSync, f: { lostId: number; postId: number; catName: string; me: Me; note: string; thanks: Set<number> }) {
  const people = conn
    .prepare(
      `SELECT DISTINCT o.id, o.name, o.email FROM lost_posts p JOIN owners o ON o.id = p.author_id
       WHERE p.lost_cat_id = ? AND p.deleted_at IS NULL AND p.removed_at IS NULL
         AND o.id != ? AND o.email IS NOT NULL AND o.email_notifications = 1 AND o.suspended_at IS NULL`,
    )
    .all(f.lostId, f.me.id) as { id: number; name: string; email: string }[];
  const quote = f.note ? [`${f.me.name} wrote:`, `“${f.note}”`] : [];
  for (const p of people) {
    const thanked = f.thanks.has(p.id);
    queueEmail(
      conn,
      composeEmail({
        to: p.email,
        subject: thanked ? `💛 You helped bring ${f.catName} home` : `🎉 ${f.catName} is home!`,
        greeting: `Hi ${p.name},`,
        lines: [
          thanked
            ? `${f.me.name} marked ${f.catName} as found and thanked you for helping. That's what neighbours are for. 💛`
            : `Purrfect news: ${f.catName} has been found. Thank you for keeping an eye out and helping look.`,
          ...quote,
        ],
        action: { label: "See the good news", path: `/lost/${f.lostId}/posts/${f.postId}` },
        footer: "notifications",
      }),
    );
  }
}

/** Closes an alert for another reason. The reason is private; the timeline only says it closed. */
export function closeAlert(conn: DatabaseSync, { lostId, ownerId, reason }: { lostId: number; ownerId: number; reason: string }): Result {
  const lost = ownAlert(conn, lostId, ownerId);
  if (!lost) return fail("This alert isn't yours or no longer exists.");
  if (lost.status !== "missing") return fail("This alert is already closed.");
  const postId = addEventPost(conn, lostId, ownerId, "closed", "");
  conn
    .prepare(
      `UPDATE lost_cats SET status = 'closed', resolved_at = datetime('now'), resolved_post_id = ?, resolution_note = ?, contact_enc = NULL
       WHERE id = ? AND status = 'missing'`,
    )
    .run(postId, reason.slice(0, 280), lostId);
  return { ok: true, postId };
}

/**
 * Reopens a found or closed alert within REOPEN_DAYS: a mistaken tap, or the cat got out again.
 * Helpers' credit is taken back and the neighbourhood isn't emailed again. Alerts closed by a
 * moderator have no status post, so they can't be reopened this way.
 */
export function reopenAlert(conn: DatabaseSync, { lostId, ownerId }: { lostId: number; ownerId: number }): Result {
  const lost = conn
    .prepare(
      `SELECT cat_id, status, resolved_post_id, resolved_at > datetime('now', ?) AS recent
       FROM lost_cats WHERE id = ? AND owner_id = ?`,
    )
    .get(`-${REOPEN_DAYS} days`, lostId, ownerId) as { cat_id: number; status: string; resolved_post_id: number | null; recent: number } | undefined;
  if (!lost) return fail("This alert isn't yours or no longer exists.");
  if (lost.status === "missing") return fail("This alert is already open.");
  if (!lost.resolved_post_id || !lost.recent) return fail(`Alerts can only be reopened for ${REOPEN_DAYS} days. Post a new alert instead.`);
  if (conn.prepare("SELECT 1 FROM lost_cats WHERE cat_id = ? AND status = 'missing'").get(lost.cat_id)) {
    return fail("This cat already has another open alert.");
  }

  const uncredit = conn.prepare("UPDATE owners SET helped_count = MAX(helped_count - 1, 0) WHERE id = ?");
  for (const h of conn.prepare("SELECT owner_id FROM lost_cat_helpers WHERE lost_cat_id = ?").all(lostId) as { owner_id: number }[]) {
    uncredit.run(h.owner_id);
  }
  conn.prepare("DELETE FROM lost_cat_helpers WHERE lost_cat_id = ?").run(lostId);
  const postId = addEventPost(conn, lostId, ownerId, "reopened", "");
  conn
    .prepare(
      `UPDATE lost_cats SET status = 'missing', resolved_at = NULL, found_via = NULL, resolved_post_id = NULL, resolution_note = '',
              reopened_at = datetime('now')
       WHERE id = ?`,
    )
    .run(lostId);
  return { ok: true, postId };
}
