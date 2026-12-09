import Link from "next/link";
import { formatWhen } from "@/lib/format";
import type { Meetup } from "@/types";

export function MeetupCard({ meetup, index = 0, distance }: { meetup: Meetup; index?: number; distance?: string }) {
  const spots = meetup.max_cats - meetup.cat_count;
  const fill = Math.min(100, Math.round((meetup.cat_count / meetup.max_cats) * 100));
  return (
    <article
      className="card card-hover group relative animate-fade-up overflow-hidden"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="chip-lavender whitespace-nowrap">📅 {formatWhen(meetup.starts_at)}</span>
        {meetup.cancelled_at ? (
          <span className="chip-caution">Cancelled</span>
        ) : (
          <span className={`whitespace-nowrap ${spots > 0 ? "chip" : "chip-caution"}`}>{spots > 0 ? `${spots} spots left` : "Full · waitlist"}</span>
        )}
      </div>
      <h3 className="mt-4 text-xl font-bold leading-snug">
        <Link href={`/meetups/${meetup.id}`} className="after:absolute after:inset-0 group-hover:text-primary">
          {meetup.title}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-muted">
        📍 {meetup.venue}, {meetup.city}
        {distance && <span className="ml-1 font-semibold text-ink">· {distance}</span>}
      </p>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full origin-left animate-grow-x rounded-full bg-primary" style={{ width: `${fill}%` }} />
      </div>
      <p className="mt-3 text-xs text-muted">
        {meetup.cat_count} of {meetup.max_cats} cats going · hosted by{" "}
        <Link href={`/owners/${meetup.host_id}`} className="relative z-10 font-semibold text-ink hover:text-primary">
          {meetup.host_name}
        </Link>
      </p>
    </article>
  );
}

export function MeetupGridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="skeleton h-44" />
      ))}
    </div>
  );
}
