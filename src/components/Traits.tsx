import type { Cat } from "@/lib/data";
import { FELINE_FIVE_CITATION, meetupNotes, TRAITS } from "@/lib/format";

const BAR_COLORS = ["bg-primary", "bg-lavender", "bg-good", "bg-caution", "bg-primary"];

/** One animated bar per Feline Five trait. */
export function TraitScales({ cat }: { cat: Cat }) {
  const rated = TRAITS.filter((t) => cat[t.key] != null);
  if (rated.length === 0) {
    return <p className="text-sm text-muted">No personality ratings yet.</p>;
  }
  return (
    <dl className="space-y-4">
      {TRAITS.map((t, i) => {
        const value = cat[t.key];
        return (
          <div key={t.key} title={t.describes}>
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <dt className="font-semibold">{t.name}</dt>
              <dd className="text-xs text-muted">
                {value ? (value >= 4 ? t.high : value <= 2 ? t.low : "In between") : "Not rated"}
              </dd>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-line"
              role="img"
              aria-label={value ? `${t.name}: ${value} out of 5` : `${t.name}: not rated`}
            >
              {value != null && (
                <div
                  className={`h-full origin-left animate-grow-x rounded-full ${BAR_COLORS[i]}`}
                  style={{ width: `${value * 20}%`, animationDelay: `${150 + i * 90}ms` }}
                />
              )}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted/80">
              <span>{t.low}</span>
              <span>{t.high}</span>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

export function MeetupNotes({ cat }: { cat: Cat }) {
  const notes = meetupNotes(cat);
  if (notes.length === 0) {
    return <p className="text-sm text-muted">No special notes. Every cat is different, so watch how they settle in.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {notes.map((n, i) => (
        <li
          key={n.text}
          className={`flex animate-fade-up gap-3 rounded-2xl p-3 text-sm ${n.tone === "caution" ? "bg-caution-soft" : "bg-good-soft"}`}
          style={{ animationDelay: `${200 + i * 80}ms` }}
        >
          <span aria-hidden>{n.tone === "caution" ? "💛" : "💚"}</span>
          <span>{n.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function TraitsFootnote() {
  return (
    <p className="text-xs leading-relaxed text-muted">
      Rated by the owner using the Feline Five personality model. A guide, not a diagnosis.{" "}
      <a href={FELINE_FIVE_CITATION.href} className="link" target="_blank" rel="noreferrer">
        Read the study
      </a>
    </p>
  );
}
