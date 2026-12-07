import "server-only";
import type { FormState } from "./actions";
import { nowLocal } from "./data";
import { parseLatLng } from "./geo";
import { text } from "./server-utils";
import { isLocalStamp } from "./time";

export type MeetupInput = {
  title: string;
  description: string;
  venue: string;
  city: string;
  startsAt: string;
  maxCats: number;
  exact: { lat: number; lng: number };
  isPrivate: number;
  requiresVaccination: number;
};

/** Reads and validates the meetup form (shared by create and edit). */
export function parseMeetupForm(form: FormData): { error: FormState } | { meetup: MeetupInput } {
  const title = text(form, "title", 80);
  const description = text(form, "description", 1000);
  const venue = text(form, "venue", 120);
  const city = text(form, "city", 60);
  const startsAt = text(form, "starts_at", 16);
  const maxCats = Number(text(form, "max_cats", 3) || 6);
  const point = parseLatLng(form.get("lat"), form.get("lng"));
  const isPrivate = form.get("location_private") === "on" ? 1 : 0;
  const requiresVaccination = form.get("requires_vaccination") === "on" ? 1 : 0;
  const values = Object.fromEntries(
    ["title", "description", "venue", "city", "starts_at", "max_cats", "lat", "lng", "repeat", "repeat_count"].map((k) => [k, text(form, k, 1000)]),
  );
  if (isPrivate) values.location_private = "on";
  if (requiresVaccination) values.requires_vaccination = "on";
  const fail = (error: string) => ({ error: { error, values } });

  if (!title || !venue || !city) return fail("Title, venue and city are required.");
  if (!point) return fail("Drop a pin on the map so cats know where to go.");
  if (!isLocalStamp(startsAt)) return fail("Pick a date and time.");
  if (startsAt < nowLocal()) return fail("That time is in the past.");
  if (!Number.isInteger(maxCats) || maxCats < 2 || maxCats > 50) return fail("Room for 2–50 cats, please.");

  const exact = { lat: Math.round(point.lat * 1e5) / 1e5, lng: Math.round(point.lng * 1e5) / 1e5 };
  return { meetup: { title, description, venue, city, startsAt, maxCats, exact, isPrivate, requiresVaccination } };
}
