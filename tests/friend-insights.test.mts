import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openDb } from "../src/lib/db.ts";
import { commonGround, isEmptyGround, suggestFriends } from "../src/lib/friend-insights.ts";

const NOW = "2026-12-09T12:00";

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "cabin-friends-"));
  const conn = openDb(path.join(dir, "test.db"));
  const run = (sql: string, ...p: (string | number | null)[]) => Number(conn.prepare(sql).run(...p).lastInsertRowid);
  const owner = (name: string) => run("INSERT INTO owners (name, city, token) VALUES (?, 'Pune', ?)", name, `t-${name}`);
  const cat = (ownerId: number, name: string) => run("INSERT INTO cats (owner_id, name) VALUES (?, ?)", ownerId, name);
  const meetup = (host: number, title: string, startsAt: string) =>
    run("INSERT INTO meetups (host_id, title, venue, city, starts_at) VALUES (?, ?, 'Park', 'Pune', ?)", host, title, startsAt);
  const rsvp = (meetupId: number, catId: number, ownerId: number) =>
    run("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)", meetupId, catId, ownerId);
  const friends = (a: number, b: number, accepted = true) =>
    run(
      "INSERT INTO friendships (owner_low, owner_high, requested_by, status) VALUES (?, ?, ?, ?)",
      Math.min(a, b),
      Math.max(a, b),
      b,
      accepted ? "accepted" : "pending",
    );
  const lost = (catId: number, ownerId: number) =>
    run(
      "INSERT INTO lost_cats (cat_id, owner_id, last_seen_at, lat, lng, geohash) VALUES (?, ?, '2026-12-01T20:00', 18.5, 73.8, 'tek5')",
      catId,
      ownerId,
    );
  const sighting = (lostId: number, authorId: number) =>
    run("INSERT INTO lost_posts (lost_cat_id, author_id, kind, body) VALUES (?, ?, 'sighting', 'Saw it')", lostId, authorId);
  const cleanup = () => {
    conn.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return { conn, run, owner, cat, meetup, rsvp, friends, lost, sighting, cleanup };
}

test("common ground covers meetups, lost cats and friends, in both directions", () => {
  const t = setup();
  try {
    const asha = t.owner("Asha");
    const leo = t.owner("Leo");
    const rohan = t.owner("Rohan");
    const biscuit = t.cat(asha, "Biscuit");
    const noodle = t.cat(leo, "Noodle");
    const mango = t.cat(rohan, "Mango");

    const picnic = t.meetup(leo, "Rooftop picnic", "2026-12-07T16:00"); // Leo hosts, Asha goes
    t.rsvp(picnic, biscuit, asha);
    const social = t.meetup(asha, "Sunbeam social", "2026-12-12T15:00"); // upcoming, Asha hosts, Leo goes
    t.rsvp(social, noodle, leo);
    const called = t.meetup(rohan, "Called off", "2026-12-01T10:00");
    t.rsvp(called, biscuit, asha);
    t.rsvp(called, noodle, leo);
    t.run("UPDATE meetups SET cancelled_at = '2026-11-30' WHERE id = ?", called);

    const biscuitLost = t.lost(biscuit, asha);
    t.sighting(biscuitLost, leo); // Leo helped Asha
    const mangoLost = t.lost(mango, rohan);
    t.sighting(mangoLost, asha); // both helped Rohan
    t.sighting(mangoLost, leo);
    const deleted = t.sighting(mangoLost, asha);
    t.run("UPDATE lost_posts SET deleted_at = 'x' WHERE id = ?", deleted);

    t.friends(asha, rohan);
    t.friends(leo, rohan);
    t.friends(asha, leo, false);

    const g = commonGround(t.conn, asha, leo, NOW);
    assert.deepEqual(
      g.meetups.map((m) => [m.title, m.past, m.hosted_by]),
      [
        ["Sunbeam social", false, "me"],
        ["Rooftop picnic", true, "them"],
      ],
      "newest first, cancelled meetups left out",
    );
    assert.deepEqual(g.helpedMe.map((a) => a.cat), ["Biscuit"]);
    assert.deepEqual(g.helpedThem, []);
    assert.deepEqual(g.helpedTogether, [{ id: mangoLost, cat: "Mango", owner: "Rohan" }]);
    assert.deepEqual(g.mutualFriends.map((f) => f.name), ["Rohan"]);

    // From Leo's side the same facts are mirrored.
    const back = commonGround(t.conn, leo, asha, NOW);
    assert.deepEqual(back.helpedThem.map((a) => a.cat), ["Biscuit"]);
    assert.equal(back.meetups[0].hosted_by, "them");

    const stranger = t.owner("Mira");
    assert.ok(isEmptyGround(commonGround(t.conn, asha, stranger, NOW)));
  } finally {
    t.cleanup();
  }
});

