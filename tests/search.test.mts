import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { openDb } from "../src/lib/db.ts";
import { search, toFtsQuery, type SearchViewer } from "../src/lib/search.ts";
import type { SearchResults } from "../src/types/index.ts";

const NOW = "2026-12-09T12:00";

/** A fresh database: four neighbours, their cats, a few meetups and one lost cat alert. */
function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "cabin-search-"));
  const conn = openDb(path.join(dir, "test.db"));
  const owner = (name: string, city = "Pune") =>
    Number(conn.prepare("INSERT INTO owners (name, city, token, email) VALUES (?, ?, ?, ?)").run(name, city, `t-${name}`, `${name}@cabin.test`).lastInsertRowid);
  const rohan = owner("Rohan");
  const leo = owner("Leo");
  const mira = owner("Mira", "Bengaluru");
  const asha = owner("Asha");
  const cat = (ownerId: number, name: string, breed = "") =>
    Number(conn.prepare("INSERT INTO cats (owner_id, name, breed) VALUES (?, ?, ?)").run(ownerId, name, breed).lastInsertRowid);
  const mango = cat(rohan, "Mango", "Indie");
  cat(leo, "Noodle", "Siamese mix");
  cat(mira, "Mochi");
  const meetup = (hostId: number, title: string, startsAt = "2026-12-20T16:00", venue = "Purrfect Brew café") =>
    Number(
      conn
        .prepare("INSERT INTO meetups (host_id, title, venue, city, starts_at) VALUES (?, ?, ?, 'Pune', ?)")
        .run(hostId, title, venue, startsAt).lastInsertRowid,
    );
  const lost = Number(
    conn
      .prepare(
        "INSERT INTO lost_cats (cat_id, owner_id, description, last_seen_at, lat, lng, geohash) VALUES (?, ?, 'Ginger with white socks', '2026-12-05T19:00', 18.5, 73.8, 'tek5')",
      )
      .run(mango, rohan).lastInsertRowid,
  );
  const cleanup = () => {
    conn.close();
    rmSync(dir, { recursive: true, force: true });
  };
  const me = (id: number): SearchViewer => ({ id, here: null });
  const run = (query: string, viewer: SearchViewer = me(leo)) => search(conn, { query, viewer, now: NOW });
  return { conn, rohan, leo, mira, asha, mango, lost, meetup, run, me, cleanup };
}

/** Every hit, top result included, as "kind:title". */
const all = (r: SearchResults) =>
  [r.top, ...r.groups.meetup, ...r.groups.cat, ...r.groups.owner, ...r.groups.lost].filter((h) => h !== null).map((h) => `${h.kind}:${h.title}`);

test("what people type becomes a safe prefix query", () => {
  assert.equal(toFtsQuery("m"), null, "too short");
  assert.equal(toFtsQuery("  !! "), null);
  assert.equal(toFtsQuery("hap mang"), '"hap"* "mang"*');
  assert.equal(toFtsQuery('mango" OR owners:*'), '"mango"* "OR"* "owners"*', "quotes and operators are stripped");
  assert.equal(toFtsQuery("a b c d e f g h"), '"a"* "b"* "c"* "d"* "e"* "f"*', "at most six words");
});

test("finds by the start of a word, ignoring accents, best match first", () => {
  const t = setup();
  try {
    t.meetup(t.asha, "Sunbeam social");
    assert.deepEqual(all(t.run("mang")), ["cat:Mango", "lost:Mango is missing"]);
    assert.deepEqual(all(t.run("cafe")), ["meetup:Sunbeam social"], "café matches cafe");
    const r = t.run("noodle");
    assert.equal(r.top?.title, "Noodle");
    assert.equal(r.groups.cat.length, 0, "the top result isn't repeated in its group");
  } finally {
    t.cleanup();
  }
});

test("signed-out visitors only find meetups and cats", () => {
  const t = setup();
  try {
    assert.deepEqual(all(t.run("mango", null)), ["cat:Mango"]);
    assert.deepEqual(all(t.run("rohan", null)), []);
  } finally {
    t.cleanup();
  }
});

test("past and cancelled meetups are left out", () => {
  const t = setup();
  try {
    t.meetup(t.asha, "Picnic upcoming");
    t.meetup(t.asha, "Picnic past", "2026-12-01T10:00");
    const cancelled = t.meetup(t.asha, "Picnic cancelled");
    t.conn.prepare("UPDATE meetups SET cancelled_at = datetime('now') WHERE id = ?").run(cancelled);
    assert.deepEqual(all(t.run("picnic")), ["meetup:Picnic upcoming"]);
  } finally {
    t.cleanup();
  }
});

test("blocks work both ways, and suspended accounts disappear", () => {
  const t = setup();
  try {
    t.meetup(t.rohan, "Rohan's rooftop");
    t.conn.prepare("INSERT INTO blocks (blocker_id, blocked_id) VALUES (?, ?)").run(t.rohan, t.leo);
    assert.deepEqual(all(t.run("rohan")), [], "Leo was blocked by Rohan");
    assert.deepEqual(all(t.run("mango")), [], "nor his cat or alert");
    assert.deepEqual(all(t.run("rohan", t.me(t.asha))).sort(), ["meetup:Rohan's rooftop", "owner:Rohan"]);

    t.conn.prepare("UPDATE owners SET suspended_at = datetime('now') WHERE id = ?").run(t.mira);
    assert.deepEqual(all(t.run("mochi")), []);
    assert.deepEqual(all(t.run("mira")), []);
  } finally {
    t.cleanup();
  }
});

test("only open lost cat alerts, and the index follows edits and deletes", () => {
  const t = setup();
  try {
    t.conn.prepare("UPDATE cats SET name = 'Mangoes' WHERE id = ?").run(t.mango);
    assert.deepEqual(all(t.run("mangoes")), ["cat:Mangoes", "lost:Mangoes is missing"], "a rename reaches the alert too");
    assert.deepEqual(all(t.run("socks")), ["lost:Mangoes is missing"], "the description is searchable");

    t.conn.prepare("UPDATE lost_cats SET status = 'found' WHERE id = ?").run(t.lost);
    assert.deepEqual(all(t.run("socks")), []);

    const id = t.meetup(t.asha, "Kitten hour");
    t.conn.prepare("UPDATE meetups SET title = 'Senior cats tea' WHERE id = ?").run(id);
    assert.deepEqual(all(t.run("kitten")), []);
    assert.deepEqual(all(t.run("senior tea")), ["meetup:Senior cats tea"]);
    t.conn.prepare("DELETE FROM meetups WHERE id = ?").run(id);
    assert.deepEqual(all(t.run("senior")), []);
    assert.equal((t.conn.prepare("SELECT count(*) AS n FROM search_index WHERE kind = 'meetup'").get() as { n: number }).n, 0);
  } finally {
    t.cleanup();
  }
});

test("no private fields are searchable", () => {
  const t = setup();
  try {
    assert.deepEqual(all(t.run("cabin test")), [], "emails aren't indexed");
    assert.deepEqual(all(t.run("leo@cabin")), []);
  } finally {
    t.cleanup();
  }
});
