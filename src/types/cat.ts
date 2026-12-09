import type { TRAIT_KEYS } from "../lib/db";

/** One of the five "Feline Five" personality traits. */
export type TraitKey = (typeof TRAIT_KEYS)[number];

export type TraitInfo = { key: TraitKey; name: string; low: string; high: string; describes: string };

export type Cat = {
  id: number;
  owner_id: number;
  name: string;
  breed: string;
  age_years: number | null;
  notes: string;
  skittishness: number | null;
  outgoingness: number | null;
  dominance: number | null;
  spontaneity: number | null;
  friendliness: number | null;
  /** Owner-declared, "YYYY-MM-DD". */
  vaccinated_on: string | null;
};

export type CatWithOwner = Cat & { owner_name: string; owner_city: string };
