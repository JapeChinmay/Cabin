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
  migrate(db);
  return db;
}

/** Bump when SCHEMA or migrate() changes, so a running dev server reopens the database. */
export const SCHEMA_VERSION = 3;

/** Additive migrations for databases created by older versions. */
function migrate(db: DatabaseSync) {
  const columns = (table: string) =>
    new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));

  const catCols = columns("cats");
  for (const trait of TRAIT_KEYS) {
    if (!catCols.has(trait)) {
      db.exec(`ALTER TABLE cats ADD COLUMN ${trait} INTEGER CHECK (${trait} BETWEEN 1 AND 5)`);
    }
  }

  // Accounts: email + password and/or a linked Google account.
  const ownerCols = columns("owners");
  for (const col of ["email", "password_hash", "google_sub", "avatar_url"]) {
    if (!ownerCols.has(col)) db.exec(`ALTER TABLE owners ADD COLUMN ${col} TEXT`);
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_email ON owners(email) WHERE email IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_google ON owners(google_sub) WHERE google_sub IS NOT NULL;
  `);
}

/**
 * Owner-rated personality, based on the "Feline Five" model
 * (Litchfield et al., 2017, PLoS ONE 12(8): e0183455). Each is 1–5, or NULL if not rated.
 */
export const TRAIT_KEYS = ["skittishness", "outgoingness", "dominance", "spontaneity", "friendliness"] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];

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

-- Signed-in browsers. Only a SHA-256 hash of the session token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_meetups_starts_at ON meetups(starts_at);
CREATE INDEX IF NOT EXISTS idx_cats_owner ON cats(owner_id);
`;
