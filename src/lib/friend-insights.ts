/**
 * Friend insights: what two people have in common, and who to suggest as a friend after a meetup.
 * Takes the connection as an argument and has no Next.js imports, so tests can run it directly.
 *
 * "Was at a meetup" means hosting it or having a cat RSVP'd to it. "Looked out for a lost cat"
 * means posting on its alert (a sighting, an update or a reply that wasn't deleted or removed),
 * or being thanked as a helper when it was found.
 */
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { CommonGround, FriendSuggestion, SharedAlert, SharedMeetup } from "../types/index.ts";
import { localStamp } from "./time.ts";

/** A meetup counts as finished this long after it starts (meetups have no end time). */
export const MEETUP_LENGTH_HOURS = 2;
/** Suggestions only look back this far. */
export const SUGGEST_LOOKBACK_DAYS = 180;

const ATTEND = `attend(owner_id, meetup_id) AS (
  SELECT owner_id, meetup_id FROM rsvps
  UNION SELECT host_id, id FROM meetups
)`;
const HELPERS = `helpers(owner_id, lost_cat_id) AS (
  SELECT author_id, lost_cat_id FROM lost_posts WHERE author_id IS NOT NULL AND deleted_at IS NULL AND removed_at IS NULL
  UNION SELECT owner_id, lost_cat_id FROM lost_cat_helpers
)`;
const FRIENDS_OF = (p: string) =>
  `SELECT CASE WHEN owner_low = ${p} THEN owner_high ELSE owner_low END FROM friendships WHERE status = 'accepted' AND (owner_low = ${p} OR owner_high = ${p})`;

// node:sqlite rows have a null prototype; spread them into plain objects for React.
function all<T>(conn: DatabaseSync, sql: string, ...params: SQLInputValue[]): T[] {
  return (conn.prepare(sql).all(...params) as object[]).map((r) => ({ ...r }) as T);
}

