/** A round initial for a member, coloured by their id so the same person looks the same everywhere. */
const COLORS = ["#ff6f4f", "#7b61ff", "#18966b", "#e0245e", "#1d9bf0", "#b7701a", "#2a2342"];

export function OwnerAvatar({ id, name, size = "md" }: { id: number | null; name: string | null; size?: "md" | "lg" }) {
  const letter = name?.trim()[0]?.toUpperCase() ?? "?";
  const bg = id === null ? "#cfc8d8" : COLORS[id % COLORS.length];
  const dims = size === "lg" ? "h-12 w-12 text-lg" : "h-10 w-10 text-base";
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white ${dims}`} style={{ background: bg }}>
      {letter}
    </span>
  );
}
