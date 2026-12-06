import type { TraitKey } from "./db";

/** "2026-12-12T15:30" -> "Sat, Dec 12 · 3:30 PM" */
export function formatWhen(startsAt: string) {
  const d = new Date(startsAt);
  const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time}`;
}


export type TraitInfo = { key: TraitKey; name: string; low: string; high: string; describes: string };

/**
 * The five Feline Five dimensions, using the plain-language names from the study's authors.
 * Litchfield, C. A., et al. (2017). The 'Feline Five': An exploration of personality in pet cats.
 * PLoS ONE 12(8): e0183455. https://doi.org/10.1371/journal.pone.0183455
 */
export const TRAITS: TraitInfo[] = [
  {
    key: "skittishness",
    name: "Skittishness",
    low: "Settled",
    high: "Skittish",
    describes: "How anxious, fearful or easily startled the cat is.",
  },
  {
    key: "outgoingness",
    name: "Outgoingness",
    low: "Reserved",
    high: "Outgoing",
    describes: "How curious, active and keen to explore the cat is.",
  },
  {
    key: "dominance",
    name: "Dominance",
    low: "Easygoing",
    high: "Dominant",
    describes: "How much the cat bullies or pushes other cats around.",
  },
  {
    key: "spontaneity",
    name: "Spontaneity",
    low: "Predictable",
    high: "Spontaneous",
    describes: "How impulsive, erratic or reckless the cat's behaviour is.",
  },
  {
    key: "friendliness",
    name: "Friendliness",
    low: "Aloof",
    high: "Friendly",
    describes: "How affectionate and gentle the cat is with people.",
  },
];

export const FELINE_FIVE_CITATION = {
  text: "Litchfield et al. (2017), “The ‘Feline Five’: An exploration of personality in pet cats”, PLoS ONE.",
  href: "https://doi.org/10.1371/journal.pone.0183455",
};

type Rated = Partial<Record<TraitKey, number | null>>;

/**
 * Plain-language notes on how a cat might handle a meetup, derived from owner ratings.
 * These are prompts for the owner, not a behavioural assessment.
 */
export function meetupNotes(cat: Rated): { tone: "calm" | "caution"; text: string }[] {
  const notes: { tone: "calm" | "caution"; text: string }[] = [];
  const v = (k: TraitKey) => cat[k] ?? null;
  if ((v("skittishness") ?? 0) >= 4)
    notes.push({ tone: "caution", text: "Easily startled: small, quiet meetups with a hiding spot will suit best." });
  if ((v("dominance") ?? 0) >= 4)
    notes.push({ tone: "caution", text: "May push other cats around: look for meetups with plenty of space." });
  if ((v("outgoingness") ?? 0) >= 4 && (v("skittishness") ?? 5) <= 2)
    notes.push({ tone: "calm", text: "Confident explorer: likely to enjoy new places and faces." });
  if ((v("friendliness") ?? 0) >= 4) notes.push({ tone: "calm", text: "Affectionate with people." });
  return notes;
}
