/**
 * Search across meetups, cats, people and lost cat alerts.
 *
 * Plain functions over a database connection, with no Next.js imports, so the rules can be
 * tested on a temporary database. The index (migration 6) holds only public text; who may
 * see what is decided here, at query time, so a block or a suspension applies at once:
 *
 * - Meetups: everyone. Upcoming and not cancelled, from hosts who aren't suspended.
 * - Cats: everyone. Not from suspended owners.
 * - People and lost cat alerts: signed-in members only. Open alerts only.
 * - Signed in: nothing from anyone you blocked or who blocked you.
 * - Never: emails, phone numbers, exact locations (distances are rounded, as everywhere).
 */
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { LatLng, SearchHit, SearchKind, SearchResults } from "../types/index.ts";
import { formatWhen } from "./format.ts";
import { describeDistance, distanceKm } from "./geo.ts";

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_CHARS = 60;
const MAX_TERMS = 6;
/** Candidates read from the index before filtering; plenty for 5 (or 20) per group. */
const CANDIDATES = 200;

export type SearchViewer = { id: number; here: LatLng | null } | null;

/**
 * Turns what someone typed into an FTS5 query: every word must match, the last letters of
 * each word as a prefix ("hap mang" finds "Happy Mango"). Only letters and digits survive,
 * so nothing typed can change the query's meaning. Null if there's nothing to search for.
 */
export function toFtsQuery(input: string): string | null {
  const text = input.normalize("NFKC").slice(0, SEARCH_MAX_CHARS);
  const terms = (text.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, MAX_TERMS);
  if (terms.join("").length < SEARCH_MIN_CHARS) return null;
  return terms.map((t) => `"${t}"*`).join(" ");
}

const EMPTY = (): Record<SearchKind, SearchHit[]> => ({ meetup: [], cat: [], owner: [], lost: [] });

export function search(
  conn: DatabaseSync,
  { query, viewer, now, perGroup = 5, only }: { query: string; viewer: SearchViewer; now: string; perGroup?: number; only?: SearchKind },
): SearchResults {
  const fts = toFtsQuery(query);
  const empty: SearchResults = { query, top: null, groups: EMPTY(), total: 0 };
  if (!fts) return empty;

  // People and lost cat alerts are for members only.
  const kinds: SearchKind[] = (viewer ? ["meetup", "cat", "owner", "lost"] : ["meetup", "cat"]).filter(
    (k) => !only || k === only,
  ) as SearchKind[];
  if (!kinds.length) return empty;

  // Title matches count 8x a match in the rest of the text. bm25: lower is better.
  const candidates = conn
    .prepare(
      `SELECT kind, ref_id, bm25(search_index, 0, 0, 8, 1) AS score FROM search_index
       WHERE search_index MATCH ? AND kind IN (${kinds.map(() => "?").join(",")})
       ORDER BY score LIMIT ${CANDIDATES}`,
    )
    .all(fts, ...kinds) as { kind: SearchKind; ref_id: number; score: number }[];

  const ids: Record<SearchKind, number[]> = { meetup: [], cat: [], owner: [], lost: [] };
  for (const c of candidates) ids[c.kind].push(c.ref_id);

  const visible = new Map<string, SearchHit>();
  const put = (hit: SearchHit) => visible.set(`${hit.kind}:${hit.id}`, hit);
  const here = viewer?.here ?? null;
  const away = (p: { lat: number | null; lng: number | null }) =>
    here && p.lat !== null && p.lng !== null ? describeDistance(distanceKm(here, { lat: p.lat, lng: p.lng })) : null;

  // "Nobody either of us blocked", for a column holding an owner id.
  // Its two parameters come from `blockParams`.
  const notBlocked = (col: string) =>
    viewer
      ? `AND ${col} NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
         AND ${col} NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)`
      : "";
  const blockParams = viewer ? [viewer.id, viewer.id] : [];
  const list = (xs: number[]) => xs.map(() => "?").join(",");
  const rows = <T,>(sql: string, ...params: SQLInputValue[]) => conn.prepare(sql).all(...params) as T[];

  if (ids.meetup.length) {
    for (const m of rows<{ id: number; title: string; venue: string; city: string; starts_at: string; lat: number | null; lng: number | null }>(
      `SELECT m.id, m.title, m.venue, m.city, m.starts_at, m.lat, m.lng
       FROM meetups m JOIN owners o ON o.id = m.host_id
       WHERE m.id IN (${list(ids.meetup)}) AND m.cancelled_at IS NULL AND m.starts_at >= ? AND o.suspended_at IS NULL ${notBlocked("m.host_id")}`,
      ...ids.meetup,
      now,
      ...blockParams,
    )) {
      const where = away(m) ?? `${m.venue}, ${m.city}`;
      put({ kind: "meetup", id: m.id, title: m.title, detail: `${formatWhen(m.starts_at)} · ${where}`, href: `/meetups/${m.id}` });
    }
  }

  if (ids.cat.length) {
    for (const c of rows<{ id: number; name: string; breed: string; owner_name: string }>(
      `SELECT c.id, c.name, c.breed, o.name AS owner_name
       FROM cats c JOIN owners o ON o.id = c.owner_id
       WHERE c.id IN (${list(ids.cat)}) AND o.suspended_at IS NULL ${notBlocked("c.owner_id")}`,
      ...ids.cat,
      ...blockParams,
    )) {
      const detail = [c.breed, `${c.owner_name}'s cat`].filter(Boolean).join(" · ");
      put({ kind: "cat", id: c.id, title: c.name, detail, href: `/cats/${c.id}`, catId: c.id });
    }
  }

  if (viewer && ids.owner.length) {
    for (const o of rows<{ id: number; name: string; city: string }>(
      `SELECT o.id, o.name, o.city FROM owners o
       WHERE o.id IN (${list(ids.owner)}) AND o.suspended_at IS NULL ${notBlocked("o.id")}`,
      ...ids.owner,
      ...blockParams,
    )) {
      put({ kind: "owner", id: o.id, title: o.name, detail: o.id === viewer.id ? "You" : o.city || "Cabin member", href: `/owners/${o.id}` });
    }
  }

  if (viewer && ids.lost.length) {
    for (const l of rows<{ id: number; cat_id: number; name: string; lat: number; lng: number; last_seen_at: string }>(
      `SELECT l.id, l.cat_id, c.name, l.lat, l.lng, l.last_seen_at
       FROM lost_cats l JOIN cats c ON c.id = l.cat_id JOIN owners o ON o.id = l.owner_id
       WHERE l.id IN (${list(ids.lost)}) AND l.status = 'missing' AND o.suspended_at IS NULL ${notBlocked("l.owner_id")}`,
      ...ids.lost,
      ...blockParams,
    )) {
      const detail = `Missing · ${away(l) ?? `last seen ${formatWhen(l.last_seen_at)}`}`;
      put({ kind: "lost", id: l.id, title: `${l.name} is missing`, detail, href: `/lost/${l.id}`, catId: l.cat_id });
    }
  }

  // Back into rank order; the best one becomes the top result.
  const ranked = candidates.map((c) => visible.get(`${c.kind}:${c.ref_id}`)).filter((h): h is SearchHit => !!h);
  const groups = EMPTY();
  const top = only ? null : (ranked[0] ?? null);
  for (const hit of ranked) {
    if (hit === top) continue;
    if (groups[hit.kind].length < perGroup) groups[hit.kind].push(hit);
  }
  return { query, top, groups, total: ranked.length };
}
