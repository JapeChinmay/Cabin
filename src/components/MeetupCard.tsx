import Link from "next/link";
import type { Meetup } from "@/lib/data";
import { formatWhen } from "@/lib/format";

export function MeetupCard({ meetup }: { meetup: Meetup }) {
  const spots = meetup.max_cats - meetup.cat_count;
  return (
    <Link href={`/meetups/${meetup.id}`} className="card block transition hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-xs font-semibold uppercase tracking-wide text-ember">{formatWhen(meetup.starts_at)}</p>
      <h3 className="mt-1 text-lg font-semibold">{meetup.title}</h3>
      <p className="mt-1 text-sm text-bark/70">
        {meetup.venue} · {meetup.city}
      </p>
      <div className="mt-4 flex items-center justify-between text-xs text-bark/60">
        <span>Hosted by {meetup.host_name}</span>
        <span className={spots > 0 ? "chip" : "chip bg-ember/10 text-ember"}>
          {spots > 0 ? `${spots} of ${meetup.max_cats} spots left` : "Full"}
        </span>
      </div>
    </Link>
  );
}

export function MeetupGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="card h-36 animate-pulse bg-bark/5" />
      ))}
    </div>
  );
}
