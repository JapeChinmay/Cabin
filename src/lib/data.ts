import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { decryptField } from "./crypto";
import { openDb, SCHEMA_VERSION } from "./db";
import { distanceKm, geohashNeighbourhood, type LatLng } from "./geo";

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
  /** The point anyone may see: exact for public venues, blurred to ~1 km for private homes. */
  lat: number | null;
  lng: number | null;
  location_private: number;
};
export type Attendee = Cat & { owner_name: string };

/** In production the __Host- prefix makes browsers refuse the cookie unless it's Secure, host-only and path=/. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-cabin_session" : "cabin_session";

/** How far "nearby" reaches. Kept within what a 3×3 block of precision-4 geohash cells always covers. */
export const NEARBY_KM = 15;
/** Distance for the "near me" meetup filter (precision-3 cells). */
export const MEETUPS_NEAR_KM = 50;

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

/**
 * SQL that matches rows whose geohash `column` starts with any cell around `point`.
 * Each cell becomes an index range scan, because geohashes that share a prefix sort together.
 */
function geoRanges(column: string, point: LatLng, precision: number) {
  const cells = geohashNeighbourhood(point, precision);
  return {
    sql: `(${cells.map(() => `(${column} >= ? AND ${column} < ?)`).join(" OR ")})`,
    params: cells.flatMap((c) => [c, `${c}~`]), // "~" sorts after every geohash character
  };
}

/** Current local time in the same format as <input type="datetime-local">. */
export function nowLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// node:sqlite is synchronous, so every read first calls connection() to make sure
// it runs per request instead of being baked into the prerendered page.

export type CurrentOwner = Owner & { email: string | null; avatar_url: string | null; has_google: number; discoverable: number };

