import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatCard } from "@/components/CatCard";
import { RsvpForm } from "@/components/forms";
import { CabinMap } from "@/components/map/CabinMap";
import { cancelRsvpAction } from "@/lib/actions";
import {
  getAttendees,
  getCatsForOwner,
  getCurrentOwner,
  getFriendStatuses,
  getMeetup,
  getMeetupLocationFor,
  getOwnerLocation,
  nowLocal,
} from "@/lib/data";
import { formatWhen, meetupNotes } from "@/lib/format";
import { describeDistance, distanceKm } from "@/lib/geo";

export default function MeetupPage({ params, searchParams }: PageProps<"/meetups/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <MeetupDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MeetupDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/meetups/[id]">["params"];
  searchParams: PageProps<"/meetups/[id]">["searchParams"];
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [meetup, attendees, owner] = await Promise.all([getMeetup(id), getAttendees(id), getCurrentOwner()]);
  if (!meetup) notFound();
  const justCreated = (await searchParams).created === "1";

  const spots = meetup.max_cats - meetup.cat_count;
  const isPast = meetup.starts_at < nowLocal();
  const [myCats, place, myLocation, friendStatus] = await Promise.all([
    owner ? getCatsForOwner(owner.id) : [],
    getMeetupLocationFor(meetup, owner?.id ?? null),
    owner ? getOwnerLocation(owner.id) : null,
    owner ? getFriendStatuses(owner.id) : new Map(),
  ]);
  const going = attendees.filter((a) => a.owner_id === owner?.id).map((a) => a.id);
  const friendsGoing = new Set(attendees.filter((a) => friendStatus.get(a.owner_id) === "friends").map((a) => a.owner_name));
  // Heads-ups for the viewer's own cats, so they can decide who to bring.
  const myCautions = myCats
    .map((c) => ({ name: c.name, notes: meetupNotes(c).filter((n) => n.tone === "caution") }))
    .filter((c) => c.notes.length > 0);

  return (
    <div className="grid gap-8 md:grid-cols-[1.5fr_1fr]">
      <article className="space-y-6">
        <Link href="/meetups" className="text-sm font-semibold text-muted transition hover:text-primary">
          ← All meetups
        </Link>
        {justCreated && (
          <p role="status" className="animate-pop rounded-2xl bg-good-soft px-4 py-3 font-semibold text-good">
            Pawsome! Your meetup is live. Share the link with cat friends. 🎉
          </p>
        )}
        <header className="animate-fade-up space-y-3">
          <span className="chip-lavender">📅 {formatWhen(meetup.starts_at)}</span>
          <h1 className="text-4xl font-extrabold sm:text-5xl">{meetup.title}</h1>
          <p className="text-muted">
            📍 {meetup.venue}, {meetup.city} · hosted by{" "}
            <Link href={`/owners/${meetup.host_id}`} className="link">
              {meetup.host_name}
            </Link>
          </p>
        </header>
        {meetup.description && (
          <p className="card animate-fade-up whitespace-pre-line text-[17px] leading-relaxed [animation-delay:100ms]">{meetup.description}</p>
        )}

        {place && (
          <section className="animate-fade-up space-y-2 [animation-delay:120ms]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-2xl font-bold">Where</h2>
              {myLocation && <span className="chip">📏 {describeDistance(distanceKm(myLocation, place))} from you</span>}
            </div>
            <CabinMap
              label={`Map showing where ${meetup.title} is`}
              pins={place.exact ? [{ lat: place.lat, lng: place.lng, title: meetup.venue, subtitle: meetup.city }] : undefined}
              area={place.exact ? undefined : { lat: place.lat, lng: place.lng, radiusM: 1000 }}
            />
            <p className="text-xs text-muted">
              {place.exact ? (
                <a
                  className="link"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=17/${place.lat}/${place.lng}`}
                >
                  Open in OpenStreetMap ↗
                </a>
              ) : (
                "🏠 This meetup is at someone's home, so the map shows the rough area. RSVP to see the exact spot."
              )}
            </p>
          </section>
        )}

        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-2xl font-bold">Who&apos;s coming</h2>
            <span className="chip">
              {meetup.cat_count} of {meetup.max_cats} cats
            </span>
          </div>
          {friendsGoing.size > 0 && (
            <p className="mb-3 text-sm font-semibold text-lavender">💜 Your friends {[...friendsGoing].join(", ")} will be there.</p>
          )}
          {attendees.length === 0 ? (
            <p className="card text-center text-muted">No cats yet. Be the first, it&apos;ll be pawsome! 🐾</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {attendees.map((cat, i) => (
                <CatCard key={cat.id} cat={cat} index={i} owner={{ id: cat.owner_id, name: cat.owner_name }} />
              ))}
            </div>
          )}
        </section>
      </article>

      <aside className="card h-fit animate-fade-up space-y-4 [animation-delay:150ms] md:sticky md:top-24">
        <h2 className="text-xl font-bold">Join this meetup</h2>
        <p className="text-sm text-muted">
          {isPast ? "This meetup has already happened." : spots > 0 ? `${spots} spot(s) left` : "This meetup is full. Fur real."}
        </p>
        {isPast ? null : !owner ? (
          <Link href="/signin" className="btn w-full">
            Sign in to RSVP
          </Link>
        ) : myCats.length === 0 ? (
          <Link href="/cats/new" className="btn w-full">
            Add a cat to RSVP
          </Link>
        ) : (
          <>
            {myCautions.length > 0 && (
              <ul className="space-y-1.5 rounded-2xl bg-caution-soft p-4 text-sm">
                {myCautions.map((c) => (
                  <li key={c.name}>
                    💛 <strong>{c.name}:</strong> {c.notes.map((n) => n.text).join(" ")}
                  </li>
                ))}
              </ul>
            )}
            <RsvpForm meetupId={meetup.id} cats={myCats.map((c) => ({ id: c.id, name: c.name }))} going={going} />
            {going.length > 0 && (
              <form action={cancelRsvpAction.bind(null, meetup.id)}>
                <button className="text-xs text-muted hover:text-primary">Cancel my RSVP</button>
              </form>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
