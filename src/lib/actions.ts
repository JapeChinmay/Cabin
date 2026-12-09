"use server";

// Server Actions can be called directly over HTTP by anyone, with any arguments (including
// the ones bound with .bind()). So every action here checks who is signed in, what they
// own, and validates every input on the server. Next.js also rejects actions posted from
// other origins (CSRF protection).

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { encryptField } from "./crypto";
import { TRAIT_KEYS } from "./db";
import { db, friendPair, nowLocal } from "./data";
import { blur, geohash, parseLatLng } from "./geo";
import {
  burnPasswordCheck,
  clientIp,
  endSession,
  hashPassword,
  isEmail,
  legacyToken,
  needsRehash,
  normalizeEmail,
  startSession,
  verifyPassword,
} from "./auth";
import { isBlockedBetween, promoteWaitlist } from "./notify";
import { clearRateLimit, rateLimit } from "./rate-limit";
import { requireOwner, requireVerified, text, transaction } from "./server-utils";
import { isVaccinationCurrent, shiftStamp } from "./time";
import { sendVerificationEmail } from "./tokens";
import { parseMeetupForm } from "./meetup-form";
import type { FormState } from "../types";

/**
 * After signing in or out, every page the browser has cached may be wrong
 * (e.g. a "please sign in" redirect), so drop the whole client cache.
 */
function afterAuthChange(to: string): never {
  revalidatePath("/", "layout");
  redirect(to);
}

const SLOW_DOWN = "Too many tries. Take a catnap 😴 and try again in a few minutes.";

// ---------- accounts ----------

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name", 60);
  const city = text(form, "city", 60);
  const email = normalizeEmail(text(form, "email", 254));
  const password = String(form.get("password") ?? "");
  const values = { name, city, email };

  if (!rateLimit(`signup:ip:${await clientIp()}`, 5, 60 * 60)) return { error: SLOW_DOWN, values };
  if (!name || !city) return { error: "Please tell us your name and city.", values };
  if (!isEmail(email)) return { error: "That email address doesn't look right.", values };
  if (password.length < 8) return { error: "Use a password with at least 8 characters.", values };
  if (password.length > 128) return { error: "That password is too long (128 characters max).", values };

  const existing = db().prepare("SELECT id FROM owners WHERE email = ?").get(email);
  if (existing) return { error: "An account with this email already exists. Try signing in.", values };

  const hash = await hashPassword(password);
  const id = transaction(() => {
    const result = db()
      .prepare("INSERT INTO owners (name, city, email, password_hash, token) VALUES (?, ?, ?, ?, ?)")
      .run(name, city, email, hash, legacyToken());
    const id = Number(result.lastInsertRowid);
    sendVerificationEmail({ id, name, email });
    return id;
  });
  await startSession(id);
  afterAuthChange("/me?welcome=1");
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const email = normalizeEmail(text(form, "email", 254));
  const password = String(form.get("password") ?? "").slice(0, 128);
  const values = { email };

  // Per email (stops guessing one account's password) and per IP (stops trying many accounts).
  const emailKey = `signin:email:${email}`;
  const ipOk = rateLimit(`signin:ip:${await clientIp()}`, 30, 15 * 60);
  if (!rateLimit(emailKey, 10, 15 * 60) || !ipOk) return { error: SLOW_DOWN, values };

  const owner = db().prepare("SELECT id, password_hash, suspended_at FROM owners WHERE email = ?").get(email) as
    | { id: number; password_hash: string | null; suspended_at: string | null }
    | undefined;

  // Same message, and about the same time, whether the email or the password is wrong,
  // so nobody can find out who has an account.
  const wrong = { error: "Email or password is incorrect. If you joined with Google, use “Continue with Google”.", values };
  if (!owner?.password_hash) {
    await burnPasswordCheck(password);
    return wrong;
  }
  if (!(await verifyPassword(password, owner.password_hash))) return wrong;
  // Only said after the right password, so it doesn't reveal anything to strangers.
  if (owner.suspended_at) return { error: "This account has been suspended for breaking Cabin's community rules.", values };

  // Upgrade old hashes (scrypt, or weaker Argon2 settings) now that we know the password.
  if (needsRehash(owner.password_hash)) {
    db().prepare("UPDATE owners SET password_hash = ? WHERE id = ?").run(await hashPassword(password), owner.id);
  }
  clearRateLimit(emailKey);
  await startSession(owner.id);
  afterAuthChange("/me");
}

