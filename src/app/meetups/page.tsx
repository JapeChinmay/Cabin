import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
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
          <h1 className="text-4xl font-extrabold">Upcoming meetups</h1>
          <p className="mt-1 text-muted">Small, cat-capped gatherings near you.</p>
        </div>
        <form className="flex gap-2 rounded-full bg-surface p-1.5 shadow-soft" action="/meetups">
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
        ) : (
          owner && (
            <Link href="/me#location" className="link text-xs">
              Set your neighbourhood to see meetups near you
            </Link>
          )
        )}
      </div>

      {pins.length > 0 && <CabinMap label="Map of upcoming meetups" pins={pins} className="h-80" />}

      {meetups.length === 0 ? (
        <div className="card text-center text-sm text-muted">
          {city ? `No upcoming meetups in “${city}”.` : near ? "No meetups nearby yet." : "No upcoming meetups."}{" "}
          <Link href="/meetups/new" className="font-medium text-primary hover:underline">
            Host one? Your cat will think it&apos;s pawsome.
          </Link>
        </div>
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
