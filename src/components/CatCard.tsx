import Link from "next/link";
import type { Cat } from "@/lib/data";
import { TRAITS } from "@/lib/format";
import { CatAvatar } from "./CatGlyph";

/** Compact cat card that links to the cat's profile (and optionally its owner). */
export function CatCard({
  cat,
  owner,
  index = 0,
  editable = false,
}: {
  cat: Cat;
  owner?: { id: number; name: string };
  index?: number;
  editable?: boolean;
}) {
  const standout = TRAITS.filter((t) => (cat[t.key] ?? 0) >= 4).map((t) => t.high);
  return (
    <article
      className="card card-hover group relative flex animate-fade-up items-center gap-4 p-5"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <span className="transition duration-300 group-hover:scale-110 group-hover:-rotate-6">
        <CatAvatar id={cat.id} />
      </span>
      <div className="min-w-0">
        <h3 className="text-lg font-bold leading-tight">
          <Link href={`/cats/${cat.id}`} className="after:absolute after:inset-0 group-hover:text-primary">
            {cat.name}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {[cat.breed, cat.age_years != null && `${cat.age_years} yrs`].filter(Boolean).join(" · ") || "Mystery breed"}
          {owner && (
            <>
              {" · "}
              <Link href={`/owners/${owner.id}`} className="relative z-10 font-semibold text-ink hover:text-primary">
                {owner.name}
              </Link>
            </>
          )}
        </p>
        {standout.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {standout.map((s) => (
              <span key={s} className="chip-lavender">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>
      {editable && (
        <Link
          href={`/cats/${cat.id}/edit`}
          className="relative z-10 ml-auto self-start rounded-full px-3 py-1 text-xs font-semibold text-muted transition hover:bg-primary-soft hover:text-primary"
          aria-label={`Edit ${cat.name}`}
        >
          Edit
        </Link>
      )}
    </article>
  );
}
