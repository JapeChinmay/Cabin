import Link from "next/link";
import { CatAvatar } from "@/components/CatGlyph";
import { EmptyState } from "@/components/EmptyState";
import { MeetupCard } from "@/components/MeetupCard";
import {
  getCatsForOwner,
  getFriendsMeetups,
  getLostCatsNear,
  getMeetupsForOwner,
  getOwnerLocation,
  getUpcomingMeetups,
  MEETUPS_NEAR_KM,
  nowLocal,
} from "@/lib/data";
import { formatWhen } from "@/lib/format";
import { describeDistance, distanceKm } from "@/lib/geo";
import type { CurrentOwner, Meetup } from "@/types";

/*
 * The signed-in home: what's happening near you, most urgent first.
 * 1. Lost cats nearby (only when there are any): time matters most here.
 * 2. Your next plans, so the thing you said yes to is one tap away.
 * 3. Meetups near you, then what your friends are up to, then your cats.
 * Phones get one column in that order; wide screens put your own things in a side column.
 */
export async function MemberHome({ me }: { me: CurrentOwner }) {
  const here = await getOwnerLocation(me.id);
  const now = nowLocal();
  const [lost, mine, near, friends, cats] = await Promise.all([
    here ? getLostCatsNear(here, me.id) : Promise.resolve([]),
    getMeetupsForOwner(me.id),
    getUpcomingMeetups(here ? { near: here } : {}),
    getFriendsMeetups(me.id),
    getCatsForOwner(me.id),
  ]);
  const plans = mine.filter((m) => m.starts_at >= now && !m.cancelled_at).slice(0, 3);
  const planIds = new Set(plans.map((m) => m.id));
  const discover = near.filter((m) => !planIds.has(m.id) && m.host_id !== me.id).slice(0, 4);
  const friendPlans = friends.filter((m) => !planIds.has(m.id)).slice(0, 3);
  const firstName = me.name.split(" ")[0];

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{me.city ? `Around ${me.city}` : "Your neighbourhood"}</p>
          <h1 className="mt-1 text-4xl font-extrabold sm:text-5xl">Hi {firstName} 👋</h1>
          <p className="mt-2 text-muted">
            {plans.length > 0
              ? `Your next meetup is ${formatWhen(plans[0].starts_at)}.`
              : "Here's what's happening with cats near you."}
          </p>
        </div>
        {/* "Host a meetup" is already in the header; phones use the tab bar's create button. */}
        <Link href="/lost/new" className="btn-ghost hidden md:inline-flex">
          My cat is missing
        </Link>
      </header>

      {lost.length > 0 && (
        <section aria-labelledby="lost-heading" className="rounded-3xl border border-caution/20 bg-caution-soft/60 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="lost-heading" className="flex items-center gap-2 text-base font-bold sm:text-lg">
              <span className="relative flex h-2.5 w-2.5" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-caution opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-caution" />
              </span>
              {lost.length === 1 ? "A cat is missing near you" : `${lost.length} cats are missing near you`}
            </h2>
            <Link href="/lost" className="btn-quiet btn-sm shrink-0">
              See all →
            </Link>
          </div>
          <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {lost.slice(0, 8).map((l) => (
              <li key={l.id} className="snap-start">
                <Link
                  href={`/lost/${l.id}`}
                  className="flex w-64 items-center gap-3 rounded-2xl bg-surface p-3 shadow-soft transition duration-200 ease-(--ease-out) hover:-translate-y-px hover:shadow-lift"
                >
                  <CatAvatar id={l.cat_id} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{l.cat_name}</span>
                    <span className="block truncate text-xs text-muted">{describeDistance(l.distance_km)}</span>
                    <span className="block truncate text-xs text-muted">Last seen {formatWhen(l.last_seen_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!here && (
        <div className="flex flex-col gap-4 rounded-3xl border border-lavender/15 bg-linear-to-br from-lavender-soft to-canvas p-5 sm:flex-row sm:items-center sm:p-6">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-2xl shadow-soft">
            📍
          </span>
          <div className="flex-1">
            <h2 className="text-lg font-bold">Make this page about your street</h2>
            <p className="text-sm text-muted">Set your neighbourhood to see meetups and missing cats near you. Only the rough area is used.</p>
          </div>
          <Link href="/me?tab=settings#location" className="btn shrink-0">
            Set my neighbourhood
          </Link>
        </div>
      )}

      {/* minmax(0, …) and min-w-0 stop the swipe row from stretching the column past the screen. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <div className="min-w-0 space-y-10">
          {plans.length > 0 && (
            <section aria-labelledby="plans-heading" className="lg:hidden">
              <SectionHead id="plans-heading" title="Your plans" href="/me" link="All" />
              <MeetupRows meetups={plans} />
            </section>
          )}

          <section aria-labelledby="near-heading">
            <SectionHead
              id="near-heading"
              title={here ? "Meetups near you" : "Upcoming meetups"}
              hint={here ? `Within ${MEETUPS_NEAR_KM} km` : undefined}
              href={here ? "/meetups?near=1" : "/meetups"}
              link="See all"
            />
            {discover.length === 0 ? (
              // Either nothing is on, or they're already going to all of it.
              <EmptyState
                icon={near.length > 0 ? "🎉" : "🐾"}
                title={near.length > 0 ? "You're going to everything nearby" : "Nothing on nearby yet"}
                heading="h3"
                compact
                action={{ href: "/meetups/new", label: near.length > 0 ? "Host the next one" : "Host the first one" }}
              >
                {near.length > 0
                  ? "That's every upcoming meetup around you. New ones will show up here."
                  : "A few cats in a quiet living room is all it takes."}
              </EmptyState>
            ) : (
              // Swipe on phones, a grid from 640px.
              <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0">
                {discover.map((m, i) => (
                  <div key={m.id} className="w-[85%] shrink-0 snap-center sm:w-auto">
                    <MeetupCard
                      meetup={m}
                      index={i}
                      distance={here && m.lat !== null && m.lng !== null ? describeDistance(distanceKm(here, { lat: m.lat, lng: m.lng })) : undefined}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {friendPlans.length > 0 && (
            <section aria-labelledby="friends-heading">
              <SectionHead id="friends-heading" title="Your friends are going" href="/me?tab=friends" link="Your friends" />
              <MeetupRows meetups={friendPlans} />
            </section>
          )}
        </div>

        <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
          {plans.length > 0 && (
            <section aria-labelledby="plans-side-heading" className="hidden lg:block">
              <SectionHead id="plans-side-heading" title="Your plans" href="/me" link="All" />
              <MeetupRows meetups={plans} />
            </section>
          )}

          <section aria-labelledby="cats-heading">
            <SectionHead id="cats-heading" title="Your cats" href="/me" link="Manage" />
            {cats.length === 0 ? (
              // A slim row, not a big empty card: it's a nudge, not the point of the page.
              <Link
                href="/cats/new"
                className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface/60 p-3 transition-colors duration-200 hover:border-primary/40 hover:bg-primary-soft/40"
              >
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xl">
                  🐱
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Add your first cat</span>
                  <span className="block text-xs text-muted">Just a name is enough to start.</span>
                </span>
                <span aria-hidden className="text-lg font-bold text-primary">
                  +
                </span>
              </Link>
            ) : (
              <ul className="card divide-y divide-line p-0">
                {cats.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <Link href={`/cats/${c.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas">
                      <CatAvatar id={c.id} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                      <span aria-hidden className="text-muted">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/cats/new" className="block px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-canvas">
                    + Add a cat
                  </Link>
                </li>
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function SectionHead({ id, title, hint, href, link }: { id: string; title: string; hint?: string; href: string; link: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 id={id} className="text-xl font-bold sm:text-2xl">
        {title}
        {hint && <span className="ml-2 hidden align-middle text-sm font-semibold text-muted sm:inline">{hint}</span>}
      </h2>
      <Link href={href} className="btn-quiet btn-sm shrink-0">
        {link} →
      </Link>
    </div>
  );
}

/** A compact list of meetups with a calendar-style date block, for "your plans" and friends'. */
function MeetupRows({ meetups }: { meetups: Meetup[] }) {
  return (
    <ul className="card divide-y divide-line p-0">
      {meetups.map((m) => {
        const d = new Date(m.starts_at);
        return (
          <li key={m.id}>
            <Link href={`/meetups/${m.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas">
              <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary-soft leading-none text-primary">
                <span className="text-[10px] font-bold uppercase tracking-wide">{d.toLocaleDateString("en-US", { month: "short" })}</span>
                <span className="font-display text-lg font-bold">{d.getDate()}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.title}</span>
                <span className="block truncate text-xs text-muted">
                  {d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} · {m.venue}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
