"use server";

// Server Actions can be called directly over HTTP by anyone, with any arguments (including
// the ones bound with .bind()). So every action here checks who is signed in, what they
// own, and validates every input on the server. Next.js also rejects actions posted from
// other origins (CSRF protection).

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { encryptField } from "./crypto";
import { TRAIT_KEYS } from "./db";
import { db, friendPair, getCurrentOwner, nowLocal } from "./data";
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
import { clearRateLimit, rateLimit } from "./rate-limit";

export type FormState = { error?: string; saved?: boolean; message?: string; values?: Record<string, string> };

function text(form: FormData, key: string, max = 200) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

async function requireOwner() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  return owner;
}

/** Runs `fn` in a transaction. BEGIN IMMEDIATE takes the write lock up front, so reads inside see a stable state. */
function transaction<T>(fn: () => T): T {
  const conn = db();
  conn.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    conn.exec("COMMIT");
    return result;
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}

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

  const result = db()
    .prepare("INSERT INTO owners (name, city, email, password_hash, token) VALUES (?, ?, ?, ?, ?)")
    .run(name, city, email, await hashPassword(password), legacyToken());
  await startSession(Number(result.lastInsertRowid));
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

  const owner = db().prepare("SELECT id, password_hash FROM owners WHERE email = ?").get(email) as
    | { id: number; password_hash: string | null }
    | undefined;

  // Same message, and about the same time, whether the email or the password is wrong,
  // so nobody can find out who has an account.
  const wrong = { error: "Email or password is incorrect. If you joined with Google, use “Continue with Google”.", values };
  if (!owner?.password_hash) {
    await burnPasswordCheck(password);
    return wrong;
  }
  if (!(await verifyPassword(password, owner.password_hash))) return wrong;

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
 * Saves where the owner lives, for distances and "nearby". We keep only a point rounded
 * to ~1 km, encrypted. The coarse cell used for searching is stored only while the owner
 * chooses to be discoverable.
 */
export async function updateLocationAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const point = parseLatLng(form.get("lat"), form.get("lng"));
  if (!point) return { error: "Pick your neighbourhood on the map first." };
  const discoverable = form.get("discoverable") === "on" ? 1 : 0;
  const rounded = blur(point);
  db()
    .prepare("UPDATE owners SET location_enc = ?, location_cell = ?, discoverable = ? WHERE id = ?")
    .run(
      encryptField(JSON.stringify(rounded), `owners.location:${owner.id}`),
      discoverable ? geohash(rounded, 5) : null,
      discoverable,
      owner.id,
    );
  revalidatePath("/", "layout");
  return { saved: true, message: "Purrfect, location saved!" };
}

export async function clearLocationAction() {
  const owner = await requireOwner();
  db()
    .prepare("UPDATE owners SET location_enc = NULL, location_cell = NULL, discoverable = 0 WHERE id = ?")
    .run(owner.id);
  revalidatePath("/", "layout");
}

// ---------- cats ----------

type CatInput = { name: string; breed: string; age: number | null; notes: string; traits: (number | null)[] };

/** Reads and validates the cat form. On error, returns the entered values so the form can refill. */
function parseCat(form: FormData): { error: FormState } | { cat: CatInput } {
  const name = text(form, "name", 40);
  const breed = text(form, "breed", 60);
  const notes = text(form, "notes", 500);
  const ageRaw = text(form, "age_years", 3);
  const values: Record<string, string> = { name, breed, notes, age_years: ageRaw };
  for (const k of TRAIT_KEYS) values[k] = text(form, k, 1);
  const age = ageRaw === "" ? null : Number(ageRaw);

  if (!name) return { error: { error: "Every cat needs a name.", values } };
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 30))
    return { error: { error: "Age should be 0–30 years.", values } };

  // Traits are optional; anything outside 1–5 is treated as "not rated".
  const traits = TRAIT_KEYS.map((k) => {
    const n = Number(values[k]);
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
  });
  return { cat: { name, breed, age, notes, traits } };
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
  const { name, breed, age, notes, traits } = parsed.cat;

  db()
    .prepare(
      `UPDATE cats SET name = ?, breed = ?, age_years = ?, notes = ?, ${TRAIT_KEYS.map((k) => `${k} = ?`).join(", ")}
       WHERE id = ? AND owner_id = ?`,
    )
    .run(name, breed, age, notes, ...traits, catId, owner.id);
  revalidatePath("/", "layout");
  redirect(`/cats/${catId}`);
}

export async function deleteCatAction(catId: number) {
  const owner = await requireOwnCat(catId);
  // This cat's RSVPs are removed by ON DELETE CASCADE.
  db().prepare("DELETE FROM cats WHERE id = ? AND owner_id = ?").run(catId, owner.id);
  revalidatePath("/", "layout");
  redirect("/me");
}

