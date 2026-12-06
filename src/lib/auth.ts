import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db, SESSION_COOKIE } from "./data";

export { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from "./password";

const SESSION_DAYS = 30;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

// ---------- sessions ----------

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashSessionToken = sha256;

/**
 * Creates a session row and sets the session cookie. A new random token every time,
 * so a token seen before sign-in can't be reused after it (session fixation).
 */
export async function startSession(ownerId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db()
    .prepare("INSERT INTO sessions (token_hash, owner_id, expires_at) VALUES (?, ?, ?)")
    .run(sha256(token), ownerId, expires.toISOString());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires,
    path: "/",
  });
  housekeeping();
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  jar.delete(SESSION_COOKIE);
}

/** Deletes rows that are no longer useful, so tables don't grow forever. Cheap: every query uses an index. */
function housekeeping() {
  const now = new Date();
  const conn = db();
  conn.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  conn.prepare("DELETE FROM rate_limits WHERE window_start < ?").run(Math.floor(now.getTime() / 1000) - 24 * 60 * 60);
  conn.prepare("DELETE FROM geocode_cache WHERE fetched_at < datetime('now', '-30 days')").run();
}

/**
 * Best guess at the client's IP, for rate limiting. Behind a reverse proxy, make sure the
 * proxy sets X-Forwarded-For, otherwise this is only as good as what the client sends.
 */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Legacy column from before accounts existed; still NOT NULL, so give it a throwaway value. */
export const legacyToken = () => `acct-${randomUUID()}`;
