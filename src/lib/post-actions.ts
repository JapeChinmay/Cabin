"use server";

// Posts on a lost cat alert: sightings and updates on the timeline, replies under any post,
// and likes. Counters live on the rows and change in the same transaction as the post, so
// pages read one row instead of counting.

import { refresh } from "next/cache";
import type { DatabaseSync } from "node:sqlite";
import type { FormState } from "./actions";
import { db, nowLocal } from "./data";
import { composeEmail, queueEmail } from "./email";
import { parseLatLng } from "./geo";
import { isBlockedBetween } from "./notify";
import { POST_MAX, postLength } from "./posts";
import { rateLimit } from "./rate-limit";
import { requireAdmin, requireOwner, text, transaction } from "./server-utils";
import { isLocalStamp, shiftStamp } from "./time";

/** ~100 m. Close enough to search, not a front door. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;

type AlertRow = { id: number; owner_id: number; status: string; cat_name: string };
type ParentRow = { id: number; lost_cat_id: number; author_id: number | null; conversation_id: number; deleted_at: string | null; removed_at: string | null };

const alertFor = (conn: DatabaseSync, lostId: number) =>
  conn
    .prepare("SELECT l.id, l.owner_id, l.status, c.name AS cat_name FROM lost_cats l JOIN cats c ON c.id = l.cat_id WHERE l.id = ?")
    .get(lostId) as AlertRow | undefined;

/**
 * Creates a post on an alert's timeline (`parentId` null) or a reply to a post.
 * Top-level posts are a sighting (with an optional time and spot) or a general update.
 */
