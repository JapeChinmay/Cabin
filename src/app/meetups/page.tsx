import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MeetupCard, MeetupGridSkeleton } from "@/components/MeetupCard";
import { getUpcomingMeetups } from "@/lib/data";

export const metadata: Metadata = { title: "Meetups" };

export default function MeetupsPage({ searchParams }: PageProps<"/meetups">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Upcoming meetups</h1>
          <p className="mt-1 text-bark/70">Small, cat-capped gatherings near you.</p>
        </div>
        <form className="flex gap-2" action="/meetups">
          <Suspense fallback={<input className="input" name="city" placeholder="Filter by city" />}>
            <CityInput searchParams={searchParams} />
          </Suspense>
          <button className="btn-ghost">Filter</button>
        </form>
      </div>
      <Suspense fallback={<MeetupGridSkeleton />}>
        <MeetupList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function cityFrom(searchParams: PageProps<"/meetups">["searchParams"]) {
  const city = (await searchParams).city;
  return typeof city === "string" ? city.trim() : "";
}

async function CityInput({ searchParams }: { searchParams: PageProps<"/meetups">["searchParams"] }) {
  const city = await cityFrom(searchParams);
  return <input className="input" name="city" placeholder="Filter by city" defaultValue={city} />;
}

async function MeetupList({ searchParams }: { searchParams: PageProps<"/meetups">["searchParams"] }) {
  const city = await cityFrom(searchParams);
  const meetups = await getUpcomingMeetups(city || undefined);
  if (meetups.length === 0) {
    return (
      <div className="card text-center text-sm text-bark/70">
        {city ? `No upcoming meetups in “${city}”.` : "No upcoming meetups."}{" "}
        <Link href="/meetups/new" className="font-medium text-ember hover:underline">
          Host one?
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {meetups.map((m) => (
        <MeetupCard key={m.id} meetup={m} />
      ))}
    </div>
  );
}
