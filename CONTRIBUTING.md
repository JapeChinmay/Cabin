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

## ⚠️ Email is still being set up

Cabin's email code is written, but **real email sending isn't set up yet**: there's no SMTP server configured for the project, and the emails haven't been checked end to end in real inboxes. Progress is tracked in the [email setup issue (#11)](https://github.com/JapeChinmay/Cabin/issues/11). Until it's done:

- **Nothing reaches a real inbox when you run Cabin locally.** Every email is printed in the terminal running `npm run dev` and listed at [localhost:3000/dev/mailbox](http://localhost:3000/dev/mailbox). Open it to click verification and password-reset links.
- **Hosting meetups, sending friend requests and posting lost cat alerts need a confirmed email.** The seeded demo account is already confirmed. For a new account, confirm it from the dev mailbox.
- **Don't add your own SMTP details to the repo**, and never commit `.env.local`. If you want to try real delivery, put `SMTP_URL` and `EMAIL_FROM` in your own `.env.local` (see `.env.example`).
- **Don't add an email provider SDK** (SendGrid, Resend and so on) or change how emails are delivered without discussing it in the email issue first. Delivery is meant to stay behind `deliverEmail` in `src/lib/email.ts`.
- **If your change sends an email**, queue it with `queueEmail` inside the same transaction as the change, check it shows up correctly in the dev mailbox, and mention it in your pull request.

These are the emails Cabin sends today, so you know what each one is for when you see it in the mailbox:

| Email | Sent when | To | Can they turn it off? |
|---|---|---|---|
| Confirm your email | Sign up, or "send the link again" | The new member | No (account email) |
| Reset your password | "Forgot password?" | The member | No (account email) |
| Meetup reminder ("Tomorrow: …") | About 24 hours before a meetup (background worker) | Everyone going | Yes, email notifications |
| "How did your cat do?" check-in | A few hours after a meetup (background worker) | Everyone who went | Yes |
| Meetup updated / cancelled | The host edits or cancels | Everyone going | Yes |
| Update from the host | The host posts an announcement | Everyone going | Yes |
| A spot opened up | Someone leaves a full meetup | The next cat on the waitlist | Yes |
| Lost cat near you | Someone posts a lost cat alert | Members within 10 km with lost cat alerts on | Yes, lost cat alerts |
| Sighting or new post on an alert | Someone posts on a lost cat alert | The cat's owner | No (it's their missing cat) |
| Someone replied to you | A reply to your post on an alert | The post's author | Yes |
| Cat is home | The owner marks the cat found | Everyone who posted on the alert | Yes |
| You helped bring them home | The owner marks the cat found and thanks you | People the owner thanked (instead of the email above) | Yes |
| New report | Someone reports content | Moderators (`CABIN_ADMIN_EMAILS`) | No |

Reminders and check-ins come from the background worker in `src/lib/worker.ts`, which checks every 5 minutes, so they appear in the dev mailbox a few minutes after they're due. Set `CABIN_DISABLE_WORKER=1` to turn the worker off.

## Making a change

1. Fork the repo and create a branch: `git checkout -b feat/cat-photos`.
2. Keep pull requests focused: one feature or fix per PR.
3. Run `npm run lint` and `npm run typecheck` before you push.
4. Open a pull request and fill in the template. Include screenshots for UI changes.

Every pull request runs lint, typecheck and a production build automatically (see `.github/workflows/ci.yml`). A maintainer will review it once those pass.

## Code conventions

- **Reads** go in `src/lib/data.ts`. Each function calls `await connection()` first, so data is fetched per request rather than baked into a prerendered page.
- **Writes** are Server Actions in `src/lib/*-actions.ts` and `src/lib/actions.ts`. Server Actions can be called directly over HTTP, so validate every input and check who is signed in and what they own. Every function exported from a `"use server"` file becomes an endpoint, so put helpers in plain modules (like `meetup-form.ts`).
- **Emails** are queued with `queueEmail` inside the same transaction as the change (see `src/lib/notify.ts`), never sent directly from an action. Email delivery isn't set up yet; see [Email is still being set up](#️-email-is-still-being-set-up).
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
