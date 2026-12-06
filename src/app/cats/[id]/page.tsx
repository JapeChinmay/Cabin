import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatAvatar } from "@/components/CatGlyph";
import { MeetupCard } from "@/components/MeetupCard";
import { MeetupNotes, TraitScales, TraitsFootnote } from "@/components/Traits";
import { getCat, getCatsForOwner, getCurrentOwner, getMeetupsForCat } from "@/lib/data";

export default function CatProfilePage({ params }: PageProps<"/cats/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-96" />}>
      <CatProfile params={params} />
    </Suspense>
  );
}

async function CatProfile({ params }: { params: PageProps<"/cats/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [cat, viewer] = await Promise.all([getCat(id), getCurrentOwner()]);
  if (!cat) notFound();
  const [meetups, siblings] = await Promise.all([getMeetupsForCat(cat.id), getCatsForOwner(cat.owner_id)]);
  const housemates = siblings.filter((c) => c.id !== cat.id);
  const isMine = viewer?.id === cat.owner_id;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link href={`/owners/${cat.owner_id}`} className="text-sm font-semibold text-muted transition hover:text-primary">
          ← {cat.owner_name}&apos;s cats
        </Link>
        {isMine && (
          <Link href={`/cats/${cat.id}/edit`} className="btn-ghost">
            ✏️ Edit profile
          </Link>
        )}
      </div>

      {/* Header */}
      <section className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary-soft via-canvas to-lavender-soft p-8 sm:p-10">
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
          <span className="animate-pop">
            <CatAvatar id={cat.id} size="xl" />
          </span>
          <div className="animate-fade-up [animation-delay:120ms]">
            {isMine && <span className="chip mb-3">Your cat</span>}
            <h1 className="text-5xl font-extrabold">{cat.name}</h1>
            <p className="mt-2 text-lg text-muted">
              {[cat.breed || "Mystery breed", cat.age_years != null && `${cat.age_years} ${cat.age_years === 1 ? "year" : "years"} old`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="mt-3 text-sm">
              Lives with{" "}
              <Link href={`/owners/${cat.owner_id}`} className="link">
                {cat.owner_name}
              </Link>{" "}
              in {cat.owner_city}
            </p>
          </div>
        </div>
        {cat.notes && (
          <blockquote className="mt-8 animate-fade-up rounded-3xl bg-surface/80 p-5 text-lg leading-relaxed shadow-soft backdrop-blur [animation-delay:240ms]">
            <span aria-hidden className="mr-1">💬</span> {cat.notes}
          </blockquote>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-[1.3fr_1fr]">
        <section className="card animate-fade-up space-y-5 [animation-delay:100ms]">
          <div>
            <p className="eyebrow">Personality</p>
            <h2 className="mt-1 text-2xl font-bold">What {cat.name} is like</h2>
          </div>
          <TraitScales cat={cat} />
          <TraitsFootnote />
        </section>

        <section className="card animate-fade-up space-y-4 [animation-delay:180ms]">
          <div>
            <p className="eyebrow">At meetups</p>
            <h2 className="mt-1 text-2xl font-bold">Good to know</h2>
          </div>
          <MeetupNotes cat={cat} />
          <div className="rounded-2xl bg-lavender-soft p-4 text-sm">
            <p className="font-bold text-lavender">Signs a cat needs a break</p>
            <p className="mt-1 text-ink/80">Flattened ears, a tucked or swishing tail, or hiding. It&apos;s fine to leave early.</p>
          </div>
        </section>
      </div>

      {meetups.length > 0 && (
        <section>
          <h2 className="mb-4 text-2xl font-bold">Going to</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {meetups.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        </section>
      )}

      {housemates.length > 0 && (
        <section>
          <h2 className="mb-4 text-2xl font-bold">Lives with</h2>
          <ul className="flex flex-wrap gap-3">
            {housemates.map((c) => (
              <li key={c.id}>
                <Link href={`/cats/${c.id}`} className="btn-ghost py-2 pl-2">
                  <CatAvatar id={c.id} size="sm" />
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
