import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./data";
import { composeEmail, queueEmail } from "./email";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const LIFETIME_HOURS = { verify: 48, reset: 1 } as const;
type Purpose = keyof typeof LIFETIME_HOURS;

/**
 * Creates a single-use link token. Only its SHA-256 hash is stored, so a database leak
 * doesn't leak working links. Older unused tokens for the same purpose stop working.
 */
export function createEmailToken(ownerId: number, purpose: Purpose) {
  const token = randomBytes(32).toString("base64url");
  const conn = db();
  conn.prepare("UPDATE email_tokens SET used_at = datetime('now') WHERE owner_id = ? AND purpose = ? AND used_at IS NULL").run(ownerId, purpose);
  conn
    .prepare("INSERT INTO email_tokens (token_hash, owner_id, purpose, expires_at) VALUES (?, ?, ?, ?)")
    .run(sha256(token), ownerId, purpose, new Date(Date.now() + LIFETIME_HOURS[purpose] * 3600_000).toISOString());
  return token;
}

/** Checks a token without using it up (to show the reset form). */
export function peekEmailToken(token: string, purpose: Purpose) {
  const row = db()
    .prepare("SELECT owner_id FROM email_tokens WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?")
    .get(sha256(token), purpose, new Date().toISOString()) as { owner_id: number } | undefined;
  return row?.owner_id ?? null;
}

/** Uses up a token. Returns the owner id, or null if it's unknown, used or expired. Atomic: works once. */
export function consumeEmailToken(token: string, purpose: Purpose) {
  const row = db()
    .prepare(
      `UPDATE email_tokens SET used_at = datetime('now')
       WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?
       RETURNING owner_id`,
    )
    .get(sha256(token), purpose, new Date().toISOString()) as { owner_id: number } | undefined;
  return row?.owner_id ?? null;
}

export function sendVerificationEmail(owner: { id: number; name: string; email: string }) {
  const token = createEmailToken(owner.id, "verify");
  queueEmail(
    db(),
    composeEmail({
      to: owner.email,
      subject: "Confirm your email for Cabin",
      greeting: `Hi ${owner.name},`,
      lines: ["Welcome to Cabin! 🐾 Please confirm this is your email address. The link works for 48 hours."],
      action: { label: "Confirm my email", path: `/verify-email?token=${token}` },
      footer: "security",
    }),
  );
}

export function sendPasswordResetEmail(owner: { id: number; name: string; email: string }) {
  const token = createEmailToken(owner.id, "reset");
  queueEmail(
    db(),
    composeEmail({
      to: owner.email,
      subject: "Reset your Cabin password",
      greeting: `Hi ${owner.name},`,
      lines: ["Someone (hopefully you) asked to reset your Cabin password. The link works for 1 hour and only once."],
      action: { label: "Choose a new password", path: `/reset-password?token=${token}` },
      footer: "security",
    }),
  );
}
