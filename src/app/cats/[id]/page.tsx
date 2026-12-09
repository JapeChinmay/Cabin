import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatAvatar } from "@/components/CatGlyph";
import { MeetupCard } from "@/components/MeetupCard";
import { ReportButton } from "@/components/ReportButton";
import { MeetupNotes, TraitScales, TraitsFootnote } from "@/components/Traits";
import { VaccinationBadge } from "@/components/VaccinationBadge";
import { getCat, getCatHistory, getCatsForOwner, getCurrentOwner, getMeetupsForCat, getOpenLostAlertForCat } from "@/lib/data";

const MOOD_LABEL = { stressed: "😿 Found it stressful", okay: "😺 Was okay", loved: "😻 Loved it" } as const;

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
  const isMine = viewer?.id === cat.owner_id;
  const [meetups, siblings, lostAlert, history] = await Promise.all([
    getMeetupsForCat(cat.id),
    getCatsForOwner(cat.owner_id),
    getOpenLostAlertForCat(cat.id),
    isMine ? getCatHistory(cat.id) : Promise.resolve([]),
  ]);
  const housemates = siblings.filter((c) => c.id !== cat.id);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={`/owners/${cat.owner_id}`} className="shrink-0 text-sm font-semibold text-muted transition hover:text-primary">
          ← {cat.owner_name}&apos;s cats
        </Link>
        {isMine && (
          <div className="flex flex-wrap gap-2">
            {!lostAlert && (
              <Link href={`/lost/new?cat=${cat.id}`} className="btn-ghost btn-sm text-caution">
                🚨 Report lost
              </Link>
            )}
            <Link href={`/cats/${cat.id}/edit`} className="btn-ghost btn-sm">
              ✏️ Edit
            </Link>
          </div>
        )}
      </div>

      {lostAlert && viewer && (
        <Link
          href={`/lost/${lostAlert.id}`}
          className="flex items-center justify-between gap-3 rounded-3xl border border-caution/40 bg-caution/10 p-4 font-semibold text-caution"
        >
          <span>🚨 {cat.name} is missing. {isMine ? "See your alert and sightings." : "Have you seen them?"}</span>
          <span aria-hidden>→</span>
        </Link>
      )}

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
            <div className="mt-3 flex justify-center sm:justify-start">
              <VaccinationBadge vaccinatedOn={cat.vaccinated_on} showMissing={isMine} />
            </div>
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

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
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

      {isMine && history.length > 0 && (
        <section className="card space-y-3">
          <div>
            <p className="eyebrow">Only you can see this</p>
            <h2 className="mt-1 text-2xl font-bold">{cat.name}&apos;s meetup diary</h2>
          </div>
          <ul className="divide-y divide-line">
            {history.map((h) => (
              <li key={h.meetup_id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <Link href={`/meetups/${h.meetup_id}`} className="font-semibold hover:text-primary">
                  {h.title} <span className="font-normal text-muted">· {h.starts_at.slice(0, 10)}</span>
                </Link>
                <span>{MOOD_LABEL[h.mood]}</span>
                {h.note && <p className="w-full text-muted">“{h.note}”</p>}
              </li>
            ))}
          </ul>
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

      {viewer && !isMine && (
        <div className="flex justify-end">
          <ReportButton targetType="cat" targetId={cat.id} label="Report this profile" />
        </div>
      )}
    </div>
  );
}
