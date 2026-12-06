import Link from "next/link";
import { Suspense } from "react";
import { MeetupCard, MeetupGridSkeleton } from "@/components/MeetupCard";
import { getCommunityStats, getUpcomingMeetups } from "@/lib/data";

export default function Home() {
  return (
    <div className="space-y-14">
      <section className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="chip mb-4">Open source · community run</p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Playdates for cats.
            <br />
            <span className="text-ember">New friends for their humans.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-bark/75">
            Cabin helps cat owners find each other nearby and plan small, calm meetups: a cat café, a backyard, a
            living room. Add your cat, see who&apos;s around, and RSVP with the cats you&apos;re bringing.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/meetups" className="btn">
              Find a meetup
            </Link>
            <Link href="/meetups/new" className="btn-ghost">
              Host one
            </Link>
          </div>
        </div>
        <div className="card flex flex-col items-center gap-2 bg-gradient-to-br from-white to-ember/10 py-10 text-center">
          <span className="text-7xl" aria-hidden>
            🐈‍⬛🐈
          </span>
          <Suspense fallback={<p className="text-sm text-bark/50">Counting whiskers…</p>}>
            <Stats />
          </Suspense>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl font-semibold">Coming up</h2>
          <Link href="/meetups" className="text-sm font-medium text-ember hover:underline">
            See all →
          </Link>
        </div>
        <Suspense fallback={<MeetupGridSkeleton />}>
          <UpcomingPreview />
        </Suspense>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["🐾", "Add your cats", "Name, temperament and notes so other owners know who's coming."],
          ["📍", "Meet nearby", "Meetups are small and local, with a cap on how many cats attend."],
          ["🤝", "Built in the open", "Cabin is open source. Ideas, issues and pull requests are welcome."],
        ].map(([icon, title, body]) => (
          <div key={title} className="card">
            <div className="text-2xl" aria-hidden>
              {icon}
            </div>
            <h3 className="mt-2 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-bark/70">{body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}

async function Stats() {
  const s = await getCommunityStats();
  return (
    <p className="text-sm text-bark/70">
      <strong className="text-bark">{s.cats}</strong> cats · <strong className="text-bark">{s.owners}</strong> owners ·{" "}
      <strong className="text-bark">{s.meetups}</strong> meetups
    </p>
  );
}

async function UpcomingPreview() {
  const meetups = (await getUpcomingMeetups()).slice(0, 4);
  if (meetups.length === 0) {
    return (
      <div className="card text-center text-sm text-bark/70">
        No meetups yet.{" "}
        <Link href="/meetups/new" className="font-medium text-ember hover:underline">
          Host the first one.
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