export async function signOutAction() {
  await endSession();
  afterAuthChange("/");
}

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const name = text(form, "name", 60);
  const city = text(form, "city", 60);
  const bio = text(form, "bio", 500);
  if (!name || !city) return { error: "Name and city are required." };
  db().prepare("UPDATE owners SET name = ?, city = ?, bio = ? WHERE id = ?").run(name, city, bio, owner.id);
  revalidatePath("/", "layout");
  return { saved: true, message: "Pawsome, saved!" };
}

/**
 * Saves where the owner lives, for distances, "nearby" and lost cat alerts. We keep only a
 * point rounded to ~1 km, encrypted. Coarse cells used for searching are stored only while
 * the owner chooses to be discoverable or to get alerts.
 */
export async function updateLocationAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const point = parseLatLng(form.get("lat"), form.get("lng"));
  if (!point) return { error: "Pick your neighbourhood on the map first." };
  const discoverable = form.get("discoverable") === "on" ? 1 : 0;
  const lostAlerts = form.get("lost_alerts") === "on" ? 1 : 0;
  const rounded = blur(point);
  const cell = geohash(rounded, 5);
  db()
    .prepare("UPDATE owners SET location_enc = ?, location_cell = ?, discoverable = ?, lost_alerts = ?, alert_cell = ? WHERE id = ?")
    .run(
      encryptField(JSON.stringify(rounded), `owners.location:${owner.id}`),
      discoverable ? cell : null,
      discoverable,
      lostAlerts,
      lostAlerts ? cell : null,
      owner.id,
    );
  revalidatePath("/", "layout");
  return { saved: true, message: "Purrfect, location saved!" };
}

export async function clearLocationAction() {
  const owner = await requireOwner();
  db()
    .prepare(
      "UPDATE owners SET location_enc = NULL, location_cell = NULL, discoverable = 0, lost_alerts = 0, alert_cell = NULL WHERE id = ?",
    )
    .run(owner.id);
  revalidatePath("/", "layout");
}

// ---------- cats ----------

type CatInput = { name: string; breed: string; age: number | null; notes: string; vaccinatedOn: string | null; traits: (number | null)[] };

