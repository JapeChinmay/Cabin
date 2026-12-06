# 🛖 Cabin

**Playdates for cats. New friends for their humans.**

Cabin is an open-source web app that helps cat owners find each other nearby and plan small, calm meetups (a cat café, a backyard, a living room) with their cats.

## Features

- **Owner profiles:** join with a name and city. No password yet; see [Roadmap](#roadmap).
- **Cat profiles:** name, breed, age, temperament (calm, playful, curious, shy or bossy) and notes for other owners.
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
npm run seed      # optional: sample owners, cats and meetups
npm run dev
```

Then open http://localhost:3000.

The database file is created at `data/cabin.db` and is git-ignored. To start fresh, run `npm run seed -- --reset`, or delete the `data/` folder. To use a different file, set `CABIN_DB_PATH`.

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
    cats/new/          add a cat
    join/              create an owner profile
    me/                your cats and meetups
  components/          shared UI and client-side forms
  lib/
    db.ts              SQLite connection and schema
    data.ts            read queries (server only)
    actions.ts         Server Actions (all writes)
scripts/seed.mts       sample data
```

## Roadmap

These are good places to contribute:

- [ ] Real authentication (email magic link or OAuth). Today a profile is tied to a browser cookie.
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
