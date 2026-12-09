import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "../src/lib/db.ts";
import { closeAlert, markFound, reopenAlert } from "../src/lib/lost-status.ts";

/** A fresh database with every migration applied, plus an owner, their cat's open alert and three neighbours. */
function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "cabin-test-"));
  const conn = openDb(path.join(dir, "test.db"));
  const owner = (name: string) =>
    Number(
      conn.prepare("INSERT INTO owners (name, city, token, email) VALUES (?, 'Pune', ?, ?)").run(name, `t-${name}`, `${name.toLowerCase()}@cabin.test`)
        .lastInsertRowid,
    );
  const rohan = owner("Rohan");
  const leo = owner("Leo");
  const mira = owner("Mira");
  const asha = owner("Asha");
  const cat = Number(conn.prepare("INSERT INTO cats (owner_id, name) VALUES (?, 'Mango')").run(rohan).lastInsertRowid);
  const lost = Number(
    conn
      .prepare(
        "INSERT INTO lost_cats (cat_id, owner_id, last_seen_at, lat, lng, geohash, contact_enc) VALUES (?, ?, '2026-12-05T19:00', 18.5, 73.8, 'tek5', 'secret')",
      )
      .run(cat, rohan).lastInsertRowid,
  );
  const post = (author: number, kind: "sighting" | "post", body = "Seen near the bakery") => {
    const id = Number(
      conn.prepare("INSERT INTO lost_posts (lost_cat_id, author_id, kind, body) VALUES (?, ?, ?, ?)").run(lost, author, kind, body).lastInsertRowid,
    );
    conn.prepare("UPDATE lost_posts SET conversation_id = id WHERE id = ?").run(id);
    conn.prepare("UPDATE lost_cats SET post_count = post_count + 1, sighting_count = sighting_count + ? WHERE id = ?").run(kind === "sighting" ? 1 : 0, lost);
    return id;
  };
  const cleanup = () => {
    conn.close();
    rmSync(dir, { recursive: true, force: true });
  };
  const me = { id: rohan, name: "Rohan" };
  /** Rohan marks Mango found, thanking Mira. */
  const found = () => markFound(conn, { lostId: lost, me, note: "He was in the shed!", via: "cabin", thanked: [mira] });
  return { conn, rohan, leo, mira, asha, cat, lost, post, cleanup, me, markFound: found };
}

const alertRow = (conn: DatabaseSync, id: number) =>
  conn.prepare("SELECT status, found_via, contact_enc, resolved_post_id, post_count, resolution_note FROM lost_cats WHERE id = ?").get(id) as {
    status: string;
    found_via: string | null;
    contact_enc: string | null;
    resolved_post_id: number | null;
    post_count: number;
    resolution_note: string;
  };
const helped = (conn: DatabaseSync, id: number) => (conn.prepare("SELECT helped_count FROM owners WHERE id = ?").get(id) as { helped_count: number }).helped_count;
const emails = (conn: DatabaseSync) =>
  (conn.prepare("SELECT payload FROM jobs WHERE kind = 'email' ORDER BY id").all() as { payload: string }[]).map(
    (j) => JSON.parse(j.payload) as { to: string; subject: string },
  );

test("marking found posts the news, deletes the phone number, credits helpers and emails them", () => {
  const t = setup();
  try {
    t.post(t.leo, "sighting");
    t.post(t.mira, "post", "Shared it in our group");
    t.post(t.asha, "post", "Good luck!");

    const result = t.markFound();
    assert.ok(result.ok);

    const alert = alertRow(t.conn, t.lost);
    assert.equal(alert.status, "found");
    assert.equal(alert.found_via, "cabin");
    assert.equal(alert.contact_enc, null, "the phone number is deleted");
    assert.equal(alert.resolved_post_id, result.postId);
    assert.equal(alert.post_count, 4, "the 'is home' post counts as a post");

    const news = t.conn.prepare("SELECT kind, event, body, author_id FROM lost_posts WHERE id = ?").get(result.postId) as Record<string, unknown>;
    assert.deepEqual({ ...news }, { kind: "post", event: "found", body: "He was in the shed!", author_id: t.rohan });

    // Leo posted a sighting; Mira was thanked; Asha only cheered, so isn't credited.
    assert.equal(helped(t.conn, t.leo), 1);
    assert.equal(helped(t.conn, t.mira), 1);
    assert.equal(helped(t.conn, t.asha), 0);
    assert.equal(helped(t.conn, t.rohan), 0, "owners don't credit themselves");

    const sent = emails(t.conn);
    assert.equal(sent.length, 3, "everyone who posted hears the news");
    assert.match(sent.find((e) => e.to === "mira@cabin.test")!.subject, /You helped bring Mango home/);
    assert.match(sent.find((e) => e.to === "asha@cabin.test")!.subject, /Mango is home/);
  } finally {
    t.cleanup();
  }
});

