"use server";

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import { TRAIT_KEYS } from "./db";
import { db, getCurrentOwner, nowLocal } from "./data";
import { endSession, hashPassword, isEmail, legacyToken, normalizeEmail, startSession, verifyPassword } from "./auth";

export type FormState = { error?: string; saved?: boolean; values?: Record<string, string> };

function text(form: FormData, key: string, max = 200) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

async function requireOwner() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  return owner;
}

/**
 * After signing in or out, every page the browser has cached may be wrong
 * (e.g. a "please sign in" redirect), so drop the whole client cache.
 */
function afterAuthChange(to: string): never {
  revalidatePath("/", "layout");
  redirect(to);
}

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name", 60);
  const city = text(form, "city", 60);
  const email = normalizeEmail(text(form, "email", 254));
  const password = String(form.get("password") ?? "");
  const values = { name, city, email };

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
  const password = String(form.get("password") ?? "");
  const owner = db().prepare("SELECT id, password_hash FROM owners WHERE email = ?").get(email) as
    | { id: number; password_hash: string | null }
    | undefined;

  // Same message whether the email or the password is wrong, so emails can't be probed.
  if (!owner || !(await verifyPassword(password, owner.password_hash))) {
    return { error: "Email or password is incorrect. If you joined with Google, use “Continue with Google”.", values: { email } };
  }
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
  return { saved: true };
}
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

export async function createMeetupAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const title = text(form, "title", 80);
  const description = text(form, "description", 1000);
  const venue = text(form, "venue", 120);
  const city = text(form, "city", 60);
  const startsAt = text(form, "starts_at", 16);
  const maxCats = Number(text(form, "max_cats", 3) || 6);

  if (!title || !venue || !city) return { error: "Title, venue and city are required." };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startsAt)) return { error: "Pick a date and time." };
  if (startsAt < nowLocal()) return { error: "That time is in the past." };
  if (!Number.isInteger(maxCats) || maxCats < 2 || maxCats > 50) return { error: "Room for 2–50 cats, please." };

  const result = db()
    .prepare(
      "INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(owner.id, title, description, venue, city, startsAt, maxCats);
  redirect(`/meetups/${result.lastInsertRowid}`);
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

  conn.exec("BEGIN");
  try {
    conn.prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
    const taken = (conn.prepare("SELECT COUNT(*) AS n FROM rsvps WHERE meetup_id = ?").get(meetupId) as { n: number }).n;
    if (taken + chosen.length > meetup.max_cats) {
      conn.exec("ROLLBACK");
      return { error: `Only ${meetup.max_cats - taken} spot(s) left.` };
    }
    const insert = conn.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");
    for (const id of chosen) insert.run(meetupId, id, owner.id);
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
  refresh();
  return {};
}

export async function cancelRsvpAction(meetupId: number) {
  const owner = await requireOwner();
  db().prepare("DELETE FROM rsvps WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
  refresh();
}
