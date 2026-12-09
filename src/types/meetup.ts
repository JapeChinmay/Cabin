import type { Cat } from "./cat";

export type Meetup = {
  id: number;
  host_id: number;
  host_name: string;
  title: string;
  description: string;
  venue: string;
  city: string;
  starts_at: string;
  max_cats: number;
  cat_count: number;
  /** The point anyone may see: exact for public venues, blurred to ~1 km for private homes. */
  lat: number | null;
  lng: number | null;
  location_private: number;
  cancelled_at: string | null;
  series_id: string | null;
  requires_vaccination: number;
};

/** A cat going to a meetup. */
export type Attendee = Cat & { owner_name: string };

export type WaitlistEntry = { cat_id: number; cat_name: string; owner_id: number; owner_name: string; created_at: string };

/** How a cat did at a meetup. */
export type Mood = "stressed" | "okay" | "loved";
export type Checkin = { meetup_id: number; cat_id: number; mood: Mood; note: string; created_at: string };

/** A validated meetup form (create and edit). */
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
