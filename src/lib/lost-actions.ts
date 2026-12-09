"use server";

// Lost cat alerts: post one; mark the cat found, close it, or reopen it. Posts on an alert live in post-actions.ts.

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { encryptField } from "./crypto";
import { db, nowLocal } from "./data";
import { geohash, parseLatLng } from "./geo";
import { closeAlert, markFound, reopenAlert } from "./lost-status";
import { notifyLostCatNearby } from "./notify";
import { rateLimit } from "./rate-limit";
import { requireOwner, requireVerified, text, transaction } from "./server-utils";
import { isLocalStamp, shiftStamp } from "./time";
import type { FormState, FoundVia } from "../types";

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
const STATUS_LIMIT = "That's a lot of changes today. Please try again tomorrow.";
const statusRateOk = (ownerId: number) => rateLimit(`lost:status:${ownerId}`, 10, 24 * 60 * 60);

/** After a status change: every page that lists or shows alerts may change. */
function afterStatusChange() {
  revalidatePath("/", "layout");
  refresh();
}

/** The owner marks their cat as found. See markFound for everything that happens. */
export async function markLostCatFoundAction(lostId: number, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const note = String(form.get("note") ?? "").trim().replace(/\n{3,}/g, "\n\n");
  const via = text(form, "found_via", 20);
  const thanked = [...new Set(form.getAll("thanked").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 24);
  const values = { note, found_via: via };
  if (!statusRateOk(me.id)) return { error: STATUS_LIMIT, values };
  const result = transaction(() =>
    markFound(db(), { lostId, me: { id: me.id, name: me.name }, note, via: (via || null) as FoundVia | null, thanked }),
  );
  if (!result.ok) return { error: result.error, values };
  afterStatusChange();
  return { saved: true, message: "Welcome home! 🎉" };
}

/** The owner closes the alert for another reason (kept private). */
export async function closeLostAlertAction(lostId: number, _: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  if (!statusRateOk(me.id)) return { error: STATUS_LIMIT };
  const result = transaction(() => closeAlert(db(), { lostId, ownerId: me.id, reason: text(form, "reason", 280) }));
  if (!result.ok) return { error: result.error };
  afterStatusChange();
  return { saved: true, message: "Alert closed." };
}

/** The owner reopens an alert they found or closed in the last few days. */
export async function reopenLostAlertAction(lostId: number): Promise<FormState> {
  const me = await requireOwner();
  if (!statusRateOk(me.id)) return { error: STATUS_LIMIT };
  const result = transaction(() => reopenAlert(db(), { lostId, ownerId: me.id }));
  if (!result.ok) return { error: result.error };
  afterStatusChange();
  return { saved: true, message: "Alert reopened. We hope they're back soon." };
}
