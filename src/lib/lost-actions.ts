"use server";

// Lost cat alerts: post one, mark the cat found. Posts on an alert live in post-actions.ts.

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import type { FormState } from "./actions";
import { encryptField } from "./crypto";
import { db, nowLocal } from "./data";
import { composeEmail, queueEmail } from "./email";
import { geohash, parseLatLng } from "./geo";
import { notifyLostCatNearby } from "./notify";
import { rateLimit } from "./rate-limit";
import { requireOwner, requireVerified, text, transaction } from "./server-utils";
import { isLocalStamp, shiftStamp } from "./time";

/** ~100 m. Close enough to search, not a front door. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const PHONE = /^\+?[0-9][0-9 ()-]{5,23}$/;

export async function createLostAlertAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireVerified();
  const catId = Number(text(form, "cat_id", 12));
  const description = text(form, "description", 1000);
  const lastSeenAt = text(form, "last_seen_at", 16);
  const contact = text(form, "contact", 30);
  const point = parseLatLng(form.get("lat"), form.get("lng"));
  const values = { cat_id: String(catId), description, last_seen_at: lastSeenAt, contact, lat: text(form, "lat", 30), lng: text(form, "lng", 30) };
  const fail = (error: string): FormState => ({ error, values });

  const cat = db().prepare("SELECT id, name FROM cats WHERE id = ? AND owner_id = ?").get(catId, owner.id) as { id: number; name: string } | undefined;
  if (!cat) return fail("Pick which of your cats is missing.");
  if (!isLocalStamp(lastSeenAt)) return fail("When did you last see them?");
  const now = nowLocal();
  if (lastSeenAt > shiftStamp(now, { days: 1 })) return fail("The last-seen time is in the future.");
  if (lastSeenAt < shiftStamp(now, { days: -60 })) return fail("Alerts are for cats missing in the last 60 days.");
  if (!point) return fail("Drop a pin where they were last seen.");
  if (contact && !PHONE.test(contact)) return fail("That phone number doesn't look right. Leave it empty if you prefer.");
  if (!rateLimit(`lost:owner:${owner.id}`, 5, 24 * 60 * 60)) return fail("You've posted several alerts today. Please try again tomorrow.");

  const at = { lat: round3(point.lat), lng: round3(point.lng) };
  const result = transaction(() => {
    const conn = db();
    if (conn.prepare("SELECT 1 FROM lost_cats WHERE cat_id = ? AND status = 'missing'").get(cat.id)) return null;
    const id = Number(
      conn
        .prepare("INSERT INTO lost_cats (cat_id, owner_id, description, last_seen_at, lat, lng, geohash) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(cat.id, owner.id, description, lastSeenAt, at.lat, at.lng, geohash(at, 7)).lastInsertRowid,
    );
    if (contact) conn.prepare("UPDATE lost_cats SET contact_enc = ? WHERE id = ?").run(encryptField(contact, `lost_cats.contact:${id}`), id);
    const alerted = notifyLostCatNearby(conn, { id, owner_id: owner.id, cat_name: cat.name, at });
    return { id, alerted };
  });
  if (!result) return fail(`${cat.name} already has an open alert.`);
  revalidatePath("/", "layout");
  redirect(`/lost/${result.id}?created=1&alerted=${result.alerted}`);
}

/** The owner closes their alert: found (hooray) or closed for another reason. */
export async function resolveLostAlertAction(lostId: number, outcome: "found" | "closed") {
  const me = await requireOwner();
  if (outcome !== "found" && outcome !== "closed") return;
  transaction(() => {
    const conn = db();
    const lost = conn
      .prepare("SELECT l.id, c.name AS cat_name FROM lost_cats l JOIN cats c ON c.id = l.cat_id WHERE l.id = ? AND l.owner_id = ? AND l.status = 'missing'")
      .get(lostId, me.id) as { id: number; cat_name: string } | undefined;
    if (!lost) return;
    conn.prepare("UPDATE lost_cats SET status = ?, resolved_at = datetime('now') WHERE id = ?").run(outcome, lostId);
    if (outcome !== "found") return;
    // Let the people who helped look know the good news.
    const helpers = conn
      .prepare(
        `SELECT DISTINCT o.name, o.email FROM lost_posts p JOIN owners o ON o.id = p.author_id
         WHERE p.lost_cat_id = ? AND p.deleted_at IS NULL AND p.removed_at IS NULL
           AND o.id != ? AND o.email IS NOT NULL AND o.email_notifications = 1 AND o.suspended_at IS NULL`,
      )
      .all(lostId, me.id) as { name: string; email: string }[];
    for (const h of helpers) {
      queueEmail(
        conn,
        composeEmail({
          to: h.email,
          subject: `🎉 ${lost.cat_name} is home!`,
          greeting: `Hi ${h.name},`,
          lines: [`Purrfect news: ${lost.cat_name} has been found. Thank you for keeping an eye out and helping look. 💛`],
          action: { label: "See the alert", path: `/lost/${lostId}` },
          footer: "notifications",
        }),
      );
    }
  });
  revalidatePath("/", "layout");
  refresh();
}
