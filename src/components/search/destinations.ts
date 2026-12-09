/**
 * Pages, actions and cat care topics the search panel can open without asking the server.
 * Small and fixed, so they're matched in the browser and appear the moment someone types.
 */
export type Destination = {
  id: string;
  label: string;
  href: string;
  /** Extra words people might type for this. */
  keywords: string;
  group: "action" | "guide";
  /** Only shown to signed-in members. */
  members?: boolean;
  /** Only shown to visitors who aren't signed in. */
  guests?: boolean;
  emoji?: string;
};

export const DESTINATIONS: Destination[] = [
  { id: "host", label: "Host a meetup", href: "/meetups/new", keywords: "new create event playdate organise", group: "action", members: true },
  { id: "lost-new", label: "Report a missing cat", href: "/lost/new", keywords: "lost missing alert help find", group: "action", members: true },
  { id: "cat-new", label: "Add a cat", href: "/cats/new", keywords: "new profile pet kitten", group: "action", members: true },
  { id: "meetups", label: "Browse meetups", href: "/meetups", keywords: "events upcoming near", group: "action" },
  { id: "lost", label: "Lost cats nearby", href: "/lost", keywords: "missing alerts sightings", group: "action", members: true },
  { id: "nearby", label: "Cat people nearby", href: "/nearby", keywords: "people neighbours members map", group: "action", members: true },
  { id: "friends", label: "Friends", href: "/friends", keywords: "requests people", group: "action", members: true },
  { id: "me", label: "My cabin", href: "/me", keywords: "profile account home my cats", group: "action", members: true },
  { id: "activity", label: "My activity", href: "/me?tab=activity", keywords: "posts replies likes", group: "action", members: true },
  { id: "settings", label: "Settings", href: "/me?tab=settings", keywords: "account neighbourhood location email notifications password", group: "action", members: true },
  { id: "blocked", label: "Blocked people", href: "/me/safety", keywords: "safety block privacy", group: "action", members: true },
  { id: "join", label: "Join Cabin", href: "/join", keywords: "sign up register account", group: "action", guests: true },
  { id: "signin", label: "Sign in", href: "/signin", keywords: "log in login", group: "action", guests: true },
  { id: "g-before", label: "Before you adopt", href: "/guide#before", keywords: "adoption new cat ready", group: "guide", emoji: "🏡" },
  { id: "g-shopping", label: "Shopping list", href: "/guide#shopping", keywords: "litter food bowl carrier toys buy", group: "guide", emoji: "🛒" },
  { id: "g-first", label: "The first weeks", href: "/guide#first-weeks", keywords: "new kitten settling in home", group: "guide", emoji: "🌱" },
  { id: "g-daily", label: "Everyday care", href: "/guide#daily", keywords: "feeding food water grooming litter play", group: "guide", emoji: "🍽️" },
  { id: "g-health", label: "Health basics", href: "/guide#health", keywords: "vaccination vaccine vet worms fleas neuter spay", group: "guide", emoji: "🩺" },
  { id: "g-body", label: "Reading your cat", href: "/guide#body-language", keywords: "body language tail ears stress behaviour", group: "guide", emoji: "😺" },
  { id: "g-vet", label: "Call a vet now if…", href: "/guide#vet-now", keywords: "emergency sick urgent symptoms", group: "guide", emoji: "🚨" },
  { id: "g-meetups", label: "Is my cat ready for meetups?", href: "/guide#meetups", keywords: "shy social anxious", group: "guide", emoji: "🐾" },
];

/** Lowercase, without accents, so "cafe" matches "café". */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Words in what someone typed, folded. */
export const terms = (q: string) => fold(q).match(/[\p{L}\p{N}]+/gu) ?? [];

/** Every typed word starts some word of the label or keywords. */
export function matchDestinations(query: string, signedIn: boolean, max: number) {
  const words = terms(query);
  if (!words.length) return [];
  return DESTINATIONS.filter((d) => (signedIn ? !d.guests : !d.members))
    .filter((d) => {
      const hay = terms(`${d.label} ${d.keywords}`);
      return words.every((w) => hay.some((h) => h.startsWith(w)));
    })
    .slice(0, max);
}