/** The signed-in owner, from the session cookie. Expired sessions are ignored. */
export const getCurrentOwner = cache(async (): Promise<CurrentOwner | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await connection(); // reads the clock below
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return get<CurrentOwner>(
    `SELECT o.id, o.name, o.city, o.bio, o.email, o.avatar_url, o.discoverable, (o.google_sub IS NOT NULL) AS has_google
     FROM sessions s JOIN owners o ON o.id = s.owner_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    tokenHash,
    new Date().toISOString(),
  );
});

// ---------- locations ----------

/** An owner's own saved location (rounded to ~1 km), decrypted. Only ever show this to that owner. */
export const getOwnerLocation = cache(async (ownerId: number): Promise<LatLng | null> => {
  await connection();
  const row = get<{ location_enc: string | null }>("SELECT location_enc FROM owners WHERE id = ?", ownerId);
  const json = decryptField(row?.location_enc, `owners.location:${ownerId}`);
  return json ? (JSON.parse(json) as LatLng) : null;
});

export type NearbyOwner = Owner & { distance_km: number; cats: string[] };

/**
 * Discoverable owners near `viewer`, closest first. Candidates come from an index range
 * scan on the coarse cell; exact distances need the encrypted location, so we decrypt
 * only those few rows.
 */
export async function getNearbyOwners(viewerId: number, near: LatLng): Promise<NearbyOwner[]> {
  await connection();
  const range = geoRanges("location_cell", near, 4);
  const rows = all<Owner & { location_enc: string }>(
    `SELECT id, name, city, bio, location_enc FROM owners
     WHERE discoverable = 1 AND id != ? AND ${range.sql}
     LIMIT 500`,
    viewerId,
    ...range.params,
  );
  const nearby = rows
    .map(({ location_enc, ...owner }) => {
      const json = decryptField(location_enc, `owners.location:${owner.id}`);
      return json ? { ...owner, distance_km: distanceKm(near, JSON.parse(json) as LatLng) } : null;
    })
    .filter((o): o is Owner & { distance_km: number } => o !== null && o.distance_km <= NEARBY_KM)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, 50);
  if (nearby.length === 0) return [];

  const cats = all<{ owner_id: number; name: string }>(
    `SELECT owner_id, name FROM cats WHERE owner_id IN (${nearby.map(() => "?").join(",")}) ORDER BY name`,
    ...nearby.map((o) => o.id),
  );
  return nearby.map((o) => ({ ...o, cats: cats.filter((c) => c.owner_id === o.id).map((c) => c.name) }));
}

// ---------- meetups ----------

// Lists the columns on purpose: exact_location_enc must never be selected by accident.
const MEETUP_SELECT = `
  SELECT m.id, m.host_id, m.title, m.description, m.venue, m.city, m.starts_at, m.max_cats,
         m.lat, m.lng, m.location_private, o.name AS host_name,
         (SELECT COUNT(*) FROM rsvps r WHERE r.meetup_id = m.id) AS cat_count
  FROM meetups m JOIN owners o ON o.id = m.host_id`;

export async function getUpcomingMeetups(filter: { city?: string; near?: LatLng } = {}): Promise<Meetup[]> {
  await connection();
  const where = ["m.starts_at >= ?"];
  const params: Param[] = [nowLocal()];
  if (filter.city) {
    where.push("m.city LIKE ? ESCAPE '\\'");
    params.push(`%${filter.city.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  }
  if (filter.near) {
    const range = geoRanges("m.geohash", filter.near, 3);
    where.push(range.sql);
    params.push(...range.params);
  }
  const meetups = all<Meetup>(`${MEETUP_SELECT} WHERE ${where.join(" AND ")} ORDER BY m.starts_at LIMIT 200`, ...params);
  const near = filter.near;
  return near
    ? meetups.filter((m) => m.lat !== null && m.lng !== null && distanceKm(near, { lat: m.lat, lng: m.lng }) <= MEETUPS_NEAR_KM)
    : meetups;
}

export async function getMeetup(id: number): Promise<Meetup | null> {
  await connection();
  return get<Meetup>(`${MEETUP_SELECT} WHERE m.id = ?`, id);
}

/**
 * Where to show a meetup on the map for this viewer. For private homes, only the host
 * and owners with a cat going get the exact spot; everyone else gets the blurred point.
 */
export async function getMeetupLocationFor(meetup: Meetup, viewerId: number | null): Promise<(LatLng & { exact: boolean }) | null> {
  if (meetup.lat === null || meetup.lng === null) return null;
  const blurred = { lat: meetup.lat, lng: meetup.lng, exact: !meetup.location_private };
  if (!meetup.location_private || viewerId === null) return blurred;
  await connection();
  const allowed =
    meetup.host_id === viewerId ||
    get("SELECT 1 FROM rsvps WHERE meetup_id = ? AND owner_id = ? LIMIT 1", meetup.id, viewerId) !== null;
  if (!allowed) return blurred;
  const row = get<{ exact_location_enc: string | null }>("SELECT exact_location_enc FROM meetups WHERE id = ?", meetup.id);
  const json = decryptField(row?.exact_location_enc, `meetups.exact_location:${meetup.id}`);
  return json ? { ...(JSON.parse(json) as LatLng), exact: true } : blurred;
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

/** Upcoming meetups that any of the owner's friends host or are going to. */
export async function getFriendsMeetups(ownerId: number): Promise<Meetup[]> {
  await connection();
  return all<Meetup>(
    `WITH friends AS (
       SELECT CASE WHEN owner_low = ? THEN owner_high ELSE owner_low END AS id
       FROM friendships WHERE status = 'accepted' AND (owner_low = ? OR owner_high = ?)
     )
     ${MEETUP_SELECT}
     WHERE m.starts_at >= ?
       AND (m.host_id IN (SELECT id FROM friends)
            OR m.id IN (SELECT meetup_id FROM rsvps WHERE owner_id IN (SELECT id FROM friends)))
     ORDER BY m.starts_at LIMIT 20`,
    ownerId,
    ownerId,
    ownerId,
    nowLocal(),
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

// ---------- friends ----------

/** Friendship rows always store the smaller id first. */
export const friendPair = (a: number, b: number) => (a < b ? [a, b] : [b, a]) as [number, number];

export type FriendStatus = "none" | "friends" | "sent" | "received";

/** Each other owner's friendship status with `ownerId`, keyed by their id. */
export async function getFriendStatuses(ownerId: number): Promise<Map<number, FriendStatus>> {
  await connection();
  const rows = all<{ other: number; status: string; requested_by: number }>(
    `SELECT CASE WHEN owner_low = ? THEN owner_high ELSE owner_low END AS other, status, requested_by
     FROM friendships WHERE owner_low = ? OR owner_high = ?`,
    ownerId,
    ownerId,
    ownerId,
  );
  return new Map(
    rows.map((r) => [r.other, r.status === "accepted" ? "friends" : r.requested_by === ownerId ? "sent" : "received"]),
  );
}

export type FriendEntry = Owner & { since: string; cats: string[] };

/** Friends, requests received and requests sent, for the friends page. */
export async function getFriendLists(ownerId: number) {
  await connection();
  const rows = all<Owner & { status: string; requested_by: number; since: string }>(
    `SELECT o.id, o.name, o.city, o.bio, f.status, f.requested_by, COALESCE(f.accepted_at, f.created_at) AS since
     FROM friendships f
     JOIN owners o ON o.id = CASE WHEN f.owner_low = ? THEN f.owner_high ELSE f.owner_low END
     WHERE f.owner_low = ? OR f.owner_high = ?
     ORDER BY since DESC`,
    ownerId,
    ownerId,
    ownerId,
  );
  const cats = rows.length
    ? all<{ owner_id: number; name: string }>(
        `SELECT owner_id, name FROM cats WHERE owner_id IN (${rows.map(() => "?").join(",")}) ORDER BY name`,
        ...rows.map((r) => r.id),
      )
    : [];
  const entry = ({ id, name, city, bio, since }: (typeof rows)[number]): FriendEntry => ({
    id,
    name,
    city,
    bio,
    since,
    cats: cats.filter((c) => c.owner_id === id).map((c) => c.name),
  });
  return {
    friends: rows.filter((r) => r.status === "accepted").map(entry),
    received: rows.filter((r) => r.status === "pending" && r.requested_by !== ownerId).map(entry),
    sent: rows.filter((r) => r.status === "pending" && r.requested_by === ownerId).map(entry),
  };
}

export async function countFriendRequests(ownerId: number) {
  await connection();
  return (
    get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM friendships
       WHERE status = 'pending' AND requested_by != ? AND (owner_low = ? OR owner_high = ?)`,
      ownerId,
      ownerId,
      ownerId,
    )?.n ?? 0
  );
}
