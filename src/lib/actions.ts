"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { randomUUID } from "node:crypto";
import { TEMPERAMENTS } from "./db";
import { db, getCurrentOwner, nowLocal, SESSION_COOKIE } from "./data";

export type FormState = { error?: string };

function text(form: FormData, key: string, max = 200) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

async function requireOwner() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/join");
  return owner;
}

export async function joinAction(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name", 60);
  const city = text(form, "city", 60);
  const bio = text(form, "bio", 500);
  if (!name || !city) return { error: "Please tell us your name and city." };

  const token = randomUUID();
  db().prepare("INSERT INTO owners (name, city, bio, token) VALUES (?, ?, ?, ?)").run(name, city, bio, token);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  redirect("/cats/new");
}

export async function leaveAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

export async function addCatAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const name = text(form, "name", 40);
  const breed = text(form, "breed", 60);
  const notes = text(form, "notes", 500);
  const temperament = text(form, "temperament", 20);
  const ageRaw = text(form, "age_years", 3);
  const age = ageRaw === "" ? null : Number(ageRaw);

  if (!name) return { error: "Every cat needs a name." };
  if (!(TEMPERAMENTS as readonly string[]).includes(temperament)) return { error: "Pick a temperament." };
  if (age !== null && (!Number.isInteger(age) || age < 0 || age > 30)) return { error: "Age should be 0–30 years." };

  db()
    .prepare("INSERT INTO cats (owner_id, name, breed, age_years, temperament, notes) VALUES (?, ?, ?, ?, ?, ?)")
    .run(owner.id, name, breed, age, temperament, notes);
  redirect("/me");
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