const shiftHours = (stamp: string, hours: number) => localStamp(new Date(new Date(stamp).getTime() + hours * 3_600_000));
const daysBetween = (from: string, to: string) => Math.max(0, (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000);

/** Everything `me` and `other` have in common. Cancelled meetups don't count. */
export function commonGround(conn: DatabaseSync, me: number, other: number, now: string): CommonGround {
  const meetups = all<{ id: number; title: string; starts_at: string; host_id: number }>(
    conn,
    `WITH ${ATTEND}
     SELECT m.id, m.title, m.starts_at, m.host_id FROM meetups m
     WHERE m.cancelled_at IS NULL
       AND m.id IN (SELECT meetup_id FROM attend WHERE owner_id = ?)
       AND m.id IN (SELECT meetup_id FROM attend WHERE owner_id = ?)
     ORDER BY m.starts_at DESC LIMIT 10`,
    me,
    other,
  ).map(
    (m): SharedMeetup => ({
      id: m.id,
      title: m.title,
      starts_at: m.starts_at,
      past: m.starts_at < now,
      hosted_by: m.host_id === me ? "me" : m.host_id === other ? "them" : null,
    }),
  );

  // Alerts owned by `owner` that `helper` looked out for.
  const helpedWith = (owner: number, helper: number) =>
    all<SharedAlert>(
      conn,
      `WITH ${HELPERS}
       SELECT l.id, c.name AS cat FROM lost_cats l JOIN cats c ON c.id = l.cat_id
       WHERE l.owner_id = ? AND l.id IN (SELECT lost_cat_id FROM helpers WHERE owner_id = ?)
       ORDER BY l.created_at DESC LIMIT 5`,
      owner,
      helper,
    );

  const helpedTogether = all<SharedAlert>(
    conn,
    `WITH ${HELPERS}
     SELECT l.id, c.name AS cat, o.name AS owner FROM lost_cats l
     JOIN cats c ON c.id = l.cat_id JOIN owners o ON o.id = l.owner_id
     WHERE l.owner_id NOT IN (?, ?) AND o.suspended_at IS NULL
       AND l.id IN (SELECT lost_cat_id FROM helpers WHERE owner_id = ?)
       AND l.id IN (SELECT lost_cat_id FROM helpers WHERE owner_id = ?)
     ORDER BY l.created_at DESC LIMIT 5`,
    me,
    other,
    me,
    other,
  );

  const mutualFriends = all<{ id: number; name: string }>(
    conn,
    `SELECT o.id, o.name FROM owners o
     WHERE o.suspended_at IS NULL AND o.id IN (${FRIENDS_OF("?1")}) AND o.id IN (${FRIENDS_OF("?2")})
     ORDER BY o.name LIMIT 20`,
    me,
    other,
  );

  return { meetups, helpedMe: helpedWith(me, other), helpedThem: helpedWith(other, me), helpedTogether, mutualFriends };
}

export const isEmptyGround = (g: CommonGround) =>
  !g.meetups.length && !g.helpedMe.length && !g.helpedThem.length && !g.helpedTogether.length && !g.mutualFriends.length;

/**
 * People to suggest as friends, from meetups `me` has been to that are over.
 *
 * Everyone else who was at one of those meetups is a candidate, unless you're already friends,
 * a request is pending either way, either of you blocked the other, they're suspended, or you
 * dismissed them. Each candidate scores:
 *   - for each finished meetup together: 1 / (1 + days since / 30), so recent meetups count most
 *   - +0.5 for each of those meetups where both your cats were checked in as having loved it
 *   - +0.75 for each friend in common (up to 3)
 *   - +1 for each lost cat you both looked out for (up to 2)
 * Highest score first; ties go to whoever you met most recently.
 */
export function suggestFriends(conn: DatabaseSync, me: number, now: string, limit = 6): FriendSuggestion[] {
  const finishedBy = shiftHours(now, -MEETUP_LENGTH_HOURS);
  const since = localStamp(new Date(new Date(now).getTime() - SUGGEST_LOOKBACK_DAYS * 86_400_000));

  const rows = all<{ other: number; id: number; title: string; starts_at: string; loved: number }>(
    conn,
    `WITH ${ATTEND},
     mine AS (
       SELECT a.meetup_id FROM attend a JOIN meetups m ON m.id = a.meetup_id
       WHERE a.owner_id = ?1 AND m.cancelled_at IS NULL AND m.starts_at <= ?2 AND m.starts_at >= ?3
     )
     SELECT DISTINCT a.owner_id AS other, m.id, m.title, m.starts_at,
       EXISTS (SELECT 1 FROM meetup_checkins x WHERE x.meetup_id = m.id AND x.owner_id = ?1 AND x.mood = 'loved')
       AND EXISTS (SELECT 1 FROM meetup_checkins y WHERE y.meetup_id = m.id AND y.owner_id = a.owner_id AND y.mood = 'loved') AS loved
     FROM attend a
     JOIN mine ON mine.meetup_id = a.meetup_id
     JOIN meetups m ON m.id = a.meetup_id
     JOIN owners o ON o.id = a.owner_id
     WHERE a.owner_id != ?1 AND o.suspended_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.owner_low = min(?1, a.owner_id) AND f.owner_high = max(?1, a.owner_id))
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?1 AND b.blocked_id = a.owner_id) OR (b.blocker_id = a.owner_id AND b.blocked_id = ?1))
       AND NOT EXISTS (SELECT 1 FROM friend_suggestion_dismissals d WHERE d.owner_id = ?1 AND d.other_id = a.owner_id)
     ORDER BY m.starts_at DESC`,
    me,
    finishedBy,
    since,
  );
  if (!rows.length) return [];

  const byPerson = new Map<number, typeof rows>();
  for (const r of rows) byPerson.set(r.other, [...(byPerson.get(r.other) ?? []), r]);
  const ids = [...byPerson.keys()];
  const marks = ids.map(() => "?").join(",");

  const people = new Map(
    all<{ id: number; name: string; city: string; bio: string }>(conn, `SELECT id, name, city, bio FROM owners WHERE id IN (${marks})`, ...ids).map((o) => [o.id, o]),
  );
  // Cats that came to the meetups you shared go first: those are the ones you'll remember.
  const sharedMeetups = [...new Set(rows.map((r) => r.id))];
  const cats = all<{ owner_id: number; id: number; name: string; missing: number }>(
    conn,
    `SELECT c.owner_id, c.id, c.name,
       EXISTS (SELECT 1 FROM lost_cats l WHERE l.cat_id = c.id AND l.status = 'missing') AS missing
     FROM cats c WHERE c.owner_id IN (${marks})
     ORDER BY EXISTS (SELECT 1 FROM rsvps r WHERE r.cat_id = c.id AND r.meetup_id IN (${sharedMeetups.map(() => "?").join(",")})) DESC,
       missing DESC, c.id DESC`,
    ...ids,
    ...sharedMeetups,
  );
  const mutual = new Map(
    all<{ other: number; n: number }>(
      conn,
      `WITH mine AS (${FRIENDS_OF("?1")})
       SELECT CASE WHEN f.owner_low IN (SELECT * FROM mine) THEN f.owner_high ELSE f.owner_low END AS other, COUNT(*) AS n
       FROM friendships f
       WHERE f.status = 'accepted'
         AND ((f.owner_low IN (SELECT * FROM mine) AND f.owner_high IN (${marks}))
           OR (f.owner_high IN (SELECT * FROM mine) AND f.owner_low IN (${marks})))
       GROUP BY other`,
      me,
      ...ids,
      ...ids,
    ).map((r) => [r.other, r.n]),
  );
  const together = new Map(
    all<{ other: number; n: number }>(
      conn,
      `WITH ${HELPERS}
       SELECT h.owner_id AS other, COUNT(DISTINCT h.lost_cat_id) AS n FROM helpers h JOIN lost_cats l ON l.id = h.lost_cat_id
       WHERE h.owner_id IN (${marks}) AND l.owner_id != ?
         AND h.lost_cat_id IN (SELECT lost_cat_id FROM helpers WHERE owner_id = ?)
       GROUP BY h.owner_id`,
      ...ids,
      me,
      me,
    ).map((r) => [r.other, r.n]),
  );

  const suggestions = ids.map((id): FriendSuggestion => {
    const met = byPerson.get(id)!;
    const mutualFriends = mutual.get(id) ?? 0;
    const helpedTogether = together.get(id) ?? 0;
    const score =
      met.reduce((s, m) => s + 1 / (1 + daysBetween(m.starts_at, now) / 30) + (m.loved ? 0.5 : 0), 0) +
      0.75 * Math.min(mutualFriends, 3) +
      Math.min(helpedTogether, 2);
    const person = people.get(id)!;
    return {
      ...person,
      cats: cats.filter((c) => c.owner_id === id).map((c) => (c.missing ? { id: c.id, name: c.name, missing: true } : { id: c.id, name: c.name })),
      score: Math.round(score * 100) / 100,
      met: met.map(({ id, title, starts_at }) => ({ id, title, starts_at })),
      catsGotOn: met.some((m) => m.loved === 1),
      mutualFriends,
      helpedTogether,
    };
  });

  return suggestions.sort((a, b) => b.score - a.score || b.met[0].starts_at.localeCompare(a.met[0].starts_at)).slice(0, limit);
}
