import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Opens (and if needed creates or upgrades) the SQLite database.
 * Uses Node's built-in `node:sqlite`, so contributors don't need to install a database.
 * Set CABIN_DB_PATH to use a different file.
 *
 * This file has no Next.js imports so scripts (like the seed) can use it too.
 */
export function openDb(file = process.env.CABIN_DB_PATH ?? path.join(process.cwd(), "data", "cabin.db")) {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;    -- readers don't block the writer, and vice versa
    PRAGMA synchronous = NORMAL;  -- durable with WAL, much faster than FULL
    PRAGMA busy_timeout = 5000;   -- wait for a lock instead of failing at once
    PRAGMA foreign_keys = ON;
  `);
  migrate(db);
  return db;
}

/**
 * Owner-rated personality, based on the "Feline Five" model
 * (Litchfield et al., 2017, PLoS ONE 12(8): e0183455). Each is 1–5, or NULL if not rated.
 */
export const TRAIT_KEYS = ["skittishness", "outgoingness", "dominance", "spontaneity", "friendliness"] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];

type Migration = (db: DatabaseSync) => void;

const columns = (db: DatabaseSync, table: string) =>
  new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));

/**
 * Schema history, oldest first. The database stores how many have run in
 * `PRAGMA user_version`, and each pending one runs once, inside a transaction.
 *
 * Rules for contributors:
 * - Never edit a migration that has been released. Add a new one at the end.
 * - Keep them backwards compatible (add tables, columns and indexes; don't rename
 *   or drop in the same release that stops using something).
 */
const MIGRATIONS: Migration[] = [
  // 1. Owners, cats, meetups, RSVPs, sessions, personality traits and accounts.
  //    Written to be safe on databases created before versioned migrations existed.
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS owners (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT NOT NULL,
        city        TEXT NOT NULL,
        bio         TEXT NOT NULL DEFAULT '',
        token       TEXT NOT NULL UNIQUE, -- legacy, from before accounts existed
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS cats (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id     INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        name         TEXT NOT NULL,
        breed        TEXT NOT NULL DEFAULT '',
        age_years    INTEGER,
        temperament  TEXT NOT NULL DEFAULT 'curious', -- legacy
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
    `);
    const catCols = columns(db, "cats");
    for (const trait of TRAIT_KEYS) {
      if (!catCols.has(trait)) db.exec(`ALTER TABLE cats ADD COLUMN ${trait} INTEGER CHECK (${trait} BETWEEN 1 AND 5)`);
    }
    const ownerCols = columns(db, "owners");
    for (const col of ["email", "password_hash", "google_sub", "avatar_url"]) {
      if (!ownerCols.has(col)) db.exec(`ALTER TABLE owners ADD COLUMN ${col} TEXT`);
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_email ON owners(email) WHERE email IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_owners_google ON owners(google_sub) WHERE google_sub IS NOT NULL;
    `);
  },

  // 2. Maps, nearby people, friends, rate limits, and indexes for every foreign key we query by.
  (db) => {
    db.exec(`
      -- Meetup location. lat/lng is the point everyone may see: the exact spot for public
      -- venues, or a point rounded to ~1 km for private homes. For private homes the exact
      -- spot is stored encrypted and shown only to the host and people going.
      ALTER TABLE meetups ADD COLUMN lat REAL CHECK (lat BETWEEN -90 AND 90);
      ALTER TABLE meetups ADD COLUMN lng REAL CHECK (lng BETWEEN -180 AND 180);
      ALTER TABLE meetups ADD COLUMN geohash TEXT; -- derived from lat/lng, for range scans
      ALTER TABLE meetups ADD COLUMN location_private INTEGER NOT NULL DEFAULT 0 CHECK (location_private IN (0, 1));
      ALTER TABLE meetups ADD COLUMN exact_location_enc TEXT;
      CREATE INDEX idx_meetups_geohash ON meetups(geohash) WHERE geohash IS NOT NULL;
      CREATE INDEX idx_meetups_host ON meetups(host_id);

      -- Owner location: rounded to ~1 km and encrypted. location_cell is a coarse
      -- (~5 km) geohash, set only while the owner chooses to be discoverable.
      ALTER TABLE owners ADD COLUMN location_enc TEXT;
      ALTER TABLE owners ADD COLUMN location_cell TEXT;
      ALTER TABLE owners ADD COLUMN discoverable INTEGER NOT NULL DEFAULT 0 CHECK (discoverable IN (0, 1));
      CREATE INDEX idx_owners_cell ON owners(location_cell) WHERE location_cell IS NOT NULL;

      -- One row per pair of owners, stored with the smaller id first, so a pair can
      -- only ever have one row no matter who asked whom.
      CREATE TABLE friendships (
        owner_low     INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        owner_high    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        requested_by  INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
        created_at    TEXT NOT NULL DEFAULT (datetime('now')),
        accepted_at   TEXT,
        PRIMARY KEY (owner_low, owner_high),
        CHECK (owner_low < owner_high),
        CHECK (requested_by IN (owner_low, owner_high))
      ) WITHOUT ROWID;
      CREATE INDEX idx_friendships_high ON friendships(owner_high);

      -- Fixed-window counters for rate limiting, updated with a single atomic upsert.
      CREATE TABLE rate_limits (
        key           TEXT PRIMARY KEY,
        window_start  INTEGER NOT NULL,
        count         INTEGER NOT NULL
      ) WITHOUT ROWID;

      -- Address search results from OpenStreetMap Nominatim, so we ask them as little as possible.
      CREATE TABLE geocode_cache (
        query       TEXT PRIMARY KEY,
        results     TEXT NOT NULL, -- JSON
        fetched_at  TEXT NOT NULL DEFAULT (datetime('now'))
      ) WITHOUT ROWID;

      CREATE INDEX IF NOT EXISTS idx_rsvps_owner ON rsvps(owner_id);
      CREATE INDEX IF NOT EXISTS idx_rsvps_cat ON rsvps(cat_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_owner ON sessions(owner_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    `);
  },
];

/** Number of migrations; a running dev server reopens the database when this changes. */
export const SCHEMA_VERSION = MIGRATIONS.length;

function migrate(db: DatabaseSync) {
  const current = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (current > MIGRATIONS.length) {
    throw new Error(`Database is at schema ${current}, but this code only knows ${MIGRATIONS.length}. Update the code.`);
  }
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN IMMEDIATE");
    try {
      MIGRATIONS[v](db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}
