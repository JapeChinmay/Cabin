import "server-only";
import { db } from "./data";

/**
 * Fixed-window rate limiter backed by SQLite.
 *
 * The check and the increment are one atomic upsert, so two requests at the same
 * moment can't both read "4" and both be let through (a lost update).
 *
 * Returns true if the action is allowed.
 */
export function rateLimit(key: string, limit: number, windowSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  const row = db()
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
         window_start = excluded.window_start
       RETURNING count`,
    )
    .get(key, windowStart) as { count: number };
  return row.count <= limit;
}

/** Undo the attempts for a key, e.g. after a successful sign-in. */
export function clearRateLimit(key: string) {
  db().prepare("DELETE FROM rate_limits WHERE key = ?").run(key);
}