export async function createLostPostAction(lostId: number, parentId: number | null, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const conn = db();
  const lost = alertFor(conn, lostId);
  if (!lost) return { error: "This alert no longer exists." };
  if (lost.status !== "missing") return { error: "This alert is closed, so it can't take new posts. Thank you for looking!" };
  if (isBlockedBetween(conn, me.id, lost.owner_id)) return { error: "You can't post here." };

  const body = String(form.get("body") ?? "").trim().replace(/\n{3,}/g, "\n\n");
  if (!body) return { error: parentId ? "Write your reply first." : "Say what you saw or what's new." };
  if (postLength(body) > POST_MAX) return { error: `Keep it to ${POST_MAX} characters.`, values: { body } };

  let parent: ParentRow | undefined;
  if (parentId) {
    parent = conn
      .prepare("SELECT id, lost_cat_id, author_id, conversation_id, deleted_at, removed_at FROM lost_posts WHERE id = ?")
      .get(parentId) as ParentRow | undefined;
    if (!parent || parent.lost_cat_id !== lostId || parent.deleted_at || parent.removed_at) return { error: "That post is no longer available." };
    if (parent.author_id && isBlockedBetween(conn, me.id, parent.author_id)) return { error: "You can't reply to this post." };
  }

  const kind = parent ? "reply" : text(form, "kind", 10) === "sighting" ? "sighting" : "post";
  let seenAt: string | null = null;
  let point: { lat: number; lng: number } | null = null;
  if (kind === "sighting") {
    const raw = text(form, "seen_at", 16);
    seenAt = isLocalStamp(raw) ? raw : nowLocal();
    if (seenAt > shiftStamp(nowLocal(), { days: 1 })) return { error: "That time is in the future.", values: { body } };
    const p = parseLatLng(form.get("lat"), form.get("lng"));
    point = p ? { lat: round3(p.lat), lng: round3(p.lng) } : null;
  }

  if (!rateLimit(`post:owner:${me.id}:burst`, 5, 60)) return { error: "Slow down a little, then try again.", values: { body } };
  if (!rateLimit(`post:owner:${me.id}`, 100, 24 * 60 * 60)) return { error: "That's a lot of posts today. Please try again tomorrow.", values: { body } };

  const emailed = transaction(() => {
    const id = Number(
      conn
        .prepare("INSERT INTO lost_posts (lost_cat_id, author_id, parent_id, kind, body, lat, lng, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(lostId, me.id, parent?.id ?? null, kind, body, point?.lat ?? null, point?.lng ?? null, seenAt).lastInsertRowid,
    );
    conn.prepare("UPDATE lost_posts SET conversation_id = ? WHERE id = ?").run(parent ? parent.conversation_id : id, id);
    if (parent) {
      conn.prepare("UPDATE lost_posts SET reply_count = reply_count + 1 WHERE id = ?").run(parent.id);
    } else {
      conn
        .prepare("UPDATE lost_cats SET post_count = post_count + 1, sighting_count = sighting_count + ? WHERE id = ?")
        .run(kind === "sighting" ? 1 : 0, lostId);
    }
    return notifyForPost(conn, { id, kind, body, seenAt, me, lost, parent });
  });
  refresh();
  const thanks = kind === "sighting" ? "Sighting posted. Thank you for looking! 💛" : parent ? "Reply sent." : "Posted.";
  return { saved: true, message: emailed && !parent ? `${thanks} The owner has been emailed.` : thanks };
}

/**
 * Who hears about a new post:
 * - the alert's owner, for every top-level post by someone else (it's their missing cat);
 * - a post's author, when someone replies to it (if they have email notifications on).
 */
function notifyForPost(
  conn: DatabaseSync,
  p: { id: number; kind: string; body: string; seenAt: string | null; me: { id: number; name: string }; lost: AlertRow; parent?: ParentRow },
): boolean {
  const link = { label: p.parent ? "See the reply" : "See the post", path: `/lost/${p.lost.id}/posts/${p.id}` };
  const preview = p.body.length > 200 ? `${p.body.slice(0, 200)}…` : p.body;
  if (!p.parent) {
    if (p.lost.owner_id === p.me.id) return false;
    const owner = conn.prepare("SELECT name, email FROM owners WHERE id = ? AND suspended_at IS NULL").get(p.lost.owner_id) as
      | { name: string; email: string | null }
      | undefined;
    if (!owner?.email) return false;
    queueEmail(
      conn,
      composeEmail({
        to: owner.email,
        subject: p.kind === "sighting" ? `👀 Someone may have seen ${p.lost.cat_name}` : `💬 New post on ${p.lost.cat_name}'s alert`,
        greeting: `Hi ${owner.name},`,
        lines: [
          p.kind === "sighting" ? `${p.me.name} posted a sighting${p.seenAt ? ` (${p.seenAt.replace("T", " at ")})` : ""}:` : `${p.me.name} posted:`,
          `“${preview}”`,
        ],
        action: link,
      }),
    );
    return true;
  }
  if (!p.parent.author_id || p.parent.author_id === p.me.id) return false;
  const author = conn
    .prepare("SELECT name, email FROM owners WHERE id = ? AND suspended_at IS NULL AND email_notifications = 1")
    .get(p.parent.author_id) as { name: string; email: string | null } | undefined;
  if (!author?.email) return false;
  queueEmail(
    conn,
    composeEmail({
      to: author.email,
      subject: `💬 ${p.me.name} replied to you about ${p.lost.cat_name}`,
      greeting: `Hi ${author.name},`,
      lines: [`${p.me.name} replied:`, `“${preview}”`],
      action: link,
      footer: "notifications",
    }),
  );
  return true;
}

/**
 * Likes or unlikes a post. Idempotent (like twice = liked once), so double taps and
 * retries are safe. Returns the fresh count for the button.
 */
export async function setLostPostLikeAction(postId: number, like: boolean): Promise<{ liked: boolean; count: number } | { error: string }> {
  const me = await requireOwner();
  const conn = db();
  const post = conn
    .prepare("SELECT p.author_id, p.deleted_at, p.removed_at, l.owner_id FROM lost_posts p JOIN lost_cats l ON l.id = p.lost_cat_id WHERE p.id = ?")
    .get(postId) as { author_id: number | null; deleted_at: string | null; removed_at: string | null; owner_id: number } | undefined;
  if (!post || post.deleted_at || post.removed_at) return { error: "That post is no longer available." };
  if ((post.author_id && isBlockedBetween(conn, me.id, post.author_id)) || isBlockedBetween(conn, me.id, post.owner_id)) {
    return { error: "You can't like this post." };
  }
  if (!rateLimit(`like:owner:${me.id}`, 300, 60 * 60)) return { error: "Lots of likes! Take a short break." };

  return transaction(() => {
    if (like) {
      const added = conn.prepare("INSERT INTO lost_post_likes (post_id, owner_id) VALUES (?, ?) ON CONFLICT DO NOTHING").run(postId, me.id);
      if (added.changes === 1) conn.prepare("UPDATE lost_posts SET like_count = like_count + 1 WHERE id = ?").run(postId);
    } else {
      const removed = conn.prepare("DELETE FROM lost_post_likes WHERE post_id = ? AND owner_id = ?").run(postId, me.id);
      if (removed.changes === 1) conn.prepare("UPDATE lost_posts SET like_count = MAX(like_count - 1, 0) WHERE id = ?").run(postId);
    }
    const { like_count } = conn.prepare("SELECT like_count FROM lost_posts WHERE id = ?").get(postId) as { like_count: number };
    return { liked: like, count: like_count };
  });
}

/**
 * Takes a post down. Its row stays as a placeholder ("This post was deleted") so replies
 * under it still make sense, but its text and spot are gone, and counters drop by one.
 */
function takeDown(conn: DatabaseSync, postId: number, how: "deleted" | "removed") {
  const post = conn
    .prepare("SELECT id, lost_cat_id, parent_id, kind FROM lost_posts WHERE id = ? AND deleted_at IS NULL AND removed_at IS NULL")
    .get(postId) as { id: number; lost_cat_id: number; parent_id: number | null; kind: string } | undefined;
  if (!post) return false;
  if (how === "deleted") {
    conn.prepare("UPDATE lost_posts SET deleted_at = datetime('now'), body = '', lat = NULL, lng = NULL, seen_at = NULL WHERE id = ?").run(postId);
  } else {
    // Moderators keep the text for appeals; it is never shown again.
    conn.prepare("UPDATE lost_posts SET removed_at = datetime('now') WHERE id = ?").run(postId);
  }
  conn.prepare("DELETE FROM lost_post_likes WHERE post_id = ?").run(postId);
  conn.prepare("UPDATE lost_posts SET like_count = 0 WHERE id = ?").run(postId);
  if (post.parent_id) {
    conn.prepare("UPDATE lost_posts SET reply_count = MAX(reply_count - 1, 0) WHERE id = ?").run(post.parent_id);
  } else {
    conn
      .prepare("UPDATE lost_cats SET post_count = MAX(post_count - 1, 0), sighting_count = MAX(sighting_count - ?, 0) WHERE id = ?")
      .run(post.kind === "sighting" ? 1 : 0, post.lost_cat_id);
  }
  return true;
}

/** Authors can delete their own posts. */
export async function deleteLostPostAction(postId: number) {
  const me = await requireOwner();
  transaction(() => {
    const conn = db();
    const own = conn.prepare("SELECT 1 FROM lost_posts WHERE id = ? AND author_id = ?").get(postId, me.id);
    if (own) takeDown(conn, postId, "deleted");
  });
  refresh();
}

/** Moderators remove posts that break the rules, from the report queue. */
export async function moderatorRemoveLostPostAction(postId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    const conn = db();
    takeDown(conn, postId, "removed");
    conn
      .prepare(
        `UPDATE reports SET status = 'actioned', resolved_by = ?, resolved_at = datetime('now'), resolution = 'Post removed'
         WHERE target_type = 'lost_post' AND target_id = ? AND status = 'open'`,
      )
      .run(admin.id, postId);
    conn
      .prepare("INSERT INTO moderation_log (admin_id, action, target_type, target_id, note) VALUES (?, 'remove_post', 'lost_post', ?, '')")
      .run(admin.id, postId);
  });
  refresh();
}

