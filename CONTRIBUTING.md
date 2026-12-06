# Contributing to Cabin

Thanks for helping cats make friends! 🐾

## Before you start

1. Look through the [open issues](https://github.com/JapeChinmay/Cabin/issues) or the Roadmap in the README.
2. For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Local setup

```bash
npm install
npm run seed
npm run dev
```

## Making a change

1. Fork the repo and create a branch: `git checkout -b feat/cat-photos`.
2. Keep pull requests focused: one feature or fix per PR.
3. Run `npm run lint` and `npm run typecheck` before you push.
4. In the PR, describe what changed and how you tested it. Include screenshots for UI changes.

## Code conventions

- **Reads** go in `src/lib/data.ts`. Each function calls `await connection()` first so the data is fetched per request rather than baked into a prerendered page.
- **Writes** go in `src/lib/actions.ts` as Server Actions. Validate every input there and check the current owner: Server Actions can be called directly over HTTP.
- **Schema changes** go in `SCHEMA` in `src/lib/db.ts`. Only add statements that are safe to run on an existing database (`CREATE ... IF NOT EXISTS`, new tables or columns).
- This project uses Next.js 16 with Cache Components enabled. Its APIs differ from older Next.js versions, so read the bundled docs in `node_modules/next/dist/docs/` when in doubt.

## Be kind

Be welcoming and patient with everyone, as you would with a nervous new cat.
