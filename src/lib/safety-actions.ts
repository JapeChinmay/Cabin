"use server";

// Blocking, reporting, and moderator actions. Every moderator action is written to
// moderation_log, so there's a record of who did what.

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { db, friendPair, nowLocal } from "./data";
import { cancelMeetupNow, notifyAdmins, promoteWaitlist } from "./notify";
import { rateLimit } from "./rate-limit";
import { REPORT_REASONS, REPORT_TARGETS } from "./safety";
import { requireAdmin, requireOwner, text, transaction } from "./server-utils";
import type { FormState, ReportTarget } from "../types";

// ---------- blocking ----------

/**
 * Blocks another owner. They disappear from your nearby list and alerts (and you from
 * theirs), any friendship ends, they can't join meetups you host, and their cats are
 * removed from your upcoming meetups.
 */
export async function blockOwnerAction(otherId: number) {
  const me = await requireOwner();
  if (!Number.isInteger(otherId) || otherId === me.id) return;
  transaction(() => {
    const conn = db();
    if (!conn.prepare("SELECT 1 FROM owners WHERE id = ?").get(otherId)) return;
    conn.prepare("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)").run(me.id, otherId);
    const [low, high] = friendPair(me.id, otherId);
    conn.prepare("DELETE FROM friendships WHERE owner_low = ? AND owner_high = ?").run(low, high);
    const hosted = (conn.prepare("SELECT id FROM meetups WHERE host_id = ? AND starts_at >= ? AND cancelled_at IS NULL").all(me.id, nowLocal()) as { id: number }[]).map((r) => r.id);
    for (const id of hosted) {
      conn.prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(id, otherId);
      conn.prepare("DELETE FROM waitlist WHERE meetup_id = ? AND owner_id = ?").run(id, otherId);
      promoteWaitlist(conn, id);
    }
  });
  revalidatePath("/", "layout");
  refresh();
}

export async function unblockOwnerAction(otherId: number) {
  const me = await requireOwner();
  db().prepare("DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?").run(me.id, otherId);
  revalidatePath("/", "layout");
  refresh();
}

// ---------- reporting ----------

const reportTargetExists: Record<ReportTarget, string> = {
  owner: "SELECT 1 FROM owners WHERE id = ?",
  cat: "SELECT 1 FROM cats WHERE id = ?",
  meetup: "SELECT 1 FROM meetups WHERE id = ?",
  lost_cat: "SELECT 1 FROM lost_cats WHERE id = ?",
  lost_post: "SELECT 1 FROM lost_posts WHERE id = ? AND deleted_at IS NULL AND removed_at IS NULL",
};

