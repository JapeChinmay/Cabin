import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { CabinMap } from "@/components/map/CabinMap";
import { MeetupCard, MeetupGridSkeleton } from "@/components/MeetupCard";
import { getCurrentOwner, getOwnerLocation, getUpcomingMeetups, MEETUPS_NEAR_KM } from "@/lib/data";
import { formatWhen } from "@/lib/format";
import { describeDistance, distanceKm } from "@/lib/geo";

export const metadata: Metadata = { title: "Meetups" };

type SearchParams = PageProps<"/meetups">["searchParams"];

export default function MeetupsPage({ searchParams }: PageProps<"/meetups">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Upcoming meetups</h1>
          <p className="mt-1 text-muted">Small, cat-capped gatherings near you.</p>
        </div>
        <form className="flex w-full gap-2 rounded-full bg-surface p-1.5 shadow-soft sm:w-auto" action="/meetups">
          <Suspense fallback={<input className="input border-0 bg-transparent focus:ring-0" name="city" placeholder="Search by city" />}>
            <CityInput searchParams={searchParams} />
          </Suspense>
          <button className="btn">Search</button>
        </form>
      </div>
      <Suspense fallback={<MeetupGridSkeleton />}>
        <MeetupList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function readFilters(searchParams: SearchParams) {
  const sp = await searchParams;
  return { city: typeof sp.city === "string" ? sp.city.trim().slice(0, 60) : "", near: sp.near === "1" };
}

async function CityInput({ searchParams }: { searchParams: SearchParams }) {
  const { city } = await readFilters(searchParams);
  return <input className="input border-0 bg-transparent focus:ring-0" name="city" placeholder="Search by city" defaultValue={city} />;
}

async function MeetupList({ searchParams }: { searchParams: SearchParams }) {
  const { city, near } = await readFilters(searchParams);
  const owner = await getCurrentOwner();
  const here = owner ? await getOwnerLocation(owner.id) : null;
  const meetups = await getUpcomingMeetups({ city: city || undefined, near: near && here ? here : undefined });
  const pins = meetups
    .filter((m) => m.lat !== null && m.lng !== null)
    .map((m) => ({
      lat: m.lat as number,
      lng: m.lng as number,
      title: m.title,
      subtitle: `${formatWhen(m.starts_at)} · ${m.venue}${m.location_private ? " (rough area)" : ""}`,
      href: `/meetups/${m.id}`,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href="/meetups" className={!near ? "chip-lavender" : "chip"}>
          🌍 Everywhere
        </Link>
        {here ? (
          <Link href="/meetups?near=1" className={near ? "chip-lavender" : "chip"}>
            🐾 Within {MEETUPS_NEAR_KM} km of me
          </Link>
        ) : null}
      </div>

      {/* A map is only useful at neighbourhood or city scale; "everywhere" would be the whole country. */}
      {owner && !here && !city ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-lavender/15 bg-linear-to-br from-lavender-soft to-canvas p-5 sm:flex-row sm:items-center sm:p-6">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-2xl shadow-soft">
            📍
          </span>
          <div className="flex-1">
            <h2 className="text-lg font-bold">See meetups on a map near you</h2>
            <p className="text-sm text-muted">Set your neighbourhood once and we&apos;ll show what&apos;s on within {MEETUPS_NEAR_KM} km. Only the rough area is used.</p>
          </div>
          <Link href="/me?tab=settings#location" className="btn shrink-0">
            Set my neighbourhood
          </Link>
        </div>
      ) : (
        pins.length > 0 && (near || city) && <CabinMap label="Map of upcoming meetups" pins={pins} className="h-80" />
      )}

      {meetups.length === 0 ? (
        <EmptyState
          icon="🐾"
          title={city ? `No meetups in “${city}” yet` : near ? "Nothing on nearby yet" : "No upcoming meetups"}
          action={{ href: "/meetups/new", label: "Host a meetup" }}
          secondary={city || near ? { href: "/meetups", label: "See everywhere" } : undefined}
        >
          Small and calm is the whole idea. Pick a quiet spot, cap it at a few cats, and neighbours can join.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {meetups.map((m, i) => (
            <MeetupCard
              key={m.id}
              meetup={m}
              index={i}
              distance={here && m.lat !== null && m.lng !== null ? describeDistance(distanceKm(here, { lat: m.lat, lng: m.lng })) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
