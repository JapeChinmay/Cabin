import type { FoundVia } from "../types";

/**
 * Shared by the composer (client) and the server, so both count the same way.
 * Length is counted in Unicode code points, so an emoji is one character, not two.
 */
export const POST_MAX = 280;

export const postLength = (s: string) => [...s].length;

/** How long an owner can reopen an alert after marking it found or closed. */
export const REOPEN_DAYS = 7;

/** The choices for "How did you find them?", in the order they're shown. */
export const FOUND_VIA_LABELS: Record<FoundVia, string> = {
  cabin: "A sighting on Cabin",
  neighbour: "A neighbour",
  came_home: "Came home on their own",
  shelter: "A shelter or vet",
  other: "Something else",
};

/** Short relative time for timelines: "now", "45s", "12m", "3h", "2d", then a date. */
export function timeAgo(utcStamp: string, now = Date.now()) {
  const then = Date.parse(`${utcStamp.replace(" ", "T")}Z`);
  if (Number.isNaN(then)) return "";
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 5) return "now";
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  const d = new Date(then);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" });
}

/** Compact counts like the big networks: 999, 1.2K, 34K, 1.5M. */
export function compactCount(n: number) {
  if (n < 1000) return String(n);
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
