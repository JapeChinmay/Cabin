import Link from "next/link";
import { Suspense } from "react";
import { CatAvatar, CatGlyph } from "@/components/CatGlyph";
import { EmptyState } from "@/components/EmptyState";
import { MeetupCard, MeetupGridSkeleton } from "@/components/MeetupCard";
import { MemberHome } from "@/components/home/MemberHome";
import { getCommunityStats, getCurrentOwner, getUpcomingMeetups } from "@/lib/data";

/** Members land on what's happening near them; everyone else gets the introduction. */
export default function Home() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeFor />
    </Suspense>
  );
}

async function HomeFor() {
  const me = await getCurrentOwner();
  return me ? <MemberHome me={me} /> : <Landing />;
}

function HomeSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-24 max-w-md" />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="skeleton h-44" />
        <div className="skeleton h-44" />
      </div>
    </div>
  );
}

function Landing() {
  return (
    <div className="space-y-16 sm:space-y-24">
      {/* Hero */}
      <section className="relative grid grid-cols-1 items-center gap-12 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-primary-soft blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-10 right-0 -z-10 h-72 w-72 rounded-full bg-lavender-soft blur-3xl" />

        <div className="animate-fade-up">
          <span className="chip-lavender">🐾 Open source · made for cat people</span>
          <h1 className="mt-5 text-5xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
            Playdates that <span className="text-primary">suit your cat</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            Plan small, calm meetups with other cat owners nearby. Each cat gets a friendly profile, so everyone knows
            who&apos;s coming and which meetups will feel right.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/meetups" className="btn px-6 py-3 text-base">
              Find a meetup
            </Link>
            <Link href="/cats/new" className="btn-ghost px-6 py-3 text-base">
              Add your cat
            </Link>
          </div>
        </div>

        <div className="relative mx-auto h-64 w-full max-w-sm animate-pop [animation-delay:150ms] sm:h-80">
          <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-br from-primary to-[#ff9a62] shadow-lift" />
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <CatGlyph className="h-32 w-32 animate-float sm:h-40 sm:w-40" />
          </div>
          <div className="absolute left-3 top-5 flex sm:-left-6 sm:top-8 animate-fade-up items-center gap-2 rounded-2xl bg-surface px-3 py-2 shadow-lift [animation-delay:450ms]">
            <CatAvatar id={1} size="sm" />
            <div className="text-xs">
              <p className="font-bold">Biscuit is going</p>
              <p className="text-muted">Playful · Outgoing</p>
            </div>
          </div>
          <div className="absolute bottom-5 right-3 animate-fade-up sm:-right-4 sm:bottom-8 rounded-2xl bg-surface px-4 py-3 shadow-lift [animation-delay:650ms]">
            <Suspense fallback={<span className="skeleton block h-8 w-32" />}>
              <Stats />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Upcoming */}
      <section>
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Coming up</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-4xl">Meetups near you</h2>
          </div>
          <Link href="/meetups" className="btn-ghost btn-sm shrink-0 whitespace-nowrap sm:px-5 sm:py-2.5 sm:text-sm">
            See all →
          </Link>
        </div>
        <Suspense fallback={<MeetupGridSkeleton />}>
          <UpcomingPreview />
        </Suspense>
      </section>

      {/* How it works */}
      <section>
        <p className="eyebrow">How it works</p>
        <h2 className="mt-1 mb-6 text-2xl font-bold sm:text-4xl">Three easy steps</h2>
        <ol className="grid gap-5 sm:grid-cols-3">
          {[
            ["🐱", "bg-primary-soft", "Add your cat", "Tell us their name and a little about their personality. It takes a minute."],
            ["🗺️", "bg-lavender-soft", "Pick a meetup", "Meetups are small. We'll gently point out ones that may be a lot for a shy cat."],
            ["💛", "bg-good-soft", "Meet, gently", "See who's coming beforehand and learn the signs that your cat needs a break."],
          ].map(([icon, bg, title, body], i) => (
            <li key={title} className="card card-hover animate-fade-up" style={{ animationDelay: `${i * 90}ms` }}>
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${bg}`}>{icon}</span>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-10 text-white sm:rounded-[2.5rem] sm:px-12 sm:py-12">
        <div aria-hidden className="absolute -right-10 -top-10 h-56 w-56 rounded-full bg-primary/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-bold sm:text-4xl">Got a calm living room?</h2>
            <p className="mt-2 max-w-md text-white/70">Host a small meetup for a few local cats. We&apos;ll help you keep it cosy.</p>
          </div>
          <Link href="/meetups/new" className="btn px-6 py-3 text-base">
            Host a meetup
          </Link>
        </div>
      </section>
    </div>
  );
}

async function Stats() {
  const s = await getCommunityStats();
  return (
    <div className="flex gap-4 text-center">
      {[
        [s.cats, "cats"],
        [s.owners, "owners"],
        [s.meetups, "meetups"],
      ].map(([n, label]) => (
        <div key={label}>
          <p className="font-display text-xl font-bold text-primary">{n}</p>
          <p className="text-[11px] text-muted">{label}</p>
        </div>
      ))}
    </div>
  );
}

async function UpcomingPreview() {
  const meetups = (await getUpcomingMeetups()).slice(0, 4);
  if (meetups.length === 0) {
    return (
      <EmptyState icon="🐾" title="No meetups yet" heading="h3" action={{ href: "/meetups/new", label: "Host the first one" }}>
        Small and calm is the whole idea. Be the first to put one on the map.
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {meetups.map((m, i) => (
        <MeetupCard key={m.id} meetup={m} index={i} />
      ))}
    </div>
  );
}
