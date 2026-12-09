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

  // 3. Trust & safety, running meetups, lost cat alerts, and an outbox for email.
  (db) => {
    db.exec(`
      -- Accounts: verified email, moderation, and notification choices.
      ALTER TABLE owners ADD COLUMN email_verified_at TEXT;
      ALTER TABLE owners ADD COLUMN suspended_at TEXT;
      ALTER TABLE owners ADD COLUMN email_notifications INTEGER NOT NULL DEFAULT 1 CHECK (email_notifications IN (0, 1));
      -- Lost cat alerts: a coarse (~5 km) cell, stored only while the owner wants alerts.
      ALTER TABLE owners ADD COLUMN lost_alerts INTEGER NOT NULL DEFAULT 0 CHECK (lost_alerts IN (0, 1));
      ALTER TABLE owners ADD COLUMN alert_cell TEXT;
      CREATE INDEX idx_owners_alert_cell ON owners(alert_cell) WHERE alert_cell IS NOT NULL;
      -- Google only shares verified emails, so those accounts are verified already.
      UPDATE owners SET email_verified_at = created_at WHERE google_sub IS NOT NULL AND email IS NOT NULL;

      -- One-time links for verifying email and resetting passwords. Only a hash is stored.
      CREATE TABLE email_tokens (
        token_hash  TEXT PRIMARY KEY,
        owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        purpose     TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
        expires_at  TEXT NOT NULL,
        used_at     TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      ) WITHOUT ROWID;
      CREATE INDEX idx_email_tokens_owner ON email_tokens(owner_id, purpose);

      -- Owner-declared vaccination date (YYYY-MM-DD).
      ALTER TABLE cats ADD COLUMN vaccinated_on TEXT CHECK (vaccinated_on IS NULL OR vaccinated_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');

      -- Running meetups.
      ALTER TABLE meetups ADD COLUMN cancelled_at TEXT;
      ALTER TABLE meetups ADD COLUMN series_id TEXT;              -- shared by every date of a repeating meetup
      ALTER TABLE meetups ADD COLUMN requires_vaccination INTEGER NOT NULL DEFAULT 0 CHECK (requires_vaccination IN (0, 1));
      ALTER TABLE meetups ADD COLUMN updated_at TEXT;
      ALTER TABLE meetups ADD COLUMN reminder_sent_at TEXT;       -- set once the day-before reminder is queued
      ALTER TABLE meetups ADD COLUMN checkin_sent_at TEXT;        -- set once the "how did it go?" email is queued
      CREATE INDEX idx_meetups_series ON meetups(series_id) WHERE series_id IS NOT NULL;

      -- Cats waiting for a spot, first come first served.
      CREATE TABLE waitlist (
        meetup_id   INTEGER NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
        cat_id      INTEGER NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
        owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
        PRIMARY KEY (meetup_id, cat_id)
      ) WITHOUT ROWID;
      CREATE INDEX idx_waitlist_order ON waitlist(meetup_id, created_at);
      CREATE INDEX idx_waitlist_owner ON waitlist(owner_id);

      -- One-way updates from the host (no replies: Cabin has no chat).
      CREATE TABLE meetup_announcements (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        meetup_id   INTEGER NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
        body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_announcements_meetup ON meetup_announcements(meetup_id, created_at);

      -- Private "how did your cat do?" check-ins after a meetup.
      CREATE TABLE meetup_checkins (
        meetup_id   INTEGER NOT NULL REFERENCES meetups(id) ON DELETE CASCADE,
        cat_id      INTEGER NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
        owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        mood        TEXT NOT NULL CHECK (mood IN ('stressed', 'okay', 'loved')),
        note        TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 300),
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (meetup_id, cat_id)
      ) WITHOUT ROWID;
      CREATE INDEX idx_checkins_cat ON meetup_checkins(cat_id);

      -- Trust & safety.
      CREATE TABLE blocks (
        blocker_id  INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        blocked_id  INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (blocker_id, blocked_id),
        CHECK (blocker_id != blocked_id)
      ) WITHOUT ROWID;
      CREATE INDEX idx_blocks_blocked ON blocks(blocked_id);

      CREATE TABLE reports (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        reporter_id  INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        target_type  TEXT NOT NULL CHECK (target_type IN ('owner', 'cat', 'meetup', 'lost_cat')),
        target_id    INTEGER NOT NULL,
        reason       TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'unsafe', 'animal_welfare', 'fake', 'other')),
        details      TEXT NOT NULL DEFAULT '' CHECK (length(details) <= 1000),
        status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
        resolved_by  INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        resolved_at  TEXT,
        resolution   TEXT NOT NULL DEFAULT '',
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_reports_status ON reports(status, created_at);
      -- One open report per person per thing, so repeat clicks don't pile up.
      CREATE UNIQUE INDEX idx_reports_open_once ON reports(reporter_id, target_type, target_id) WHERE status = 'open';

      -- Moderator actions, kept for accountability.
      CREATE TABLE moderation_log (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id    INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        action      TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id   INTEGER NOT NULL,
        note        TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- Lost cat alerts. lat/lng is the last-seen spot rounded to ~100 m; only signed-in
      -- members can see it. contact_enc is an optional phone number, encrypted.
      CREATE TABLE lost_cats (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        cat_id        INTEGER NOT NULL REFERENCES cats(id) ON DELETE CASCADE,
        owner_id      INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        description   TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
        last_seen_at  TEXT NOT NULL, -- local time, "YYYY-MM-DDTHH:MM"
        lat           REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
        lng           REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
        geohash       TEXT NOT NULL,
        contact_enc   TEXT,
        status        TEXT NOT NULL DEFAULT 'missing' CHECK (status IN ('missing', 'found', 'closed')),
        resolved_at   TEXT,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_lost_cats_active ON lost_cats(geohash) WHERE status = 'missing';
      CREATE INDEX idx_lost_cats_owner ON lost_cats(owner_id);
      -- A cat can only have one open alert at a time.
      CREATE UNIQUE INDEX idx_lost_cats_open_once ON lost_cats(cat_id) WHERE status = 'missing';

      CREATE TABLE lost_cat_sightings (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        lost_cat_id  INTEGER NOT NULL REFERENCES lost_cats(id) ON DELETE CASCADE,
        reporter_id  INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        note         TEXT NOT NULL CHECK (length(note) BETWEEN 1 AND 500),
        lat          REAL CHECK (lat BETWEEN -90 AND 90),
        lng          REAL CHECK (lng BETWEEN -180 AND 180),
        seen_at      TEXT NOT NULL,
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_sightings_lost ON lost_cat_sightings(lost_cat_id, created_at);

      -- Outbox: work to do outside the request (emails). Written in the same transaction
      -- as the change that caused it, then delivered by the background worker with retries.
      CREATE TABLE jobs (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        kind        TEXT NOT NULL CHECK (kind IN ('email')),
        payload     TEXT NOT NULL, -- JSON
        run_at      TEXT NOT NULL DEFAULT (datetime('now')),
        attempts    INTEGER NOT NULL DEFAULT 0,
        last_error  TEXT,
        done_at     TEXT,
        failed_at   TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_jobs_due ON jobs(run_at) WHERE done_at IS NULL AND failed_at IS NULL;
    `);
  },

  // 4. Lost cat posts: sightings become posts people can link to, reply to and like.
  //    Modelled on a Twitter-style conversation: every post has a permalink, replies point
  //    at their parent and share the root's conversation_id, and counts are kept on the row
  //    (updated in the same transaction) so timelines never need COUNT(*) over big tables.
  (db) => {
    db.exec(`
      CREATE TABLE lost_posts (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        lost_cat_id      INTEGER NOT NULL REFERENCES lost_cats(id) ON DELETE CASCADE,
        author_id        INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        parent_id        INTEGER REFERENCES lost_posts(id) ON DELETE SET NULL, -- the post this replies to
        conversation_id  INTEGER,                                               -- the top-level post (itself for top-level posts)
        kind             TEXT NOT NULL CHECK (kind IN ('sighting', 'post', 'reply')),
        body             TEXT NOT NULL CHECK (length(body) <= 500),             -- empty once deleted
        lat              REAL CHECK (lat BETWEEN -90 AND 90),                   -- sightings only, rounded to ~100 m
        lng              REAL CHECK (lng BETWEEN -180 AND 180),
        seen_at          TEXT,                                                  -- sightings only, local "YYYY-MM-DDTHH:MM"
        reply_count      INTEGER NOT NULL DEFAULT 0 CHECK (reply_count >= 0),
        like_count       INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),
        deleted_at       TEXT,                                                  -- by the author: kept as a tombstone so threads stay whole
        removed_at       TEXT,                                                  -- by a moderator
        created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
      );
      -- The alert's timeline: newest top-level posts first, paged by id.
      CREATE INDEX idx_lost_posts_timeline ON lost_posts(lost_cat_id, id DESC) WHERE parent_id IS NULL;
      -- Direct replies to a post, oldest first.
      CREATE INDEX idx_lost_posts_replies ON lost_posts(parent_id, id) WHERE parent_id IS NOT NULL;
      CREATE INDEX idx_lost_posts_conversation ON lost_posts(conversation_id, id);
      CREATE INDEX idx_lost_posts_author ON lost_posts(author_id, id DESC);
      -- Map pins: sightings that have a spot.
      CREATE INDEX idx_lost_posts_spots ON lost_posts(lost_cat_id, id DESC) WHERE kind = 'sighting' AND lat IS NOT NULL;

      CREATE TABLE lost_post_likes (
        post_id     INTEGER NOT NULL REFERENCES lost_posts(id) ON DELETE CASCADE,
        owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (post_id, owner_id)
      ) WITHOUT ROWID;
      CREATE INDEX idx_lost_post_likes_owner ON lost_post_likes(owner_id, created_at);

      -- Kept on the alert so the list of lost cats never counts rows.
      ALTER TABLE lost_cats ADD COLUMN sighting_count INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE lost_cats ADD COLUMN post_count INTEGER NOT NULL DEFAULT 0;

      -- Existing sightings become sighting posts. The old table stays for one release.
      INSERT INTO lost_posts (lost_cat_id, author_id, kind, body, lat, lng, seen_at, created_at)
        SELECT lost_cat_id, reporter_id, 'sighting', note, lat, lng, seen_at, created_at FROM lost_cat_sightings ORDER BY id;
      UPDATE lost_posts SET conversation_id = id;
      UPDATE lost_cats SET
        sighting_count = (SELECT COUNT(*) FROM lost_posts p WHERE p.lost_cat_id = lost_cats.id AND p.kind = 'sighting'),
        post_count = (SELECT COUNT(*) FROM lost_posts p WHERE p.lost_cat_id = lost_cats.id AND p.parent_id IS NULL);

      -- Posts can be reported. SQLite can't change a CHECK, so the table is rebuilt.
      CREATE TABLE reports_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        reporter_id  INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        target_type  TEXT NOT NULL CHECK (target_type IN ('owner', 'cat', 'meetup', 'lost_cat', 'lost_post')),
        target_id    INTEGER NOT NULL,
        reason       TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'unsafe', 'animal_welfare', 'fake', 'other')),
        details      TEXT NOT NULL DEFAULT '' CHECK (length(details) <= 1000),
        status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
        resolved_by  INTEGER REFERENCES owners(id) ON DELETE SET NULL,
        resolved_at  TEXT,
        resolution   TEXT NOT NULL DEFAULT '',
        created_at   TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO reports_new SELECT id, reporter_id, target_type, target_id, reason, details, status, resolved_by, resolved_at, resolution, created_at FROM reports;
      DROP TABLE reports;
      ALTER TABLE reports_new RENAME TO reports;
      CREATE INDEX idx_reports_status ON reports(status, created_at);
      CREATE UNIQUE INDEX idx_reports_open_once ON reports(reporter_id, target_type, target_id) WHERE status = 'open';
    `);
  },

  // 5. Found, closed and reopened alerts, and who helped.
  //    A status change is also a post on the timeline (event = 'found' | 'closed' | 'reopened'),
  //    so it can be linked to, liked and replied to like any other post. Columns are only
  //    added, so existing posts and likes are untouched.
  (db) => {
    db.exec(`
      ALTER TABLE lost_posts ADD COLUMN event TEXT CHECK (event IN ('found', 'closed', 'reopened'));

      ALTER TABLE lost_cats ADD COLUMN found_via TEXT CHECK (found_via IN ('cabin', 'came_home', 'neighbour', 'shelter', 'other'));
      ALTER TABLE lost_cats ADD COLUMN resolved_post_id INTEGER REFERENCES lost_posts(id) ON DELETE SET NULL;
      ALTER TABLE lost_cats ADD COLUMN resolution_note TEXT NOT NULL DEFAULT '' CHECK (length(resolution_note) <= 500); -- private, owner only
      ALTER TABLE lost_cats ADD COLUMN reopened_at TEXT;

      -- Everyone who helped with a found alert: posted a sighting, or was thanked by the owner.
      -- Written when the alert is marked found and removed if it's reopened, so owners.helped_count
      -- always matches these rows.
      CREATE TABLE lost_cat_helpers (
        lost_cat_id  INTEGER NOT NULL REFERENCES lost_cats(id) ON DELETE CASCADE,
        owner_id     INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        thanked      INTEGER NOT NULL DEFAULT 0 CHECK (thanked IN (0, 1)),
        created_at   TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (lost_cat_id, owner_id)
      ) WITHOUT ROWID;
      CREATE INDEX idx_lost_cat_helpers_owner ON lost_cat_helpers(owner_id);
      ALTER TABLE owners ADD COLUMN helped_count INTEGER NOT NULL DEFAULT 0 CHECK (helped_count >= 0);

      -- An owner's own alerts, newest first (profile and the lost cats page).
      DROP INDEX idx_lost_cats_owner;
      CREATE INDEX idx_lost_cats_owner ON lost_cats(owner_id, created_at DESC);
      -- A member's posts and replies on their profile, newest first, one index per tab.
      CREATE INDEX idx_lost_posts_author_top ON lost_posts(author_id, id DESC) WHERE parent_id IS NULL;
      CREATE INDEX idx_lost_posts_author_replies ON lost_posts(author_id, id DESC) WHERE parent_id IS NOT NULL;
    `);
  },

  // 6. Search: one full-text index over meetups, cats, people and lost cat alerts.
  //    - rowid = id * 4 + kind (0 meetup, 1 cat, 2 owner, 3 lost alert), so triggers can
  //      replace an entry by rowid without scanning.
  //    - Only public text is indexed: never emails, contact numbers, notes on reports, or
  //      private closing reasons. Who may see what is decided at query time (search.ts).
  //    - Word-prefix matching ("mang" finds Mango), accents ignored ("cafe" finds café);
  //      the prefix index keeps 2- and 3-letter prefixes fast.
  //    - Triggers keep it in step with every insert, edit and delete.
  (db) => {
    db.exec(`
      CREATE VIRTUAL TABLE search_index USING fts5(
        kind UNINDEXED, ref_id UNINDEXED, title, body,
        tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
      );

      CREATE TRIGGER search_meetups_ai AFTER INSERT ON meetups BEGIN
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4, 'meetup', new.id, new.title, new.venue || ' ' || new.city || ' ' || new.description);
      END;
      CREATE TRIGGER search_meetups_au AFTER UPDATE OF title, venue, city, description ON meetups BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4;
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4, 'meetup', new.id, new.title, new.venue || ' ' || new.city || ' ' || new.description);
      END;
      CREATE TRIGGER search_meetups_ad AFTER DELETE ON meetups BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4;
      END;

      CREATE TRIGGER search_cats_ai AFTER INSERT ON cats BEGIN
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4 + 1, 'cat', new.id, new.name, new.breed);
      END;
      -- A renamed cat also renames its lost alerts in the index.
      CREATE TRIGGER search_cats_au AFTER UPDATE OF name, breed ON cats BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 1;
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4 + 1, 'cat', new.id, new.name, new.breed);
        DELETE FROM search_index WHERE rowid IN (SELECT id * 4 + 3 FROM lost_cats WHERE cat_id = new.id);
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
          SELECT id * 4 + 3, 'lost', id, new.name, new.breed || ' ' || description FROM lost_cats WHERE cat_id = new.id;
      END;
      CREATE TRIGGER search_cats_ad AFTER DELETE ON cats BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 1;
      END;

      CREATE TRIGGER search_owners_ai AFTER INSERT ON owners BEGIN
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4 + 2, 'owner', new.id, new.name, new.city);
      END;
      CREATE TRIGGER search_owners_au AFTER UPDATE OF name, city ON owners BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 2;
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
        VALUES (new.id * 4 + 2, 'owner', new.id, new.name, new.city);
      END;
      CREATE TRIGGER search_owners_ad AFTER DELETE ON owners BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 2;
      END;

      CREATE TRIGGER search_lost_ai AFTER INSERT ON lost_cats BEGIN
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
          SELECT new.id * 4 + 3, 'lost', new.id, c.name, c.breed || ' ' || new.description FROM cats c WHERE c.id = new.cat_id;
      END;
      CREATE TRIGGER search_lost_au AFTER UPDATE OF description ON lost_cats BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 3;
        INSERT INTO search_index (rowid, kind, ref_id, title, body)
          SELECT new.id * 4 + 3, 'lost', new.id, c.name, c.breed || ' ' || new.description FROM cats c WHERE c.id = new.cat_id;
      END;
      CREATE TRIGGER search_lost_ad AFTER DELETE ON lost_cats BEGIN
        DELETE FROM search_index WHERE rowid = old.id * 4 + 3;
      END;

      -- Everything that already exists.
      INSERT INTO search_index (rowid, kind, ref_id, title, body)
        SELECT id * 4, 'meetup', id, title, venue || ' ' || city || ' ' || description FROM meetups;
      INSERT INTO search_index (rowid, kind, ref_id, title, body)
        SELECT id * 4 + 1, 'cat', id, name, breed FROM cats;
      INSERT INTO search_index (rowid, kind, ref_id, title, body)
        SELECT id * 4 + 2, 'owner', id, name, city FROM owners;
      INSERT INTO search_index (rowid, kind, ref_id, title, body)
        SELECT l.id * 4 + 3, 'lost', l.id, c.name, c.breed || ' ' || l.description FROM lost_cats l JOIN cats c ON c.id = l.cat_id;
    `);
  },

  // 7. Friend suggestions after meetups: people can wave one away with "Not now" and it stays away.
  //    Suggestions themselves are computed on the fly (friend-insights.ts), so only dismissals are stored.
  (db) => {
    db.exec(`
      CREATE TABLE friend_suggestion_dismissals (
        owner_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        other_id    INTEGER NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (owner_id, other_id),
        CHECK (owner_id != other_id)
      ) WITHOUT ROWID;

      -- Who went to a meetup, looked up by meetup (suggestions) as well as by owner (idx_rsvps_owner).
      CREATE INDEX IF NOT EXISTS idx_rsvps_meetup_owner ON rsvps(meetup_id, owner_id);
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
