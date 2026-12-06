import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Opens (and if needed creates) the SQLite database.
 * Uses Node's built-in `node:sqlite`, so contributors don't need to install a database.
 * Set CABIN_DB_PATH to use a different file.
 */
export function openDb(file = process.env.CABIN_DB_PATH ?? path.join(process.cwd(), "data", "cabin.db")) {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS owners (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  city        TEXT NOT NULL,
  bio         TEXT NOT NULL DEFAULT '',
  token       TEXT NOT NULL UNIQUE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cats (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id     INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  breed        TEXT NOT NULL DEFAULT '',
  age_years    INTEGER,
  temperament  TEXT NOT NULL DEFAULT 'curious',
  notes        TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meetups (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  host_id      INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  venue        TEXT NOT NULL,
  city         TEXT NOT NULL,
  starts_at    TEXT NOT NULL, -- local time, "YYYY-MM-DDTHH:MM"
  max_cats     INTEGER NOT NULL DEFAULT 6,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per cat attending a meetup.
CREATE TABLE IF NOT EXISTS rsvps (
  meetup_id   INTEGER NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
  cat_id      INTEGER NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
  owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (meetup_id, cat_id)
);

CREATE INDEX IF NOT EXISTS idx_meetups_starts_at ON meetups(starts_at);
CREATE INDEX IF NOT EXISTS idx_cats_owner ON cats(owner_id);
`;

export const TEMPERAMENTS = ["calm", "playful", "curious", "shy", "bossy"] as const;
export type Temperament = (typeof TEMPERAMENTS)[number];
