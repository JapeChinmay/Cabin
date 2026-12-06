/** "2026-12-12T15:30" -> "Sat, Dec 12 · 3:30 PM" */
export function formatWhen(startsAt: string) {
  const d = new Date(startsAt);
  const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time}`;
}

export const TEMPERAMENT_EMOJI: Record<string, string> = {
  calm: "😌",
  playful: "🧶",
  curious: "👀",
  shy: "🙈",
  bossy: "👑",
};
