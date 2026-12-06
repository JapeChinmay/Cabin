import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db";

export type Owner = { id: number; name: string; city: string; bio: string };
export type Cat = {
  id: number;
  owner_id: number;
  name: string;
  breed: string;
  age_years: number | null;
  temperament: string;
  notes: string;
};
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

const globalForDb = globalThis as unknown as { cabinDb?: DatabaseSync };

/** Shared connection, reused across hot reloads in development. */
export function db() {
  globalForDb.cabinDb ??= openDb();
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

export const getCurrentOwner = cache(async (): Promise<Owner | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return get<Owner>("SELECT id, name, city, bio FROM owners WHERE token = ?", token);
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

export async function getCatsForOwner(ownerId: number): Promise<Cat[]> {
  await connection();
  return all<Cat>("SELECT * FROM cats WHERE owner_id = ? ORDER BY name", ownerId);
}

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
