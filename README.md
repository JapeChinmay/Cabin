# 🛖 Cabin

**Playdates for cats. New friends for their humans.**

Cabin is an open-source web app that helps cat owners find each other nearby and plan small, calm meetups (a cat café, a backyard, a living room) with their cats.

## Features

- **Accounts:** sign up with email and password, or with Google. Passwords are hashed with Argon2id, and sessions are stored server-side.
- **Pixel cats:** two small pixel cats wander the site and nap on headings and text. Click one to pet, feed, play or nap; you can also hide them.
- **Cat passports:** each cat gets a field-guide style profile page with a personality profile on the five traits of the [Feline Five](https://doi.org/10.1371/journal.pone.0183455) model (Litchfield et al., 2017), rated by the owner, plus notes for other owners.
- **Meetup heads-ups:** Cabin turns those ratings into plain-language notes, for example "easily startled: small, quiet meetups will suit best", and shows them before you RSVP.
- **Linked profiles:** every cat links to its owner, every owner page lists their cats and the meetups they host, and attendee lists link to each cat's passport.
- **Meetups:** host a meetup with a venue, city, time and a cap on how many cats can attend.
- **Cat-based RSVPs:** choose which of your cats are coming. Capacity is counted in cats, not people.
- **Browse by city or distance:** list upcoming meetups, filter by city, or show only those within 50 km of you.
- **Maps:** every meetup has a pin on an [OpenStreetMap](https://www.openstreetmap.org) map. Hosts pick the spot by searching an address, using their location, or tapping the map. Meetups at someone's home show only a rough 1 km area until your cat is going.
- **Profiles and activity:** your cabin has Overview, Activity and Settings tabs. Activity lists your posts, replies and likes on lost cat alerts (likes are private), and other members' profiles show their posts and replies to signed-in members, without any map spots.
- **Cat people nearby:** if you choose to be found, see other owners within 15 km and roughly how far away they are. Nobody's home is ever shown.
- **Friends:** send, accept and decline friend requests, and see which meetups your friends are going to. Requests show what you have in common, and people you met at a finished meetup are suggested as friends. There is no chat, on purpose.
- **Cat care guide:** a friendly, shelter-style guide for new cat parents (`/guide`), with sources.
- **Lost cat alerts:** post an alert for a missing cat with where it was last seen. Members within 10 km who opted in get an email; anyone signed in can post sightings (with an optional map pin) and updates, reply to each other, like posts and share a link to any post, and the owner is emailed about every new post. When the cat is home, the owner marks it found with an optional note and thanks the people who helped: a "🎉 is home" post goes to the top of the alert, the phone number is deleted, and helpers get credit on their profile. Owners can close an alert for another reason, and reopen it within 7 days.
- **Running meetups:** hosts can edit or cancel (one date or a whole series), set up weekly, fortnightly or monthly meetups, and post one-way updates that are emailed to everyone going. Full meetups have a first-come waitlist that fills free spots automatically. Attendees get a reminder the day before, can add the meetup to their calendar (.ics or Google Calendar), and get a private "how did your cat do?" check-in afterwards that builds a meetup diary for each cat.
- **Trust and safety:** email verification (needed to host, send friend requests or post alerts), password reset, blocking, reporting of people, cats, meetups and alerts, a moderation queue at `/admin` with an audit log, meetup safety tips, and owner-declared vaccination dates that hosts can require.

## Tech stack

| Layer     | Choice |
| --------- | ------ |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Actions, Cache Components) |
| UI        | React 19, Tailwind CSS 4 |
| Database  | SQLite through Node's built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html), so there's nothing extra to install |
| Language  | TypeScript |

## Getting started

You need **Node.js 24.7 or newer** (`node -v`). Cabin uses Node's built-in Argon2id and SQLite.

```bash
git clone https://github.com/JapeChinmay/Cabin.git
cd Cabin
npm install
npm run seed      # optional: sample data + a demo login (printed in the terminal)
npm run dev
```

Then open http://localhost:3000.

The database file is created at `data/cabin.db` and is git-ignored. To start fresh, run `npm run seed -- --reset`, or delete the `data/` folder. To use a different file, set `CABIN_DB_PATH`.

### Google sign-in (optional)

1. In Google Cloud Console, create an OAuth client of type **Web application**.
2. Add `http://localhost:3000/auth/google/callback` as an authorised redirect URI.
3. Copy `.env.example` to `.env.local`, fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and restart `npm run dev`.

Without these, email and password sign-in still works and the Google button explains that it isn't set up.

### Production settings

Set `CABIN_ENCRYPTION_KEY` (generate one with `openssl rand -base64 32`) and keep it safe: without it, encrypted locations can't be read. Set `SMTP_URL`, `EMAIL_FROM` and `APP_URL` so emails can be sent, and `CABIN_ADMIN_EMAILS` to name your moderators. OpenStreetMap's free map tiles and address search are meant for light use, so a busy site should set `NEXT_PUBLIC_MAP_TILE_URL` and `NOMINATIM_URL` to other providers. See `.env.example`.

### Emails in development

> [!WARNING]
> **Email delivery isn't set up yet.** The emails are written and queued, but the project has no SMTP server yet and they haven't been tested in real inboxes. Until that's done, use the dev mailbox described below. See [CONTRIBUTING.md](CONTRIBUTING.md#️-email-is-still-being-set-up) for the full list of emails and what to watch out for.

Without `SMTP_URL`, Cabin prints emails to the server console and lists them at [localhost:3000/dev/mailbox](http://localhost:3000/dev/mailbox), so you can click verification and reset links. Emails go through an outbox table and a small background worker (`src/lib/worker.ts`) that retries failures. The worker also sends meetup reminders and check-ins.

To try the moderation page locally, add `CABIN_ADMIN_EMAILS=demo@cabin.test` to `.env.local` and restart the dev server.

### Scripts

| Command             | What it does |
| ------------------- | ------------ |
| `npm run dev`       | Start the dev server |
| `npm run build`     | Build for production |
| `npm start`         | Run the production build |
| `npm run seed`      | Add sample data (`-- --reset` clears existing data first) |
| `npm run lint`      | Run ESLint |
| `npm run typecheck` | Generate route types and run the TypeScript compiler |

## Project structure

```
src/
  app/                 routes (App Router)
    page.tsx           home
    meetups/           list with map, /new with location picker, /[id] detail with RSVP
    nearby/            cat people nearby (opt-in)
    friends/           friend requests and suggestions (friends are on /me)
    guide/             cat care guide
    api/geocode/       address search, proxied to OpenStreetMap Nominatim
    cats/[id]/         cat passport
    cats/new/          new cat passport
    owners/[id]/       public owner profile
    join/              create an owner profile
    me/                your cats and meetups
  components/          shared UI and client-side forms
  lib/
    db.ts              SQLite connection and versioned migrations
    crypto.ts          AES-256-GCM field encryption
    password.ts        Argon2id password hashing
    geo.ts             geohash and distance helpers
    rate-limit.ts      rate limiting
    data.ts            read queries (server only)
    actions.ts         Server Actions (all writes)
scripts/seed.mts       sample data
```

## Privacy and security

- **Passwords:** Argon2id (RFC 9106 settings) through Node's built-in OpenSSL. Older scrypt hashes are upgraded when people sign in.
- **Sessions:** random 256-bit tokens; only their SHA-256 hash is stored. In production the cookie uses the `__Host-` prefix and is `Secure`, `HttpOnly` and `SameSite=Lax`.
- **Encryption at rest:** owner locations and the exact spot of home meetups are encrypted with AES-256-GCM. Each value is bound to its row, and keys can be rotated (`CABIN_ENCRYPTION_OLD_KEYS`).
- **Data minimisation:** owner locations are rounded to about 1 km before they are stored. A coarse (~5 km) search cell is kept only while someone chooses to be discoverable, and you only see nearby people if you are discoverable too.
- **Abuse limits:** sign-in, sign-up, password resets, friend requests, meetup creation, announcements, reports, lost cat alerts, sightings and address search are rate limited.
- **Email tokens:** verification and reset links carry random 256-bit tokens; only their SHA-256 hash is stored, they expire (48 hours, 1 hour), and work once. "Forgot password" gives the same answer whether or not an account exists. Resetting a password signs out every other session.
- **Lost cat alerts** store the last-seen spot rounded to about 100 m, visible only to signed-in members. An optional phone number is encrypted, only shown to members with a confirmed email, and deleted when the alert is found or closed.
- **Blocking** works both ways: blocked people don't see each other nearby or in alerts, can't befriend each other and can't join each other's meetups.
- **Moderation** is limited to confirmed emails listed in `CABIN_ADMIN_EMAILS`, and every moderator action is written to `moderation_log`.
- **Headers:** a Content Security Policy, HSTS in production, `frame-ancestors 'none'`, `nosniff`, and a `Permissions-Policy` that allows location only for Cabin itself.

Found a problem? See [SECURITY.md](SECURITY.md).

## How the data layer is built

Cabin follows ideas from *Designing Data-Intensive Applications*:

- **Integrity in the database:** foreign keys, `CHECK` constraints and unique keys (a friendship is stored once per pair, smaller id first), not just in application code.
- **Versioned, forward-only migrations** in `src/lib/db.ts`, tracked in `PRAGMA user_version`, each run in a transaction.
- **Transactions** wherever a read decides a write (RSVP capacity, friend requests), and single atomic statements for counters (rate limits), so there are no lost updates.
- **Indexes for every access path**, including geohash cells so "who is near me?" is a few B-tree range scans instead of a full table scan.
- **WAL mode**, so reads don't block writes.
- **Derived data** (geohashes, the address-search cache) is kept separate from source data and can be rebuilt.
- **Housekeeping** removes expired sessions, old rate-limit windows and stale cache rows.
- **Transactional outbox:** emails are written to a `jobs` table in the same transaction as the change that triggers them, so an email is never sent for a change that rolled back, or lost for one that committed. A worker delivers them with retries and exponential backoff. Reminder and check-in sweeps are idempotent (`reminder_sent_at`, `checkin_sent_at`).

## Design language

Cabin is **warm and playful**: a cream background, coral for actions, deep plum for text, and lavender, mint and honey accents. It uses Bricolage Grotesque for headings, Plus Jakarta Sans for text, rounded cards with soft shadows, and gentle animations that are turned off for people who prefer reduced motion. The design tokens and animations live in `src/app/globals.css`.

Any behavioural claim in the UI should link to its source.

## Roadmap

These are good places to contribute:

- [x] Password reset and email verification
- [ ] Production email: set up SMTP and check every email in real inboxes (#11)
- [ ] Cat photos
- [x] Edit and delete cats and meetups (profiles: account deletion still to do)
- [x] Meetup reminders, host updates, waitlists and check-ins
- [x] Safety features: reporting, blocking, moderation and vaccination badges
- [x] Lost cat alerts
- [ ] Tests (unit tests for actions, end-to-end tests for the RSVP flow)
- [ ] Deployment guide (SQLite on a VPS, or a hosted database adapter)

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
