# Security policy

Cabin handles accounts, passwords and people's locations, so we take security reports seriously. The README's "Privacy and security" section describes how data is protected.

## Reporting a vulnerability

**Please don't open a public issue.** Instead, report it privately:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability** ([direct link](https://github.com/JapeChinmay/Cabin/security/advisories/new)).
3. Describe the problem, how to reproduce it, and what an attacker could do with it.

We'll reply as soon as we can, keep you updated while it's fixed, and credit you in the advisory if you'd like.

## Supported versions

Only the latest version on the `main` branch gets security fixes.

## Known gaps

These are already on the roadmap, so there's no need to report them:

- The Content Security Policy still allows inline scripts (Next.js streams page data with them)
- Rate limiting by IP trusts `X-Forwarded-For`, so run Cabin behind a proxy that sets it
- Vaccination dates are declared by owners and not checked against vet records
- No two-factor authentication yet
