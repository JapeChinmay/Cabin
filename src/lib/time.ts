/**
 * Meetup and alert times are stored as local wall-clock time, "YYYY-MM-DDTHH:MM", the same
 * format as <input type="datetime-local">. These helpers build and compare that format.
 * No Next.js imports, so the background worker and scripts can use them.
 */
export function localStamp(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Current local time in the same format as <input type="datetime-local">. */
export const nowLocal = () => localStamp(new Date());

/** Local time `hours` from now (negative for the past). */
export const hoursFromNow = (hours: number) => localStamp(new Date(Date.now() + hours * 60 * 60 * 1000));

export const isLocalStamp = (s: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

/** Adds days or months to a local stamp (used for repeating meetups). */
export function shiftStamp(stamp: string, by: { days?: number; months?: number }) {
  const d = new Date(stamp);
  if (by.days) d.setDate(d.getDate() + by.days);
  if (by.months) d.setMonth(d.getMonth() + by.months);
  return localStamp(d);
}

/** Vaccination counts as current for 13 months (a yearly booster plus a month's grace). */
export function isVaccinationCurrent(vaccinatedOn: string | null | undefined, now = new Date()) {
  if (!vaccinatedOn) return false;
  const d = new Date(`${vaccinatedOn}T00:00`);
  if (Number.isNaN(d.getTime()) || d > now) return false;
  const limit = new Date(d);
  limit.setMonth(limit.getMonth() + 13);
  return now <= limit;
}
