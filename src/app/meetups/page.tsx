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

async function cityFrom(searchParams: PageProps<"/meetups">["searchParams"]) {
  const city = (await searchParams).city;
  return typeof city === "string" ? city.trim() : "";
}

async function CityInput({ searchParams }: { searchParams: PageProps<"/meetups">["searchParams"] }) {
  const city = await cityFrom(searchParams);
  return <input className="input border-0 bg-transparent focus:ring-0" name="city" placeholder="Search by city" defaultValue={city} />;
}

async function MeetupList({ searchParams }: { searchParams: PageProps<"/meetups">["searchParams"] }) {
  const city = await cityFrom(searchParams);
  const meetups = await getUpcomingMeetups(city || undefined);
  if (meetups.length === 0) {
    return (
      <div className="card text-center text-sm text-muted">
        {city ? `No upcoming meetups in “${city}”.` : "No upcoming meetups."}{" "}
        <Link href="/meetups/new" className="font-medium text-primary hover:underline">
          Host one?
        </Link>
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {meetups.map((m, i) => (
        <MeetupCard key={m.id} meetup={m} index={i} />
      ))}
    </div>
  );
}