test("an alert can only be marked found once, and only by its owner", () => {
  const t = setup();
  try {
    assert.deepEqual(markFound(t.conn, { lostId: t.lost, me: { id: t.leo, name: "Leo" }, note: "", via: null, thanked: [] }), {
      ok: false,
      error: "This alert isn't yours or no longer exists.",
    });
    assert.ok(t.markFound().ok);
    const again = t.markFound();
    assert.equal(again.ok, false, "a double tap or a second tab does nothing");
    assert.equal(alertRow(t.conn, t.lost).post_count, 1);
  } finally {
    t.cleanup();
  }
});

test("people the owner can't thank are ignored", () => {
  const t = setup();
  try {
    t.post(t.mira, "post");
    t.conn.prepare("INSERT INTO blocks (blocker_id, blocked_id) VALUES (?, ?)").run(t.mira, t.rohan);
    // Asha never posted on the alert; Mira blocked the owner.
    assert.ok(markFound(t.conn, { lostId: t.lost, me: t.me, note: "", via: null, thanked: [t.asha, t.mira] }).ok);
    assert.equal(helped(t.conn, t.asha), 0);
    assert.equal(helped(t.conn, t.mira), 0);
  } finally {
    t.cleanup();
  }
});

test("the note and how they were found are validated", () => {
  const t = setup();
  try {
    assert.equal(markFound(t.conn, { lostId: t.lost, me: t.me, note: "x".repeat(281), via: null, thanked: [] }).ok, false);
    assert.equal(markFound(t.conn, { lostId: t.lost, me: t.me, note: "", via: "magic" as never, thanked: [] }).ok, false);
    assert.equal(alertRow(t.conn, t.lost).status, "missing");
  } finally {
    t.cleanup();
  }
});

test("closing keeps the reason private and adds a quiet marker to the timeline", () => {
  const t = setup();
  try {
    const result = closeAlert(t.conn, { lostId: t.lost, ownerId: t.rohan, reason: "Rehomed with family" });
    assert.ok(result.ok);
    const alert = alertRow(t.conn, t.lost);
    assert.equal(alert.status, "closed");
    assert.equal(alert.resolution_note, "Rehomed with family");
    assert.equal(alert.contact_enc, null);
    const marker = t.conn.prepare("SELECT event, body FROM lost_posts WHERE id = ?").get(result.postId) as { event: string; body: string };
    assert.deepEqual({ ...marker }, { event: "closed", body: "" });
  } finally {
    t.cleanup();
  }
});

test("reopening takes back helpers' credit, and can be found again", () => {
  const t = setup();
  try {
    t.post(t.leo, "sighting");
    assert.ok(t.markFound().ok);
    assert.equal(helped(t.conn, t.leo), 1);

    assert.ok(reopenAlert(t.conn, { lostId: t.lost, ownerId: t.rohan }).ok);
    const alert = alertRow(t.conn, t.lost);
    assert.equal(alert.status, "missing");
    assert.equal(alert.resolved_post_id, null);
    assert.equal(helped(t.conn, t.leo), 0);
    assert.equal(emails(t.conn).length, 1, "reopening doesn't email anyone");

    assert.ok(t.markFound().ok);
    assert.equal(helped(t.conn, t.leo), 1, "credit is given once per found alert");
  } finally {
    t.cleanup();
  }
});

test("reopening is only for a week, only for owner-resolved alerts, and never makes two open alerts", () => {
  const t = setup();
  try {
    assert.equal(reopenAlert(t.conn, { lostId: t.lost, ownerId: t.rohan }).ok, false, "already open");

    assert.ok(t.markFound().ok);
    t.conn.prepare("UPDATE lost_cats SET resolved_at = datetime('now', '-8 days') WHERE id = ?").run(t.lost);
    assert.equal(reopenAlert(t.conn, { lostId: t.lost, ownerId: t.rohan }).ok, false, "too late");

    t.conn.prepare("UPDATE lost_cats SET resolved_at = datetime('now') WHERE id = ?").run(t.lost);
    t.conn
      .prepare("INSERT INTO lost_cats (cat_id, owner_id, last_seen_at, lat, lng, geohash) VALUES (?, ?, '2026-12-09T08:00', 18.5, 73.8, 'tek5')")
      .run(t.cat, t.rohan);
    assert.deepEqual(reopenAlert(t.conn, { lostId: t.lost, ownerId: t.rohan }), { ok: false, error: "This cat already has another open alert." });

    // A moderator's closure has no status post, so the owner can't undo it.
    const other = setup();
    try {
      other.conn.prepare("UPDATE lost_cats SET status = 'closed', resolved_at = datetime('now') WHERE id = ?").run(other.lost);
      assert.equal(reopenAlert(other.conn, { lostId: other.lost, ownerId: other.rohan }).ok, false);
    } finally {
      other.cleanup();
    }
  } finally {
    t.cleanup();
  }
});
