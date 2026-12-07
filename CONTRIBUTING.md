# Contributing to Cabin

Thanks for helping cats make friends! 🐾 Contributions of all sizes are welcome: code, design, docs, bug reports and ideas.

## Before you start

1. Browse the [open issues](https://github.com/JapeChinmay/Cabin/issues). New here? Start with one labelled [`good first issue`](https://github.com/JapeChinmay/Cabin/labels/good%20first%20issue).
2. Comment on the issue to say you're working on it, so two people don't build the same thing.
3. For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Local setup

You need Node.js 24.7 or newer.

```bash
git clone https://github.com/<your-username>/Cabin.git
cd Cabin
npm install
npm run seed   # sample data; prints a demo login
npm run dev    # http://localhost:3000
```

Google sign-in is optional. See the README if you want to set it up.

## Making a change

1. Fork the repo and create a branch: `git checkout -b feat/cat-photos`.
2. Keep pull requests focused: one feature or fix per PR.
3. Run `npm run lint` and `npm run typecheck` before you push.
4. Open a pull request and fill in the template. Include screenshots for UI changes.

Every pull request runs lint, typecheck and a production build automatically (see `.github/workflows/ci.yml`). A maintainer will review it once those pass.

## Code conventions

- **Reads** go in `src/lib/data.ts`. Each function calls `await connection()` first, so data is fetched per request rather than baked into a prerendered page.
- **Writes** are Server Actions in `src/lib/*-actions.ts` and `src/lib/actions.ts`. Server Actions can be called directly over HTTP, so validate every input and check who is signed in and what they own. Every function exported from a `"use server"` file becomes an endpoint, so put helpers in plain modules (like `meetup-form.ts`).
- **Emails** are queued with `queueEmail` inside the same transaction as the change (see `src/lib/notify.ts`), never sent directly from an action.
- **Schema changes** go in `src/lib/db.ts` as a new entry at the end of `MIGRATIONS`. Never edit a migration that has been released. Add constraints and indexes for new tables.
- **Sensitive data** (anything that could locate or identify someone) is minimised first, then encrypted with `encryptField` from `src/lib/crypto.ts`. Never select encrypted columns in shared queries.
- **Map popups and other DOM built outside React** must use `textContent`, never HTML strings.
- **Design:** use the tokens and component classes in `src/app/globals.css` (`.btn`, `.card`, `.chip` and so on). Animations must respect reduced motion.
- **Cat science:** any claim about cat behaviour shown in the UI should link to its source.
- This project uses Next.js 16 with Cache Components enabled. Its APIs differ from older Next.js versions, so read the bundled docs in `node_modules/next/dist/docs/` when in doubt.

## Reporting bugs and security issues

- Bugs and ideas: [open an issue](https://github.com/JapeChinmay/Cabin/issues/new/choose).
- Security vulnerabilities: report them privately, as described in [SECURITY.md](SECURITY.md).

## Code of Conduct

By taking part, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Be welcoming and patient with everyone, as you would with a nervous new cat.