/** Reads and validates the cat form. On error, returns the entered values so the form can refill. */
function parseCat(form: FormData): { error: FormState } | { cat: CatInput } {
  const name = text(form, "name", 40);
  const breed = text(form, "breed", 60);
  const notes = text(form, "notes", 500);
  const ageRaw = text(form, "age_years", 3);
  const vaccinatedOn = text(form, "vaccinated_on", 10);
  const values: Record<string, string> = { name, breed, notes, age_years: ageRaw, vaccinated_on: vaccinatedOn };
  for (const k of TRAIT_KEYS) values[k] = text(form, k, 1);
  const age = ageRaw === "" ? null : Number(ageRaw);

  if (!name) return { error: { error: "Every cat needs a name.", values } };
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 30))
    return { error: { error: "Age should be 0–30 years.", values } };
  if (vaccinatedOn) {
    const d = new Date(`${vaccinatedOn}T00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(vaccinatedOn) || Number.isNaN(d.getTime()) || d > new Date() || d.getFullYear() < 2000)
      return { error: { error: "That vaccination date doesn't look right.", values } };
  }

  // Traits are optional; anything outside 1–5 is treated as "not rated".
  const traits = TRAIT_KEYS.map((k) => {
    const n = Number(values[k]);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  });
  return { cat: { name, breed, age, notes, vaccinatedOn: vaccinatedOn || null, traits } };
}

/** Signed-in owner, after checking the cat is theirs. */
async function requireOwnCat(catId: number) {
  const owner = await requireOwner();
  const cat = db().prepare("SELECT id FROM cats WHERE id = ? AND owner_id = ?").get(catId, owner.id);
  if (!cat) redirect("/me");
  return owner;
}

export async function updateCatAction(catId: number, _: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwnCat(catId);
  const parsed = parseCat(form);
  if ("error" in parsed) return parsed.error;
  const { name, breed, age, notes, vaccinatedOn, traits } = parsed.cat;

  db()
    .prepare(
      `UPDATE cats SET name = ?, breed = ?, age_years = ?, notes = ?, vaccinated_on = ?, ${TRAIT_KEYS.map((k) => `${k} = ?`).join(", ")}
       WHERE id = ? AND owner_id = ?`,
    )
    .run(name, breed, age, notes, vaccinatedOn, ...traits, catId, owner.id);
  revalidatePath("/", "layout");
  redirect(`/cats/${catId}`);
}

export async function deleteCatAction(catId: number) {
  const owner = await requireOwnCat(catId);
  transaction(() => {
    const conn = db();
    const meetups = (conn.prepare("SELECT meetup_id FROM rsvps WHERE cat_id = ?").all(catId) as { meetup_id: number }[]).map((r) => r.meetup_id);
    // RSVPs, waitlist places and alerts go with the cat (ON DELETE CASCADE)…
    conn.prepare("DELETE FROM cats WHERE id = ? AND owner_id = ?").run(catId, owner.id);
    // …and the spots it held go to cats on the waitlist.
    for (const m of meetups) promoteWaitlist(conn, m);
  });
  revalidatePath("/", "layout");
  redirect("/me");
}

export async function addCatAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const parsed = parseCat(form);
  if ("error" in parsed) return parsed.error;
  const { name, breed, age, notes, vaccinatedOn, traits } = parsed.cat;

  const result = db()
    .prepare(
      `INSERT INTO cats (owner_id, name, breed, age_years, notes, vaccinated_on, ${TRAIT_KEYS.join(", ")})
       VALUES (?, ?, ?, ?, ?, ?, ${TRAIT_KEYS.map(() => "?").join(", ")})`,
    )
    .run(owner.id, name, breed, age, notes, vaccinatedOn, ...traits);
  redirect(`/cats/${result.lastInsertRowid}`);
}

// ---------- meetups ----------

const REPEATS = {
  weekly: { days: 7 },
  fortnightly: { days: 14 },
  monthly: { months: 1 },
} as const;

export async function createMeetupAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireVerified();
  const parsed = parseMeetupForm(form);
  if ("error" in parsed) return parsed.error;
  const m = parsed.meetup;

  const repeat = text(form, "repeat", 20) as keyof typeof REPEATS | "";
  const count = repeat && repeat in REPEATS ? Math.min(8, Math.max(2, Number(text(form, "repeat_count", 2)) || 4)) : 1;
  if (!rateLimit(`meetup:owner:${owner.id}`, 10, 24 * 60 * 60)) {
    return { error: "That's a lot of meetups for one day. Try again tomorrow." };
  }

  // Public venues: store the exact spot (~1 m). Private homes: everyone sees a point
  // rounded to ~1 km; the exact spot is encrypted and shown only to people going.
  const shown = m.isPrivate ? blur(m.exact) : m.exact;
  const seriesId = count > 1 ? randomUUID() : null;

  const firstId = transaction(() => {
    let first = 0;
    for (let i = 0; i < count; i++) {
      const startsAt = i === 0 ? m.startsAt : shiftStamp(m.startsAt, repeat === "monthly" ? { months: i } : { days: REPEATS[repeat as "weekly"].days * i });
      const result = db()
        .prepare(
          `INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats, lat, lng, geohash,
                                location_private, requires_vaccination, series_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(owner.id, m.title, m.description, m.venue, m.city, startsAt, m.maxCats, shown.lat, shown.lng, geohash(shown, 7), m.isPrivate, m.requiresVaccination, seriesId);
      const id = Number(result.lastInsertRowid);
      if (m.isPrivate) {
        // Needs the row id for the encryption context, so it's a second write in the same transaction.
        db().prepare("UPDATE meetups SET exact_location_enc = ? WHERE id = ?").run(encryptField(JSON.stringify(m.exact), `meetups.exact_location:${id}`), id);
      }
      if (i === 0) first = id;
    }
    return first;
  });
  redirect(`/meetups/${firstId}?created=1`);
}

class RsvpError extends Error {}

