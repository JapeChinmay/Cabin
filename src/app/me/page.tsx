import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CatCard } from "@/components/CatCard";
import { CatGlyph } from "@/components/CatGlyph";
import { LocationForm, ProfileForm } from "@/components/forms";
import { MeetupCard } from "@/components/MeetupCard";
import { clearLocationAction } from "@/lib/actions";
import { getCatsForOwner, getCurrentOwner, getMeetupsForOwner, getOwnerLocation } from "@/lib/data";

export const metadata: Metadata = { title: "My cabin" };

export default function MePage({ searchParams }: PageProps<"/me">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <Profile searchParams={searchParams} />
    </Suspense>
  );
}

async function Profile({ searchParams }: { searchParams: PageProps<"/me">["searchParams"] }) {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  const welcome = (await searchParams).welcome === "1";
  const [cats, meetups, location] = await Promise.all([
    getCatsForOwner(owner.id),
    getMeetupsForOwner(owner.id),
    getOwnerLocation(owner.id),
  ]);
  const needsCity = !owner.city;

  return (
    <div className="space-y-10">
      <header className="flex animate-fade-up flex-wrap items-center justify-between gap-6 rounded-[2.5rem] bg-gradient-to-br from-primary-soft to-canvas p-8 sm:p-10">
        <div className="flex items-center gap-4">
          {owner.avatar_url && (
            // eslint-disable-next-line @next/next/no-img-element -- small external avatar
            <img src={owner.avatar_url} alt="" className="h-16 w-16 rounded-full border border-line" referrerPolicy="no-referrer" />
          )}
          <div>
            <p className="eyebrow">Your profile</p>
            <h1 className="text-4xl font-extrabold">{welcome ? `Welcome, ${owner.name}! Pawsome to have you 👋` : `Hi, ${owner.name} 👋`}</h1>
            <p className="mt-1 text-sm text-muted">
              {[owner.city, owner.email, owner.has_google ? "Google account" : null].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <Link href={`/owners/${owner.id}`} className="btn-ghost">
          See my public profile
        </Link>
      </header>

      {needsCity && (
        <section className="card animate-pop space-y-3 bg-caution-soft/60 p-6">
          <p className="eyebrow text-caution">One more step</p>
          <h2 className="text-2xl font-bold">Where are you based?</h2>
          <p className="text-sm text-muted">Your city helps you find meetups nearby. You can change it any time.</p>
          <ProfileForm name={owner.name} city={owner.city} bio={owner.bio} />
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-2xl font-bold">Your cats</h2>
          {cats.length > 0 && (
            <Link href="/cats/new" className="btn">
              + Add a cat
            </Link>
          )}
        </div>
        {cats.length === 0 ? (
          <div className="card flex animate-pop flex-col items-center gap-3 border-2 border-dashed border-primary/30 p-10 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-primary">
              <CatGlyph className="h-12 w-12 animate-float" />
            </span>
            <h3 className="text-2xl font-bold">Add your first cat</h3>
            <p className="max-w-sm text-sm text-muted">
              Just a name is enough to start. Other owners see your cat&apos;s profile when you RSVP.
            </p>
            <Link href="/cats/new" className="btn">
              Add my cat
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((cat, i) => (
              <CatCard key={cat.id} cat={cat} index={i} editable />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-semibold">Your meetups</h2>
        {meetups.length === 0 ? (
          <p className="text-sm text-muted">
            You haven&apos;t hosted or joined any meetups yet.{" "}
            <Link href="/meetups" className="link">
              Browse meetups
            </Link>
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {meetups.map((m) => (
              <MeetupCard key={m.id} meetup={m} />
            ))}
          </div>
        )}
      </section>

      <section id="location" className="card scroll-mt-24 space-y-3 p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">Your neighbourhood</h2>
          {location && (
            <form action={clearLocationAction}>
              <button className="text-xs text-muted hover:text-primary">Forget my location</button>
            </form>
          )}
        </div>
        <p className="text-sm text-muted">
          Used to show how far meetups are and, if you like, to meet cat people nearby. We round it to about 1 km and
          store it encrypted. Nobody else ever sees it on a map.
        </p>
        <LocationForm initial={location} discoverable={!!owner.discoverable} />
        {owner.discoverable ? (
          <p className="text-sm">
            <Link href="/nearby" className="link">See cat people nearby →</Link>
          </p>
        ) : null}
      </section>

      {!needsCity && (
        <details className="card p-6">
          <summary className="cursor-pointer font-display text-lg font-semibold">Edit profile</summary>
          <div className="mt-4">
            <ProfileForm name={owner.name} city={owner.city} bio={owner.bio} />
          </div>
        </details>
      )}
    </div>
  );
}
