/** Friendly line-drawn cat face. Inherits currentColor. */
export function CatGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M14 26 L12 9 L26 18 Q32 16 38 18 L52 9 L50 26 Q54 33 52 41 Q48 54 32 55 Q16 54 12 41 Q10 33 14 26 Z" />
      <circle cx="24" cy="34" r="2.2" fill="currentColor" stroke="none" />
      <circle cx="40" cy="34" r="2.2" fill="currentColor" stroke="none" />
      <path d="M30 41 L32 43 L34 41" />
      <path d="M32 43 Q29 47 26 45 M32 43 Q35 47 38 45" />
      <path d="M8 38 L18 39 M8 44 L18 42 M56 38 L46 39 M56 44 L46 42" strokeWidth={2} />
    </svg>
  );
}

const PALETTE = [
  "bg-primary-soft text-primary",
  "bg-lavender-soft text-lavender",
  "bg-good-soft text-good",
  "bg-caution-soft text-caution",
];

/** Round, softly coloured avatar for a cat. The colour is stable per cat. */
export function CatAvatar({ id, size = "md" }: { id: number; size?: "xs" | "sm" | "md" | "lg" | "xl" }) {
  const sizes = { xs: "h-6 w-6 p-1", sm: "h-10 w-10 p-2", md: "h-14 w-14 p-2.5", lg: "h-20 w-20 p-3.5", xl: "h-40 w-40 p-7" };
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full ${PALETTE[id % PALETTE.length]} ${sizes[size]}`}>
      <CatGlyph className="h-full w-full" />
    </span>
  );
}
