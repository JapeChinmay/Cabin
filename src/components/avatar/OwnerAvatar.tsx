import type { CatRef } from "@/types";
import styles from "./OwnerAvatar.module.css";

/** Member colours, by id, so the same person looks the same everywhere. */
const COLORS = ["#ff6f4f", "#7b61ff", "#18966b", "#e0245e", "#1d9bf0", "#b7701a", "#2a2342"];
/** Cat colours, by cat id: the same pairs CatAvatar uses, so a cat looks the same everywhere too. */
const CAT_COLORS = [
  ["var(--color-primary-soft)", "var(--color-primary)"],
  ["var(--color-lavender-soft)", "var(--color-lavender)"],
  ["var(--color-good-soft)", "var(--color-good)"],
  ["var(--color-caution-soft)", "var(--color-caution)"],
] as const;

/** Face sizes in px. Below 32px there's no room for cats to peek, so they're left out. */
const SIZES = { xs: 24, sm: 32, md: 40, lg: 48, xl: 64, "2xl": 80 } as const;
export type AvatarSize = keyof typeof SIZES;

function CatFace({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 26 L12 9 L26 18 Q32 16 38 18 L52 9 L50 26 Q54 33 52 41 Q48 54 32 55 Q16 54 12 41 Q10 33 14 26 Z" />
      <circle cx="24" cy="33" r="3.6" fill={color} stroke="none" />
      <circle cx="40" cy="33" r="3.6" fill={color} stroke="none" />
      <path d="M29 41 L32 44 L35 41" strokeWidth={4} />
    </svg>
  );
}

/** "Biscuit", "Biscuit and Pepper", "Biscuit, Pepper and 3 more cats". */
export function catsLabel(cats: CatRef[], total = cats.length) {
  if (!total) return "";
  const named = cats.slice(0, 2).map((c) => c.name);
  const rest = total - named.length;
  if (rest > 0) return `${named.join(", ")} and ${rest} more ${rest === 1 ? "cat" : "cats"}`;
  return named.length === 2 ? `${named[0]} and ${named[1]}` : named[0];
}

/** For a line of text next to an avatar: "Biscuit, Pepper +3". */
export function shortCats(cats: CatRef[], total = cats.length) {
  const named = cats.slice(0, 2).map((c) => c.name);
  return total > named.length ? `${named.join(", ")} +${total - named.length}` : named.join(", ");
}

/**
 * A member's avatar, with their cats peeking over its shoulders from behind.
 *
 * - `cats` is in the order to show them: pass the cats that matter in this place first
 *   (the ones going to this meetup, the missing one on an alert). `total` is how many cats
 *   they have in all, when only some were loaded.
 * - Two cats peek at 48px and up, one below that, and none under 32px. The rest become "+N".
 * - The cats need room above the face. Rows that align avatars to the bottom (items-end) get
 *   it for free. Where the face must stay put, such as a post next to its first line of text,
 *   pass `overlap` so the cats rise into the padding above instead of pushing the face down.
 * - It's decorative: put the person's name (and cats) in text next to it.
 */
export function OwnerAvatar({
  id,
  name,
  avatarUrl,
  cats = [],
  total,
  size = "md",
  overlap = false,
  className = "",
}: {
  id: number | null;
  name: string | null;
  avatarUrl?: string | null;
  cats?: CatRef[];
  total?: number;
  size?: AvatarSize;
  overlap?: boolean;
  className?: string;
}) {
  const s = SIZES[size];
  const roomForCats = s >= 32;
  const count = roomForCats ? (total ?? cats.length) : 0;
  const slots = s >= 48 ? 2 : 1;
  // With one slot and more than one cat, the second slot (left shoulder) shows "+N" instead.
  const shown = cats.slice(0, count > slots && slots === 1 ? 1 : slots);
  const extra = count - shown.length;

  const cat = Math.round(s * 0.56);
  // How far cats rise above the face. They sit close to the middle, where the face is tallest,
  // so it hides their chins and they read as peeking from behind rather than floating above.
  const peek = count ? Math.round(s * 0.26) : 0;
  const width = count ? Math.round(s * 1.04) : s;
  const letter = name?.trim()[0]?.toUpperCase() ?? "?";
  const bg = id === null ? "#cfc8d8" : COLORS[id % COLORS.length];
  const more = Math.max(18, Math.round(s * 0.36));

  return (
    <span
      aria-hidden
      title={count ? `${name ?? "Member"} with ${catsLabel(cats, count)}` : undefined}
      className={`${styles.wrap} ${className}`}
      style={{ width, height: s + peek, marginTop: overlap ? -peek : undefined }}
    >
      {shown.map((c, i) => {
        const [soft, strong] = CAT_COLORS[c.id % CAT_COLORS.length];
        const right = i === 0;
        return (
          <span
            key={c.id}
            className={`${styles.cat} ${right ? styles.right : styles.left} ${c.missing ? styles.missing : ""}`}
            style={{ width: cat, height: cat, left: right ? Math.round(s * 0.47) : Math.round(s * -0.03), background: soft }}
          >
            <CatFace color={strong} />
          </span>
        );
      })}
      {extra > 0 && (
        <span
          className={styles.more}
          style={
            slots === 1
              ? // Small avatars: "+N" takes the left shoulder, where a second cat would peek.
                { width: more, height: more, left: Math.round(s * 0.02), top: Math.round(peek * 0.2) }
              : // Big avatars: both shoulders have cats, so "+N" sits on the face's bottom-right edge.
                { width: more, height: more, left: Math.round(s * 1.04 - more * 0.9), top: Math.round(peek + s - more * 0.9) }
          }
        >
          {extra > 9 ? "9+" : `+${extra}`}
        </span>
      )}
      <span className={styles.face} style={{ width: s, height: s, background: bg, fontSize: Math.round(s * 0.42) }}>
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small external avatar
          <img src={avatarUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          letter
        )}
      </span>
    </span>
  );
}