test("suggests people from finished meetups only, and skips anyone who shouldn't be", () => {
  const t = setup();
  try {
    const asha = t.owner("Asha");
    const people = Object.fromEntries(
      ["Priya", "Dev", "Leo", "Blocked", "Suspended", "Dismissed", "Later", "Cancelled", "Friend"].map((n) => [n, t.owner(n)]),
    );
    const catOf = Object.fromEntries(Object.entries(people).map(([n, id]) => [n, t.cat(id, `${n}'s cat`)]));
    const biscuit = t.cat(asha, "Biscuit");
    t.cat(people.Priya, "Priya's new kitten"); // newer, but never came to a meetup

    const stretch = t.meetup(people.Priya, "Stretch", "2026-12-03T08:00");
    for (const n of ["Priya", "Dev", "Leo", "Blocked", "Suspended", "Dismissed", "Friend"]) t.rsvp(stretch, catOf[n], people[n]);
    t.rsvp(stretch, biscuit, asha);
    t.run("INSERT INTO meetup_checkins (meetup_id, cat_id, owner_id, mood) VALUES (?, ?, ?, 'loved')", stretch, biscuit, asha);
    t.run("INSERT INTO meetup_checkins (meetup_id, cat_id, owner_id, mood) VALUES (?, ?, ?, 'loved')", stretch, catOf.Priya, people.Priya);

    const justNow = t.meetup(asha, "Still going", "2026-12-09T11:00"); // started an hour ago: not over yet
    t.rsvp(justNow, catOf.Later, people.Later);
    const soon = t.meetup(asha, "Upcoming", "2026-12-15T11:00");
    t.rsvp(soon, catOf.Later, people.Later);
    const called = t.meetup(asha, "Called off", "2026-12-01T11:00");
    t.rsvp(called, catOf.Cancelled, people.Cancelled);
    t.run("UPDATE meetups SET cancelled_at = '2026-11-30' WHERE id = ?", called);

    t.friends(asha, people.Friend);
    t.friends(asha, people.Leo, false); // pending request
    t.run("INSERT INTO blocks (blocker_id, blocked_id) VALUES (?, ?)", people.Blocked, asha);
    t.run("UPDATE owners SET suspended_at = 'x' WHERE id = ?", people.Suspended);
    t.run("INSERT INTO friend_suggestion_dismissals (owner_id, other_id) VALUES (?, ?)", asha, people.Dismissed);

    const s = suggestFriends(t.conn, asha, NOW);
    assert.deepEqual(
      s.map((x) => x.name),
      ["Priya", "Dev"],
    );
    assert.equal(s[0].catsGotOn, true, "both cats loved it");
    assert.equal(s[1].catsGotOn, false);
    assert.deepEqual(s[0].met.map((m) => m.title), ["Stretch"]);
    assert.deepEqual(
      s[0].cats.map((c) => c.name),
      ["Priya's cat", "Priya's new kitten"],
      "the cat you met comes first, ahead of a newer one that stayed home",
    );
  } finally {
    t.cleanup();
  }
});

test("more, recent meetups and friends in common rank higher", () => {
  const t = setup();
  try {
    const asha = t.owner("Asha");
    const old = t.owner("Old");
    const recent = t.owner("Recent");
    const mutual = t.owner("Mutual");
    const shared = t.owner("Shared");
    const biscuit = t.cat(asha, "Biscuit");
    const c = (id: number) => t.cat(id, "c");

    const longAgo = t.meetup(asha, "Long ago", "2026-07-01T10:00");
    const lastWeek = t.meetup(asha, "Last week", "2026-12-02T10:00");
    t.rsvp(longAgo, biscuit, asha);
    t.rsvp(lastWeek, biscuit, asha);
    t.rsvp(longAgo, c(old), old);
    t.rsvp(lastWeek, c(recent), recent);
    t.rsvp(longAgo, c(mutual), mutual);
    t.friends(asha, shared);
    t.friends(mutual, shared);

    const s = suggestFriends(t.conn, asha, NOW);
    assert.deepEqual(
      s.map((x) => x.name),
      ["Mutual", "Recent", "Old"],
      "a friend in common outweighs a fresher meetup; a fresher meetup outweighs an old one",
    );
    assert.equal(s[0].mutualFriends, 1);
    assert.ok(s[1].score > s[2].score);
    assert.deepEqual(suggestFriends(t.conn, asha, NOW, 1).map((x) => x.name), ["Mutual"], "limit");
  } finally {
    t.cleanup();
  }
});
