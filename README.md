# 🛖 Cabin

**Playdates for cats. New friends for their humans.**

Cabin is an open-source web app that helps cat owners find each other nearby and plan small, calm meetups (a cat café, a backyard, a living room) with their cats.

## Features

- **Accounts:** sign up with email and password, or with Google. Passwords are hashed with scrypt, and sessions are stored server-side.
- **Pixel cats:** two small pixel cats wander the site and nap on headings and text. Click one to pet, feed, play or nap; you can also hide them.
- **Cat passports:** each cat gets a field-guide style profile page with a personality profile on the five traits of the [Feline Five](https://doi.org/10.1371/journal.pone.0183455) model (Litchfield et al., 2017), rated by the owner, plus notes for other owners.
- **Meetup heads-ups:** Cabin turns those ratings into plain-language notes, for example "easily startled: small, quiet meetups will suit best", and shows them before you RSVP.
- **Linked profiles:** every cat links to its owner, every owner page lists their cats and the meetups they host, and attendee lists link to each cat's passport.
- **Meetups:** host a meetup with a venue, city, time and a cap on how many cats can attend.
- **Cat-based RSVPs:** choose which of your cats are coming. Capacity is counted in cats, not people.
- **Browse by city:** list upcoming meetups and filter them by city.

## Tech stack

| Layer     | Choice |
| --------- | ------ |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Actions, Cache Components) |
| UI        | React 19, Tailwind CSS 4 |
| Database  | SQLite through Node's built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html), so there's nothing extra to install |
| Language  | TypeScript |

## Getting started

You need **Node.js 22.13 or newer** (`node -v`).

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
    meetups/           list, /new and /[id] detail with RSVP
    cats/[id]/         cat passport
    cats/new/          new cat passport
    owners/[id]/       public owner profile
    join/              create an owner profile
    me/                your cats and meetups
  components/          shared UI and client-side forms
  lib/
    db.ts              SQLite connection and schema
    data.ts            read queries (server only)
    actions.ts         Server Actions (all writes)
scripts/seed.mts       sample data
```

## Design language

Cabin is **warm and playful**: a cream background, coral for actions, deep plum for text, and lavender, mint and honey accents. It uses Bricolage Grotesque for headings, Plus Jakarta Sans for text, rounded cards with soft shadows, and gentle animations that are turned off for people who prefer reduced motion. The design tokens and animations live in `src/app/globals.css`.

Any behavioural claim in the UI should link to its source.

## Roadmap

These are good places to contribute:

- [ ] Password reset and email verification
- [ ] Rate limiting on sign-in
- [ ] Cat photos
- [ ] Edit and delete cats, meetups and profiles
- [ ] Map view and distance-based search
- [ ] Meetup comments and reminders
- [ ] Safety features: reporting, blocking, and vaccination badges
- [ ] Tests (unit tests for actions, end-to-end tests for the RSVP flow)
- [ ] Deployment guide (SQLite on a VPS, or a hosted database adapter)

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
