import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { openDb, SCHEMA_VERSION } from "./db";

export type Owner = { id: number; name: string; city: string; bio: string; created_at?: string };
export type Cat = {
  id: number;
  owner_id: number;
  name: string;
  breed: string;
  age_years: number | null;
  notes: string;
  skittishness: number | null;
  outgoingness: number | null;
  dominance: number | null;
  spontaneity: number | null;
  friendliness: number | null;
};
export type CatWithOwner = Cat & { owner_name: string; owner_city: string };
export type Meetup = {
  id: number;
  host_id: number;
  host_name: string;
  title: string;
  description: string;
  venue: string;
  city: string;
  starts_at: string;
  max_cats: number;
  cat_count: number;
};
export type Attendee = Cat & { owner_name: string };

export const SESSION_COOKIE = "cabin_session";

const globalForDb = globalThis as unknown as { cabinDb?: DatabaseSync; cabinDbVersion?: number };

/** Shared connection, reused across hot reloads in development (reopened when the schema changes). */
export function db() {
  if (!globalForDb.cabinDb || globalForDb.cabinDbVersion !== SCHEMA_VERSION) {
    globalForDb.cabinDb?.close();
    globalForDb.cabinDb = openDb();
    globalForDb.cabinDbVersion = SCHEMA_VERSION;
  }
  return globalForDb.cabinDb;
}

// node:sqlite returns rows with a null prototype, which React can't pass to Client
// Components. These helpers copy them into plain objects.
type Param = string | number | null;
function all<T>(sql: string, ...params: Param[]): T[] {
  return db().prepare(sql).all(...params).map((row) => ({ ...row }) as T);
}
function get<T>(sql: string, ...params: Param[]): T | null {
  const row = db().prepare(sql).get(...params);
  return row ? ({ ...row } as T) : null;
}

/** Current local time in the same format as <input type="datetime-local">. */
export function nowLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// node:sqlite is synchronous, so every read first calls connection() to make sure
// it runs per request instead of being baked into the prerendered page.

export type CurrentOwner = Owner & { email: string | null; avatar_url: string | null; has_google: number };

/** The signed-in owner, from the session cookie. Expired sessions are ignored. */
export const getCurrentOwner = cache(async (): Promise<CurrentOwner | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await connection(); // reads the clock below
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return get<CurrentOwner>(
    `SELECT o.id, o.name, o.city, o.bio, o.email, o.avatar_url, (o.google_sub IS NOT NULL) AS has_google
     FROM sessions s JOIN owners o ON o.id = s.owner_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    tokenHash,
    new Date().toISOString(),
  );
});

const MEETUP_SELECT = `
  SELECT m.*, o.name AS host_name,
         (SELECT COUNT(*) FROM rsvps r WHERE r.meetup_id = m.id) AS cat_count
  FROM meetups m JOIN owners o ON o.id = m.host_id`;

export async function getUpcomingMeetups(city?: string): Promise<Meetup[]> {
  await connection();
  const now = nowLocal();
  if (city) {
    return all<Meetup>(`${MEETUP_SELECT} WHERE m.starts_at >= ? AND m.city LIKE ? ORDER BY m.starts_at`, now, `%${city}%`);
  }
  return all<Meetup>(`${MEETUP_SELECT} WHERE m.starts_at >= ? ORDER BY m.starts_at`, now);
}

export async function getMeetup(id: number): Promise<Meetup | null> {
  await connection();
  return get<Meetup>(`${MEETUP_SELECT} WHERE m.id = ?`, id);
}

export async function getAttendees(meetupId: number): Promise<Attendee[]> {
  await connection();
  return all<Attendee>(
    `SELECT c.*, o.name AS owner_name FROM rsvps r
     JOIN cats c ON c.id = r.cat_id JOIN owners o ON o.id = r.owner_id
     WHERE r.meetup_id = ? ORDER BY r.created_at`,
    meetupId,
  );
}

export async function getOwner(id: number): Promise<Owner | null> {
  await connection();
  return get<Owner>("SELECT id, name, city, bio, created_at FROM owners WHERE id = ?", id);
}

export async function getCat(id: number): Promise<CatWithOwner | null> {
  await connection();
  return get<CatWithOwner>(
    `SELECT c.*, o.name AS owner_name, o.city AS owner_city
     FROM cats c JOIN owners o ON o.id = c.owner_id WHERE c.id = ?`,
    id,
  );
}

export async function getCatsForOwner(ownerId: number): Promise<Cat[]> {
  await connection();
  return all<Cat>("SELECT * FROM cats WHERE owner_id = ? ORDER BY name", ownerId);
}

/** Upcoming meetups a cat is going to. */
export async function getMeetupsForCat(catId: number): Promise<Meetup[]> {
  await connection();
  return all<Meetup>(
    `${MEETUP_SELECT}
     WHERE m.starts_at >= ? AND m.id IN (SELECT meetup_id FROM rsvps WHERE cat_id = ?)
     ORDER BY m.starts_at`,
    nowLocal(),
    catId,
  );
}

/** Meetups an owner hosts or has cats going to. */
export async function getMeetupsForOwner(ownerId: number): Promise<Meetup[]> {
  await connection();
  return all<Meetup>(
    `${MEETUP_SELECT}
     WHERE m.host_id = ? OR m.id IN (SELECT meetup_id FROM rsvps WHERE owner_id = ?)
     ORDER BY m.starts_at`,
    ownerId,
    ownerId,
  );
}

export async function getCommunityStats() {
  await connection();
  const one = (sql: string) => get<{ n: number }>(sql)?.n ?? 0;
  return {
    owners: one("SELECT COUNT(*) AS n FROM owners"),
    cats: one("SELECT COUNT(*) AS n FROM cats"),
    meetups: one("SELECT COUNT(*) AS n FROM meetups"),
  };
}