export async function reportAction(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const targetType = text(form, "target_type", 20) as ReportTarget;
  const targetId = Number(text(form, "target_id", 12));
  const reason = text(form, "reason", 30);
  const details = text(form, "details", 1000);

  if (!REPORT_TARGETS.includes(targetType) || !Number.isInteger(targetId)) return { error: "Something went wrong. Please try again." };
  if (!(reason in REPORT_REASONS)) return { error: "Pick a reason." };
  if (!db().prepare(reportTargetExists[targetType]).get(targetId)) return { error: "That no longer exists." };
  if (!rateLimit(`report:owner:${me.id}`, 20, 24 * 60 * 60)) return { error: "You've sent a lot of reports today. Our moderators will get to them." };

  transaction(() => {
    const result = db()
      .prepare(
        `INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
      )
      .run(me.id, targetType, targetId, reason, details);
    if (result.changes === 1) {
      notifyAdmins(db(), `New report: ${REPORT_REASONS[reason as keyof typeof REPORT_REASONS]}`, [`A ${targetType.replace("_", " ")} was reported.`], "/admin");
    }
  });
  return { saved: true, message: "Thanks for telling us. Our moderators will take a look, and they won't tell anyone it was you." };
}

// ---------- moderation (admins only) ----------

function log(adminId: number, action: string, targetType: string, targetId: number, note = "") {
  db()
    .prepare("INSERT INTO moderation_log (admin_id, action, target_type, target_id, note) VALUES (?, ?, ?, ?, ?)")
    .run(adminId, action, targetType, targetId, note);
}

function closeReports(adminId: number, targetType: string, targetId: number, status: "actioned" | "dismissed", note: string) {
  db()
    .prepare(
      `UPDATE reports SET status = ?, resolved_by = ?, resolved_at = datetime('now'), resolution = ?
       WHERE target_type = ? AND target_id = ? AND status = 'open'`,
    )
    .run(status, adminId, note, targetType, targetId);
}

export async function dismissReportAction(reportId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    db()
      .prepare("UPDATE reports SET status = 'dismissed', resolved_by = ?, resolved_at = datetime('now') WHERE id = ? AND status = 'open'")
      .run(admin.id, reportId);
    log(admin.id, "dismiss_report", "report", reportId);
  });
  refresh();
}

/**
 * Suspends an owner: signs them out everywhere, blocks sign-in, cancels meetups they host,
 * removes their cats from upcoming meetups, closes their lost cat alerts and hides them from nearby.
 */
export async function suspendOwnerAction(ownerId: number, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (ownerId === admin.id) return { error: "You can't suspend yourself." };
  const note = text(form, "note", 300);
  transaction(() => {
    const conn = db();
    const updated = conn.prepare("UPDATE owners SET suspended_at = datetime('now'), discoverable = 0, location_cell = NULL WHERE id = ? AND suspended_at IS NULL").run(ownerId);
    if (updated.changes !== 1) return;
    conn.prepare("DELETE FROM sessions WHERE owner_id = ?").run(ownerId);
    const now = nowLocal();
    for (const { id } of conn.prepare("SELECT id FROM meetups WHERE host_id = ? AND starts_at >= ? AND cancelled_at IS NULL").all(ownerId, now) as { id: number }[]) {
      cancelMeetupNow(conn, id, "", "moderator");
    }
    const joined = (conn.prepare("SELECT DISTINCT r.meetup_id AS id FROM rsvps r JOIN meetups m ON m.id = r.meetup_id WHERE r.owner_id = ? AND m.starts_at >= ?").all(ownerId, now) as { id: number }[]).map((r) => r.id);
    conn.prepare("DELETE FROM rsvps WHERE owner_id = ? AND meetup_id IN (SELECT id FROM meetups WHERE starts_at >= ?)").run(ownerId, now);
    conn.prepare("DELETE FROM waitlist WHERE owner_id = ?").run(ownerId);
    for (const id of joined) promoteWaitlist(conn, id);
    conn.prepare("UPDATE lost_cats SET status = 'closed', resolved_at = datetime('now'), contact_enc = NULL WHERE owner_id = ? AND status = 'missing'").run(ownerId);
    closeReports(admin.id, "owner", ownerId, "actioned", note || "Account suspended");
    log(admin.id, "suspend_owner", "owner", ownerId, note);
  });
  revalidatePath("/", "layout");
  refresh();
  return { saved: true, message: "Suspended." };
}

export async function unsuspendOwnerAction(ownerId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    db().prepare("UPDATE owners SET suspended_at = NULL WHERE id = ?").run(ownerId);
    log(admin.id, "unsuspend_owner", "owner", ownerId);
  });
  refresh();
}

export async function moderatorCancelMeetupAction(meetupId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    cancelMeetupNow(db(), meetupId, "", "moderator");
    closeReports(admin.id, "meetup", meetupId, "actioned", "Meetup cancelled");
    log(admin.id, "cancel_meetup", "meetup", meetupId);
  });
  revalidatePath("/", "layout");
  refresh();
}

export async function moderatorCloseLostAlertAction(lostId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    db().prepare("UPDATE lost_cats SET status = 'closed', resolved_at = datetime('now'), contact_enc = NULL WHERE id = ? AND status = 'missing'").run(lostId);
    closeReports(admin.id, "lost_cat", lostId, "actioned", "Alert closed");
    log(admin.id, "close_lost_alert", "lost_cat", lostId);
  });
  refresh();
}

/** Removes a cat profile that breaks the rules (e.g. fake or abusive content). */
export async function moderatorRemoveCatAction(catId: number) {
  const admin = await requireAdmin();
  transaction(() => {
    const conn = db();
    const meetups = (conn.prepare("SELECT meetup_id FROM rsvps WHERE cat_id = ?").all(catId) as { meetup_id: number }[]).map((r) => r.meetup_id);
    conn.prepare("DELETE FROM cats WHERE id = ?").run(catId);
    for (const m of meetups) promoteWaitlist(conn, m);
    closeReports(admin.id, "cat", catId, "actioned", "Cat profile removed");
    log(admin.id, "remove_cat", "cat", catId);
  });
  refresh();
}

/** Used by the "Report" button's "block them too" link on owner pages. */
export async function blockAndReturnAction(otherId: number) {
  await blockOwnerAction(otherId);
  redirect(`/owners/${otherId}`);
}
