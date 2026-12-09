import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { decryptField } from "./crypto";
import { openDb, SCHEMA_VERSION } from "./db";
import { commonGround, suggestFriends } from "./friend-insights";
import { distanceKm, geohashNeighbourhood } from "./geo";
import { adminEmails, LOST_ALERT_KM } from "./notify";
import { search } from "./search";
import { nowLocal } from "./time";
import type {
  ActivityItem,
  ActivityTab,
  Attendee,
  Cat,
  CatWithOwner,
  CatRef,
  Checkin,
  CommonGround,
  CurrentOwner,
  FriendEntry,
  FriendSuggestion,
  FriendStatus,
  LatLng,
  LostCat,
  LostHelper,
  LostPost,
  LostStatus,
  Meetup,
  Mood,
  NearbyOwner,
  Owner,
  PostState,
  Report,
  SearchKind,
  WaitlistEntry,
} from "../types";

export { nowLocal };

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


// node:sqlite is synchronous, so every read first calls connection() to make sure
// it runs per request instead of being baked into the prerendered page.

/** The signed-in owner, from the session cookie. Expired sessions and suspended accounts are ignored. */
export const getCurrentOwner = cache(async (): Promise<CurrentOwner | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await connection(); // reads the clock below
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const owner = get<Omit<CurrentOwner, "is_admin">>(
    `SELECT o.id, o.name, o.city, o.bio, o.email, o.avatar_url, o.discoverable, (o.google_sub IS NOT NULL) AS has_google,
            o.email_verified_at, o.email_notifications, o.lost_alerts
     FROM sessions s JOIN owners o ON o.id = s.owner_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND o.suspended_at IS NULL`,
    tokenHash,
    new Date().toISOString(),
  );
  if (!owner) return null;
  return { ...owner, is_admin: !!owner.email_verified_at && !!owner.email && adminEmails().includes(owner.email) };
});

// ---------- locations ----------