export async function addCatAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const parsed = parseCat(form);
  if ("error" in parsed) return parsed.error;
  const { name, breed, age, notes, traits } = parsed.cat;

  const result = db()
    .prepare(
      `INSERT INTO cats (owner_id, name, breed, age_years, notes, ${TRAIT_KEYS.join(", ")})
       VALUES (?, ?, ?, ?, ?, ${TRAIT_KEYS.map(() => "?").join(", ")})`,
    )
    .run(owner.id, name, breed, age, notes, ...traits);
  redirect(`/cats/${result.lastInsertRowid}`);
}

// ---------- meetups ----------

export async function createMeetupAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const title = text(form, "title", 80);
  const description = text(form, "description", 1000);
  const venue = text(form, "venue", 120);
  const city = text(form, "city", 60);
  const startsAt = text(form, "starts_at", 16);
  const maxCats = Number(text(form, "max_cats", 3) || 6);
  const point = parseLatLng(form.get("lat"), form.get("lng"));
  const isPrivate = form.get("location_private") === "on" ? 1 : 0;
  const values = Object.fromEntries(
    ["title", "description", "venue", "city", "starts_at", "max_cats", "lat", "lng"].map((k) => [k, text(form, k, 1000)]),
  );
  if (isPrivate) values.location_private = "on";
  const fail = (error: string) => ({ error, values });

  if (!rateLimit(`meetup:owner:${owner.id}`, 10, 24 * 60 * 60)) return fail("That's a lot of meetups for one day. Try again tomorrow.");
  if (!title || !venue || !city) return fail("Title, venue and city are required.");
  if (!point) return fail("Drop a pin on the map so cats know where to go.");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startsAt)) return fail("Pick a date and time.");
  if (startsAt < nowLocal()) return fail("That time is in the past.");
  if (!Number.isInteger(maxCats) || maxCats < 2 || maxCats > 50) return fail("Room for 2–50 cats, please.");

  // Public venues: store the exact spot (~1 m). Private homes: everyone sees a point
  // rounded to ~1 km; the exact spot is encrypted and shown only to people going.
  const exact = { lat: Math.round(point.lat * 1e5) / 1e5, lng: Math.round(point.lng * 1e5) / 1e5 };
  const shown = isPrivate ? blur(exact) : exact;

  const id = transaction(() => {
    const result = db()
      .prepare(
        `INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats, lat, lng, geohash, location_private)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(owner.id, title, description, venue, city, startsAt, maxCats, shown.lat, shown.lng, geohash(shown, 7), isPrivate);
    const id = Number(result.lastInsertRowid);
    if (isPrivate) {
      // Needs the row id for the encryption context, so it's a second write in the same transaction.
      db()
        .prepare("UPDATE meetups SET exact_location_enc = ? WHERE id = ?")
        .run(encryptField(JSON.stringify(exact), `meetups.exact_location:${id}`), id);
    }
    return id;
  });
  redirect(`/meetups/${id}?created=1`);
}

export async function rsvpAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const catIds = form.getAll("cat_id").map(Number).filter(Number.isInteger);
  if (catIds.length === 0) return { error: "Choose at least one cat to bring." };

  const conn = db();
  const meetup = conn.prepare("SELECT max_cats, starts_at FROM meetups WHERE id = ?").get(meetupId) as
    | { max_cats: number; starts_at: string }
    | undefined;
  if (!meetup) return { error: "That meetup no longer exists." };
  if (meetup.starts_at < nowLocal()) return { error: "This meetup has already started." };

  // Only cats that belong to this owner.
  const owned = new Set(
    (conn.prepare("SELECT id FROM cats WHERE owner_id = ?").all(owner.id) as { id: number }[]).map((c) => c.id),
  );
  const chosen = catIds.filter((id) => owned.has(id));
  if (chosen.length === 0) return { error: "Choose at least one of your cats." };

  // Count and insert under one write lock, so two owners can't both take the last spot.
  // If there isn't room, the transaction rolls back and the owner's old RSVP stays as it was.
  try {
    transaction(() => {
      conn.prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
      const taken = (conn.prepare("SELECT COUNT(*) AS n FROM rsvps WHERE meetup_id = ?").get(meetupId) as { n: number }).n;
      if (taken + chosen.length > meetup.max_cats) throw new CapacityError(meetup.max_cats - taken);
      const insert = conn.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");
      for (const id of chosen) insert.run(meetupId, id, owner.id);
    });
  } catch (e) {
    if (e instanceof CapacityError) return { error: `Only ${e.spotsLeft} spot(s) left.` };
    throw e;
  }
  refresh();
  return { saved: true, message: "Purrfect! You're going. 🐾" };
}

class CapacityError extends Error {
  constructor(public spotsLeft: number) {
    super("Not enough spots left");
  }
}

export async function cancelRsvpAction(meetupId: number) {
  const owner = await requireOwner();
  db().prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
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

/** Declines a request, cancels one you sent, or unfriends. All are the same delete. */
export async function removeFriendAction(otherId: number) {
  const owner = await requireOther(otherId);
  const [low, high] = friendPair(owner.id, otherId);
  db().prepare("DELETE FROM friendships WHERE owner_low = ? AND owner_high = ?").run(low, high);
  afterFriendChange();
}
