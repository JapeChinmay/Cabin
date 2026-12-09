/**
 * Plain date helpers for the cat calendar. Days are "YYYY-MM-DD" and times "HH:MM", local wall-clock,
 * the same formats the native date and datetime-local inputs used, so the forms and server actions
 * don't change. Strings in these formats sort correctly, so comparisons are plain string compares.
 * No React or Next.js imports, so the tests can load this file directly.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for a year, a 0-based month and a day; out-of-range values roll over like Date does. */
export function dayKey(year: number, month: number, day: number) {
  const d = new Date(year, month, day);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayKey = (now = new Date()) => dayKey(now.getFullYear(), now.getMonth(), now.getDate());

/** Year, 0-based month and day of a "YYYY-MM-DD" (or the day part of a "YYYY-MM-DDTHH:MM"). */
export function parseDay(key: string) {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return { year: y, month: m - 1, day: d };
}

export const isDayKey = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00`).getTime());

/** Moves a day by `days` (may be negative). */
export function addDays(key: string, days: number) {
  const { year, month, day } = parseDay(key);
  return dayKey(year, month, day + days);
}

/** The same day of the month `months` away, kept inside the target month (Jan 31 + 1 month = Feb 28). */
export function addMonths(key: string, months: number) {
  const { year, month, day } = parseDay(key);
  const last = new Date(year, month + months + 1, 0).getDate();
  return dayKey(year, month + months, Math.min(day, last));
}

export type Cell = { key: string; day: number; inMonth: boolean; weekday: number };

/** Six full weeks (42 cells), Sunday first, covering the given month. */
export function monthCells(year: number, month: number): Cell[] {
  const lead = new Date(year, month, 1).getDay();
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(year, month, 1 - lead + i);
    return { key: dayKey(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: d.getMonth() === month, weekday: d.getDay() };
  });
}

/** Whether a day is outside the allowed range. `min` and `max` may be days or full stamps; only the day part counts. */
export function outOfRange(key: string, min?: string, max?: string) {
  return (!!min && key < min.slice(0, 10)) || (!!max && key > max.slice(0, 10));
}

/** Keeps a day inside the allowed range. */
export function clampDay(key: string, min?: string, max?: string) {
  if (min && key < min.slice(0, 10)) return min.slice(0, 10);
  if (max && key > max.slice(0, 10)) return max.slice(0, 10);
  return key;
}

/** Joins a day and a time into a stamp, then keeps it inside `min`/`max` stamps. */
export function clampStamp(day: string, time: string, min?: string, max?: string) {
  const stamp = `${day}T${time}`;
  if (min && min.length > 10 && stamp < min) return min.slice(0, 16);
  if (max && max.length > 10 && stamp > max) return max.slice(0, 16);
  return stamp;
}

/** "Saturday, December 12, 2026" (for screen readers) and "Sat, Dec 12" (for the button). */
export function dayLabel(key: string, style: "long" | "short" = "short") {
  const { year, month, day } = parseDay(key);
  const d = new Date(year, month, day);
  return style === "long"
    ? d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
    : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(year === new Date().getFullYear() ? {} : { year: "numeric" }) });
}

/** "3:30 PM" from "15:30". */
export function timeLabel(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}

export const monthTitle = (year: number, month: number) => new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

/** Cat days around the world, shown with a paw on the calendar. Month is 1-based here, as people write it. */
const CAT_DAYS: Record<string, string> = {
  "02-17": "World Cat Day in much of Europe",
  "02-22": "Cat Day in Japan (2/22: nyan, nyan, nyan)",
  "08-08": "International Cat Day",
  "10-29": "National Cat Day in the US",
};

export const catDay = (key: string) => CAT_DAYS[key.slice(5, 10)] ?? null;