/** An owner's own saved location (rounded to ~1 km), decrypted. Only ever show this to that owner. */
export const getOwnerLocation = cache(async (ownerId: number): Promise<LatLng | null> => {
  await connection();
  const row = get<{ location_enc: string | null }>("SELECT location_enc FROM owners WHERE id = ?", ownerId);
  const json = decryptField(row?.location_enc, `owners.location:${ownerId}`);
  return json ? (JSON.parse(json) as LatLng) : null;
});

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
     WHERE discoverable = 1 AND id != ? AND suspended_at IS NULL AND ${range.sql}
       AND id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
       AND id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)
     LIMIT 500`,
    viewerId,
    viewerId,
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

  const cats = catsByOwner(nearby.map((o) => o.id));
  return nearby.map((o) => ({ ...o, cats: cats.get(o.id) ?? [] }));
}

/**
 * Each owner's cats, for avatars: any that are missing first, then newest first.
 * One query for the whole list, however many people are on the page.
 */
function catsByOwner(ownerIds: number[]): Map<number, CatRef[]> {
  const ids = [...new Set(ownerIds)];
  const map = new Map<number, CatRef[]>();
  if (!ids.length) return map;
  const rows = all<{ owner_id: number; id: number; name: string; missing: number }>(
    `SELECT c.owner_id, c.id, c.name,
       EXISTS (SELECT 1 FROM lost_cats l WHERE l.cat_id = c.id AND l.status = 'missing') AS missing
     FROM cats c WHERE c.owner_id IN (${ids.map(() => "?").join(",")})
     ORDER BY missing DESC, c.id DESC`,
    ...ids,
  );
  for (const { owner_id, id, name, missing } of rows) {
    map.set(owner_id, [...(map.get(owner_id) ?? []), missing ? { id, name, missing: true } : { id, name }]);
  }
  return map;
}

/** Cats for each owner's avatar, keyed by owner id. */
export async function getCatRefs(ownerIds: number[]) {
  await connection();
  return catsByOwner(ownerIds);
}

// ---------- meetups ----------

// Lists the columns on purpose: exact_location_enc must never be selected by accident.
const MEETUP_SELECT = `
  SELECT m.id, m.host_id, m.title, m.description, m.venue, m.city, m.starts_at, m.max_cats,
         m.lat, m.lng, m.location_private, m.cancelled_at, m.series_id, m.requires_vaccination, o.name AS host_name,
         (SELECT COUNT(*) FROM rsvps r WHERE r.meetup_id = m.id) AS cat_count
  FROM meetups m JOIN owners o ON o.id = m.host_id`;

export async function getUpcomingMeetups(filter: { city?: string; near?: LatLng } = {}): Promise<Meetup[]> {
  await connection();
  const where = ["m.starts_at >= ?", "m.cancelled_at IS NULL", "o.suspended_at IS NULL"];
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
  return get<Owner>("SELECT id, name, city, bio, created_at, helped_count FROM owners WHERE id = ?", id);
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
     WHERE m.starts_at >= ? AND m.cancelled_at IS NULL AND m.id IN (SELECT meetup_id FROM rsvps WHERE cat_id = ?)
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
     WHERE m.starts_at >= ? AND m.cancelled_at IS NULL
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
  const cats = catsByOwner(rows.map((r) => r.id));
  const entry = ({ id, name, city, bio, since }: (typeof rows)[number]): FriendEntry => ({
    id,
    name,
    city,
    bio,
    since,
    cats: cats.get(id) ?? [],
  });
  return {
    friends: rows.filter((r) => r.status === "accepted").map(entry),
    received: rows.filter((r) => r.status === "pending" && r.requested_by !== ownerId).map(entry),
    sent: rows.filter((r) => r.status === "pending" && r.requested_by === ownerId).map(entry),
  };
}

/** What the viewer has in common with each of `others` (for friend requests). */
export async function getCommonGrounds(ownerId: number, others: number[]): Promise<Map<number, CommonGround>> {
  await connection();
  const now = nowLocal();
  return new Map(others.map((id) => [id, commonGround(db(), ownerId, id, now)]));
}

/** People the viewer met at meetups that are over, best first. */
export async function getFriendSuggestions(ownerId: number, limit = 6): Promise<FriendSuggestion[]> {
  await connection();
  return suggestFriends(db(), ownerId, nowLocal(), limit);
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

// ---------- trust & safety ----------

/** Whether the viewer blocked `otherId`, and whether `otherId` blocked the viewer. */
export async function getBlockStatus(viewerId: number, otherId: number) {
  await connection();
  const rows = all<{ blocker_id: number }>(
    "SELECT blocker_id FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)",
    viewerId,
    otherId,
    otherId,
    viewerId,
  );
  return { iBlocked: rows.some((r) => r.blocker_id === viewerId), blockedMe: rows.some((r) => r.blocker_id === otherId) };
}

/** Owners the viewer has blocked. */
export async function getBlockedOwners(viewerId: number) {
  await connection();
  return all<{ id: number; name: string; city: string; created_at: string }>(
    `SELECT o.id, o.name, o.city, b.created_at FROM blocks b JOIN owners o ON o.id = b.blocked_id
     WHERE b.blocker_id = ? ORDER BY b.created_at DESC`,
    viewerId,
  );
}

/** Ids of owners the viewer has blocked (one direction: used for warnings). */
export async function getBlockedIds(viewerId: number) {
  await connection();
  return new Set(all<{ id: number }>("SELECT blocked_id AS id FROM blocks WHERE blocker_id = ?", viewerId).map((r) => r.id));
}

/** The moderation queue, oldest first, with enough context to act on each report. */
export async function getReports(status: "open" | "closed" = "open"): Promise<Report[]> {
  await connection();
  return all<Report>(
    `SELECT r.id, r.reporter_id, rep.name AS reporter_name, r.target_type, r.target_id, r.reason, r.details, r.status, r.created_at,
       CASE r.target_type
         WHEN 'owner' THEN (SELECT name FROM owners WHERE id = r.target_id)
         WHEN 'cat' THEN (SELECT name FROM cats WHERE id = r.target_id)
         WHEN 'meetup' THEN (SELECT title FROM meetups WHERE id = r.target_id)
         WHEN 'lost_cat' THEN (SELECT c.name FROM lost_cats l JOIN cats c ON c.id = l.cat_id WHERE l.id = r.target_id)
         WHEN 'lost_post' THEN (SELECT '“' || substr(body, 1, 80) || '”' FROM lost_posts WHERE id = r.target_id AND removed_at IS NULL AND deleted_at IS NULL)
       END AS target_label,
       CASE r.target_type
         WHEN 'owner' THEN r.target_id
         WHEN 'cat' THEN (SELECT owner_id FROM cats WHERE id = r.target_id)
         WHEN 'meetup' THEN (SELECT host_id FROM meetups WHERE id = r.target_id)
         WHEN 'lost_cat' THEN (SELECT owner_id FROM lost_cats WHERE id = r.target_id)
         WHEN 'lost_post' THEN (SELECT author_id FROM lost_posts WHERE id = r.target_id)
       END AS target_owner_id,
       NULL AS target_owner_suspended,
       (SELECT COUNT(*) FROM reports r2 WHERE r2.target_type = r.target_type AND r2.target_id = r.target_id AND r2.status = 'open') AS open_reports_on_target
     FROM reports r LEFT JOIN owners rep ON rep.id = r.reporter_id
     WHERE ${status === "open" ? "r.status = 'open'" : "r.status != 'open'"}
     ORDER BY r.created_at ${status === "open" ? "ASC" : "DESC"} LIMIT 200`,
  ).map((r) => ({
    ...r,
    target_owner_suspended:
      r.target_owner_id === null ? null : (get<{ s: string | null }>("SELECT suspended_at AS s FROM owners WHERE id = ?", r.target_owner_id)?.s ?? null),
  }));
}

export async function getSuspendedOwners() {
  await connection();
  return all<{ id: number; name: string; email: string | null; suspended_at: string }>(
    "SELECT id, name, email, suspended_at FROM owners WHERE suspended_at IS NOT NULL ORDER BY suspended_at DESC LIMIT 100",
  );
}

// ---------- running meetups ----------

export async function getAnnouncements(meetupId: number) {
  await connection();
  return all<{ id: number; body: string; created_at: string }>(
    "SELECT id, body, created_at FROM meetup_announcements WHERE meetup_id = ? ORDER BY created_at DESC, id DESC LIMIT 50",
    meetupId,
  );
}

export async function getWaitlist(meetupId: number): Promise<WaitlistEntry[]> {
  await connection();
  return all<WaitlistEntry>(
    `SELECT w.cat_id, c.name AS cat_name, w.owner_id, o.name AS owner_name, w.created_at
     FROM waitlist w JOIN cats c ON c.id = w.cat_id JOIN owners o ON o.id = w.owner_id
     WHERE w.meetup_id = ? ORDER BY w.created_at`,
    meetupId,
  );
}

/** Other dates of a repeating meetup that haven't been cancelled. */
export async function getSeriesDates(seriesId: string | null, exceptId: number) {
  if (!seriesId) return [];
  await connection();
  return all<{ id: number; starts_at: string }>(
    "SELECT id, starts_at FROM meetups WHERE series_id = ? AND id != ? AND cancelled_at IS NULL AND starts_at >= ? ORDER BY starts_at",
    seriesId,
    exceptId,
    nowLocal(),
  );
}

/** The viewer's own check-ins for a meetup, by cat. */
export async function getMyCheckins(meetupId: number, ownerId: number) {
  await connection();
  return all<Checkin>("SELECT meetup_id, cat_id, mood, note, created_at FROM meetup_checkins WHERE meetup_id = ? AND owner_id = ?", meetupId, ownerId);
}

/** Counts of moods for a meetup, for the host. No names, no notes. */
export async function getCheckinSummary(meetupId: number) {
  await connection();
  const rows = all<{ mood: Mood; n: number }>("SELECT mood, COUNT(*) AS n FROM meetup_checkins WHERE meetup_id = ? GROUP BY mood", meetupId);
  return { stressed: 0, okay: 0, loved: 0, ...Object.fromEntries(rows.map((r) => [r.mood, r.n])) } as Record<Mood, number>;
}

/** A cat's meetup history, for its owner only. */
export async function getCatHistory(catId: number) {
  await connection();
  return all<Checkin & { title: string; starts_at: string }>(
    `SELECT k.meetup_id, k.cat_id, k.mood, k.note, k.created_at, m.title, m.starts_at
     FROM meetup_checkins k JOIN meetups m ON m.id = k.meetup_id
     WHERE k.cat_id = ? ORDER BY m.starts_at DESC LIMIT 30`,
    catId,
  );
}

// ---------- lost cats ----------

const LOST_SELECT = `
  SELECT l.id, l.cat_id, c.name AS cat_name, c.breed, l.owner_id, o.name AS owner_name, l.description, l.last_seen_at,
         l.lat, l.lng, l.status, l.created_at, l.resolved_at, l.reopened_at, l.found_via, l.resolved_post_id,
         l.sighting_count AS sightings, l.post_count AS posts
  FROM lost_cats l JOIN cats c ON c.id = l.cat_id JOIN owners o ON o.id = l.owner_id`;

/** Active alerts within LOST_ALERT_KM of `near`, closest first. Signed-in members only. */
export async function getLostCatsNear(near: LatLng, viewerId: number) {
  await connection();
  const range = geoRanges("l.geohash", near, 4);
  return all<LostCat>(
    `${LOST_SELECT}
     WHERE l.status = 'missing' AND o.suspended_at IS NULL AND ${range.sql}
       AND l.owner_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
       AND l.owner_id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)
     LIMIT 200`,
    ...range.params,
    viewerId,
    viewerId,
  )
    .map((l) => ({ ...l, distance_km: distanceKm(near, l) }))
    .filter((l) => l.distance_km <= LOST_ALERT_KM)
    .sort((a, b) => a.distance_km - b.distance_km);
}

export async function getLostCat(id: number) {
  await connection();
  return get<LostCat & { contact_enc: string | null }>(`${LOST_SELECT.replace("l.resolved_at,", "l.resolved_at, l.contact_enc,")} WHERE l.id = ?`, id);
}

export async function getOwnerLostCats(ownerId: number) {
  await connection();
  return all<LostCat>(`${LOST_SELECT} WHERE l.owner_id = ? ORDER BY l.created_at DESC LIMIT 20`, ownerId);
}

/**
 * Whether the owner can still reopen a found or closed alert: only ones they resolved
 * themselves (with a status post), within `days` of resolving.
 */
export async function canReopenLostAlert(id: number, days: number) {
  await connection();
  return !!get<{ ok: number }>(
    "SELECT 1 AS ok FROM lost_cats WHERE id = ? AND status != 'missing' AND resolved_post_id IS NOT NULL AND resolved_at > datetime('now', ?)",
    id,
    `-${days} days`,
  );
}

/** The cat's open alert, if it has one. */
export async function getOpenLostAlertForCat(catId: number) {
  await connection();
  return get<{ id: number }>("SELECT id FROM lost_cats WHERE cat_id = ? AND status = 'missing'", catId);
}

// ---------- lost cat posts ----------

type PostRow = Omit<LostPost, "liked" | "state" | "author_cats"> & { author_cats_json: string | null; liked: number; deleted_at: string | null; removed_at: string | null; unavailable: number };

export const POSTS_PAGE = 20;
export const REPLIES_PAGE = 30;

/**
 * Every post query goes through here, so blocking, suspensions, deletions and moderation are
 * applied the same way everywhere. `viewer` fills the three `?` placeholders in this order.
 */
const POST_COLUMNS = `
         p.id, p.lost_cat_id, p.author_id, a.name AS author_name, p.parent_id, pa.name AS parent_author_name,
         (SELECT json_group_array(json_object('id', x.id, 'name', x.name, 'missing', x.missing)) FROM (
            SELECT c.id, c.name, (l.status = 'missing' AND l.cat_id = c.id) AS missing FROM cats c, lost_cats l
            WHERE c.owner_id = p.author_id AND l.id = p.lost_cat_id
            ORDER BY (l.cat_id = c.id) DESC, c.id DESC LIMIT 3) x) AS author_cats_json,
         (SELECT COUNT(*) FROM cats c WHERE c.owner_id = p.author_id) AS author_cat_count,
         p.conversation_id, p.kind, p.event, p.body, p.lat, p.lng, p.seen_at, p.reply_count, p.like_count, p.created_at,
         p.deleted_at, p.removed_at,
         EXISTS (SELECT 1 FROM lost_post_likes k WHERE k.post_id = p.id AND k.owner_id = ?) AS liked,
         (a.suspended_at IS NOT NULL OR EXISTS (
            SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = p.author_id) OR (b.blocker_id = p.author_id AND b.blocked_id = ?)
         )) AS unavailable`;
const POST_JOINS = `
  LEFT JOIN owners a ON a.id = p.author_id
  LEFT JOIN lost_posts pp ON pp.id = p.parent_id
  LEFT JOIN owners pa ON pa.id = pp.author_id`;
const POST_SELECT = `SELECT ${POST_COLUMNS} FROM lost_posts p ${POST_JOINS}`;

function toPost(r: PostRow): LostPost {
  const state: PostState = r.removed_at ? "removed" : r.deleted_at ? "deleted" : r.unavailable ? "unavailable" : "ok";
  const post: LostPost = {
    id: r.id, lost_cat_id: r.lost_cat_id, author_id: r.author_id, author_name: r.author_name,
    author_cats: (JSON.parse(r.author_cats_json ?? "[]") as { id: number; name: string; missing: number }[]).map(({ id, name, missing }) =>
      missing ? { id, name, missing: true } : { id, name },
    ),
    author_cat_count: r.author_cat_count, parent_id: r.parent_id,
    parent_author_name: r.parent_author_name, conversation_id: r.conversation_id, kind: r.kind, event: r.event ?? null, body: r.body, lat: r.lat, lng: r.lng,
    seen_at: r.seen_at, reply_count: r.reply_count, like_count: r.like_count, created_at: r.created_at, liked: !!r.liked, state,
  };
  // Hidden posts keep only what the thread needs: never their text, spot or author.
  return state === "ok"
    ? post
    : { ...post, body: "", lat: null, lng: null, seen_at: null, author_id: null, author_name: null, author_cats: [], author_cat_count: 0 };
}

/** Placeholders only earn a place when someone replied to them. */
const worthShowing = (p: LostPost) => p.state === "ok" || p.reply_count > 0;

/** An alert's timeline, newest first. Keyset paging (`before` an id) stays fast however long it gets. */
export async function getLostTimeline(lostCatId: number, viewerId: number, before?: number) {
  await connection();
  const rows = all<PostRow>(
    `${POST_SELECT}
     WHERE p.lost_cat_id = ? AND p.parent_id IS NULL ${before ? "AND p.id < ?" : ""}
     ORDER BY p.id DESC LIMIT ?`,
    viewerId, viewerId, viewerId, lostCatId, ...(before ? [before] : []), POSTS_PAGE + 1,
  );
  const page = rows.slice(0, POSTS_PAGE).map(toPost);
  return { posts: page.filter(worthShowing), nextBefore: rows.length > POSTS_PAGE ? page[page.length - 1].id : null };
}

export async function getLostPost(postId: number, viewerId: number) {
  await connection();
  const row = get<PostRow>(`${POST_SELECT} WHERE p.id = ?`, viewerId, viewerId, viewerId, postId);
  return row ? toPost(row) : null;
}

/** The posts above this one in its conversation, oldest first (at most `max`). */
export async function getPostAncestors(post: LostPost, viewerId: number, max = 10) {
  await connection();
  const chain: LostPost[] = [];
  let parentId = post.parent_id;
  while (parentId && chain.length < max) {
    const row = get<PostRow>(`${POST_SELECT} WHERE p.id = ?`, viewerId, viewerId, viewerId, parentId);
    if (!row) break;
    const parent = toPost(row);
    chain.unshift(parent);
    parentId = parent.parent_id;
  }
  return chain;
}

/** Direct replies to a post, oldest first, paged `after` an id. */
export async function getPostReplies(postId: number, viewerId: number, after?: number) {
  await connection();
  const rows = all<PostRow>(
    `${POST_SELECT}
     WHERE p.parent_id = ? ${after ? "AND p.id > ?" : ""}
     ORDER BY p.id ASC LIMIT ?`,
    viewerId, viewerId, viewerId, postId, ...(after ? [after] : []), REPLIES_PAGE + 1,
  );
  const page = rows.slice(0, REPLIES_PAGE).map(toPost);
  return { posts: page.filter(worthShowing), nextAfter: rows.length > REPLIES_PAGE ? page[page.length - 1].id : null };
}

/** Recent sightings with a spot, for the map. */
export async function getSightingSpots(lostCatId: number, viewerId: number) {
  await connection();
  return all<PostRow>(
    `${POST_SELECT}
     WHERE p.lost_cat_id = ? AND p.kind = 'sighting' AND p.lat IS NOT NULL
     ORDER BY p.id DESC LIMIT 200`,
    viewerId, viewerId, viewerId, lostCatId,
  )
    .map(toPost)
    .filter((p) => p.state === "ok");
}

/** Who helped with a found alert, people the owner thanked first. */
export async function getLostHelpers(lostCatId: number) {
  await connection();
  return all<{ owner_id: number; name: string; thanked: number }>(
    `SELECT h.owner_id, o.name, h.thanked FROM lost_cat_helpers h JOIN owners o ON o.id = h.owner_id
     WHERE h.lost_cat_id = ? AND o.suspended_at IS NULL ORDER BY h.thanked DESC, o.name LIMIT 50`,
    lostCatId,
  ).map((h): LostHelper => ({ ...h, thanked: !!h.thanked }));
}

/**
 * People the owner can thank when marking an alert found: everyone else who posted on it,
 * with the people who posted sightings first.
 */
export async function getThankablePeople(lostCatId: number, ownerId: number) {
  await connection();
  return all<{ owner_id: number; name: string; sightings: number }>(
    `SELECT p.author_id AS owner_id, o.name, SUM(p.kind = 'sighting') AS sightings
     FROM lost_posts p JOIN owners o ON o.id = p.author_id
     WHERE p.lost_cat_id = ? AND p.author_id != ? AND p.deleted_at IS NULL AND p.removed_at IS NULL AND o.suspended_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = o.id) OR (b.blocker_id = o.id AND b.blocked_id = ?))
     GROUP BY p.author_id ORDER BY sightings DESC, MAX(p.id) DESC LIMIT 24`,
    lostCatId,
    ownerId,
    ownerId,
    ownerId,
  );
}

export const ACTIVITY_PAGE = 20;

type ActivityRow = PostRow & { cat_id: number; cat_name: string; alert_resolved_post_id: number | null; alert_status: LostStatus; alert_owner_id: number; liked_at?: string };

/** Context columns for a post shown away from its alert, and the rules that hide it. */
const ACTIVITY_CONTEXT = `
  JOIN lost_cats l ON l.id = p.lost_cat_id
  JOIN cats c ON c.id = l.cat_id
  JOIN owners lo ON lo.id = l.owner_id`;
const ACTIVITY_VISIBLE = `
  p.deleted_at IS NULL AND p.removed_at IS NULL AND lo.suspended_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = l.owner_id) OR (b.blocker_id = l.owner_id AND b.blocked_id = ?))`;

/**
 * A member's activity on lost cat alerts, newest first, for their profile.
 * - posts: their sightings, updates and "is home" posts (not the closed/reopened markers);
 * - replies: their replies;
 * - likes: posts they liked, only ever for the member themselves.
 * Paged with a keyset cursor (`before`), so it stays fast for very active members.
 * Map spots are never included: a profile shouldn't become a trail of where someone walks.
 */
export async function getOwnerActivity(ownerId: number, viewerId: number, tab: ActivityTab, before?: string) {
  await connection();
  if (tab === "likes" && ownerId !== viewerId) return { items: [] as ActivityItem[], next: null };
  const viewer = [viewerId, viewerId, viewerId];
  let rows: ActivityRow[];
  if (tab === "likes") {
    const [at, id] = (before ?? "").split("~");
    const cursor = at && Number(id) > 0 ? [at, Number(id)] : null;
    rows = all<ActivityRow>(
      `SELECT ${POST_COLUMNS}, l.cat_id, c.name AS cat_name, l.status AS alert_status, l.owner_id AS alert_owner_id, l.resolved_post_id AS alert_resolved_post_id, k2.created_at AS liked_at
       FROM lost_post_likes k2 JOIN lost_posts p ON p.id = k2.post_id ${POST_JOINS} ${ACTIVITY_CONTEXT}
       WHERE k2.owner_id = ? AND ${ACTIVITY_VISIBLE} ${cursor ? "AND (k2.created_at, k2.post_id) < (?, ?)" : ""}
       ORDER BY k2.created_at DESC, k2.post_id DESC LIMIT ?`,
      ...viewer, ownerId, viewerId, viewerId, ...(cursor ?? []), ACTIVITY_PAGE + 1,
    );
  } else {
    const cursor = Number(before) > 0 ? Number(before) : null;
    rows = all<ActivityRow>(
      `SELECT ${POST_COLUMNS}, l.cat_id, c.name AS cat_name, l.status AS alert_status, l.owner_id AS alert_owner_id, l.resolved_post_id AS alert_resolved_post_id
       FROM lost_posts p ${POST_JOINS} ${ACTIVITY_CONTEXT}
       WHERE p.author_id = ? AND p.parent_id IS ${tab === "replies" ? "NOT NULL" : "NULL"}
         AND ${tab === "posts" ? "(p.event IS NULL OR p.event = 'found') AND" : ""} ${ACTIVITY_VISIBLE}
         ${cursor ? "AND p.id < ?" : ""}
       ORDER BY p.id DESC LIMIT ?`,
      ...viewer, ownerId, viewerId, viewerId, ...(cursor ? [cursor] : []), ACTIVITY_PAGE + 1,
    );
  }
  const page = rows.slice(0, ACTIVITY_PAGE);
  const last = page[page.length - 1];
  const next = rows.length > ACTIVITY_PAGE ? (tab === "likes" ? `${last.liked_at}~${last.id}` : String(last.id)) : null;
  const items = page
    .map((r): ActivityItem => ({ ...toPost(r), cat_id: r.cat_id, cat_name: r.cat_name, alert_resolved_post_id: r.alert_resolved_post_id, alert_status: r.alert_status, alert_owner_id: r.alert_owner_id, liked_at: r.liked_at }))
    .filter((p) => p.state === "ok")
    // Never show where a sighting was, only that it was on the map.
    .map((p) => ({ ...p, lat: null, lng: null }));
  return { items, next };
}

// ---------- development ----------

/** Recent queued emails, for the development mailbox. Never used in production. */
export async function getDevMailbox() {
  await connection();
  return all<{ id: number; payload: string; created_at: string; done_at: string | null; failed_at: string | null; last_error: string | null }>(
    "SELECT id, payload, created_at, done_at, failed_at, last_error FROM jobs WHERE kind = 'email' ORDER BY id DESC LIMIT 50",
  ).map((j) => ({ ...j, email: JSON.parse(j.payload) as { to: string; subject: string; text: string } }));
}
/** Search as the current visitor sees it: see search.ts for who may find what. */
export async function searchFor(query: string, opts: { perGroup?: number; only?: SearchKind } = {}) {
  await connection();
  const me = await getCurrentOwner();
  const viewer = me ? { id: me.id, here: await getOwnerLocation(me.id) } : null;
  return search(db(), { query, viewer, now: nowLocal(), ...opts });
}