export async function rsvpAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const catIds = form.getAll("cat_id").map(Number).filter(Number.isInteger);
  if (catIds.length === 0) return { error: "Choose at least one cat to bring." };

  const conn = db();
  const meetup = conn.prepare("SELECT host_id, max_cats, starts_at, cancelled_at, requires_vaccination FROM meetups WHERE id = ?").get(meetupId) as
    | { host_id: number; max_cats: number; starts_at: string; cancelled_at: string | null; requires_vaccination: number }
    | undefined;
  if (!meetup || meetup.cancelled_at) return { error: "This meetup has been cancelled." };
  if (meetup.starts_at < nowLocal()) return { error: "This meetup has already started." };
  if (isBlockedBetween(conn, owner.id, meetup.host_id)) return { error: "You can't join this meetup." };

  // Only cats that belong to this owner.
  const mine = conn.prepare("SELECT id, name, vaccinated_on FROM cats WHERE owner_id = ?").all(owner.id) as {
    id: number;
    name: string;
    vaccinated_on: string | null;
  }[];
  const chosen = mine.filter((c) => catIds.includes(c.id));
  if (chosen.length === 0) return { error: "Choose at least one of your cats." };
  if (meetup.requires_vaccination) {
    const unvaccinated = chosen.filter((c) => !isVaccinationCurrent(c.vaccinated_on));
    if (unvaccinated.length) {
      return { error: `This host asks for cats vaccinated in the last year. Add ${unvaccinated.map((c) => c.name).join(" and ")}'s vaccination date on their profile first.` };
    }
  }

  // Count and insert under one write lock, so two owners can't both take the last spot.
  // If there isn't room, the transaction rolls back and the owner's old RSVP stays as it was.
  try {
    transaction(() => {
      conn.prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
      const taken = (conn.prepare("SELECT COUNT(*) AS n FROM rsvps WHERE meetup_id = ?").get(meetupId) as { n: number }).n;
      if (taken + chosen.length > meetup.max_cats) {
        const left = meetup.max_cats - taken;
        throw new RsvpError(left > 0 ? `Only ${left} spot(s) left. Bring fewer cats, or join the waitlist.` : "This meetup is full. Join the waitlist and we'll email you if a spot opens up.");
      }
      const insert = conn.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");
      for (const c of chosen) {
        insert.run(meetupId, c.id, owner.id);
        conn.prepare("DELETE FROM waitlist WHERE meetup_id = ? AND cat_id = ?").run(meetupId, c.id);
      }
      // If they brought fewer cats than before, the freed spots go to the waitlist.
      promoteWaitlist(conn, meetupId);
    });
  } catch (e) {
    if (e instanceof RsvpError) return { error: e.message };
    throw e;
  }
  refresh();
  return { saved: true, message: "Purrfect! You're going. 🐾" };
}

export async function cancelRsvpAction(meetupId: number) {
  const owner = await requireOwner();
  transaction(() => {
    db().prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
    promoteWaitlist(db(), meetupId);
  });
  refresh();
}

// ---------- friends ----------
// Friends can see each other's upcoming meetups. There's deliberately no messaging.

async function requireOther(otherId: number) {
  const owner = await requireOwner();
  if (!Number.isInteger(otherId) || otherId === owner.id) redirect("/friends");
  if (!db().prepare("SELECT 1 FROM owners WHERE id = ?").get(otherId)) redirect("/friends");
  return owner;
}

function afterFriendChange() {
  revalidatePath("/", "layout");
  refresh();
}

/** Sends a friend request. If they already asked you, this accepts it instead. Safe to repeat. */
export async function sendFriendRequestAction(otherId: number) {
  const owner = await requireOther(otherId);
  if (!owner.email_verified_at) redirect("/me?verify=1");
  if (isBlockedBetween(db(), owner.id, otherId)) return;
  if (!rateLimit(`friend-request:owner:${owner.id}`, 30, 24 * 60 * 60)) return;
  const [low, high] = friendPair(owner.id, otherId);
  transaction(() => {
    const conn = db();
    const row = conn
      .prepare("SELECT status, requested_by FROM friendships WHERE owner_low = ? AND owner_high = ?")
      .get(low, high) as { status: string; requested_by: number } | undefined;
    if (!row) {
      conn.prepare("INSERT INTO friendships (owner_low, owner_high, requested_by) VALUES (?, ?, ?)").run(low, high, owner.id);
    } else if (row.status === "pending" && row.requested_by === otherId) {
      conn
        .prepare("UPDATE friendships SET status = 'accepted', accepted_at = datetime('now') WHERE owner_low = ? AND owner_high = ?")
        .run(low, high);
    }
  });
  afterFriendChange();
}

/** Accepts a request the other owner sent you. Does nothing if there isn't one. */
export async function acceptFriendRequestAction(otherId: number) {
  const owner = await requireOther(otherId);
  const [low, high] = friendPair(owner.id, otherId);
  db()
    .prepare(
      `UPDATE friendships SET status = 'accepted', accepted_at = datetime('now')
       WHERE owner_low = ? AND owner_high = ? AND status = 'pending' AND requested_by = ?`,
    )
    .run(low, high, otherId);
  afterFriendChange();
}

/** Hides someone from your friend suggestions for good. */
export async function dismissSuggestionAction(otherId: number) {
  const owner = await requireOther(otherId);
  db()
    .prepare("INSERT INTO friend_suggestion_dismissals (owner_id, other_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
    .run(owner.id, otherId);
  afterFriendChange();
}

/** Declines a request, cancels one you sent, or unfriends. All are the same delete. */
export async function removeFriendAction(otherId: number) {
  const owner = await requireOther(otherId);
  const [low, high] = friendPair(owner.id, otherId);
  db().prepare("DELETE FROM friendships WHERE owner_low = ? AND owner_high = ?").run(low, high);
  afterFriendChange();
}
