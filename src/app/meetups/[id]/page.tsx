import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OwnerAvatar, shortCats } from "@/components/avatar/OwnerAvatar";
import { CatCard } from "@/components/CatCard";
import { RsvpForm } from "@/components/forms";
import { CabinMap } from "@/components/map/CabinMap";
import { AnnouncementForm, CheckinForm, WaitlistForm } from "@/components/meetup-forms";
import { PeopleGoing } from "@/components/PeopleGoing";
import { ReportButton } from "@/components/ReportButton";
import { SafetyTips } from "@/components/SafetyTips";
import { cancelRsvpAction } from "@/lib/actions";
import { googleCalendarUrl } from "@/lib/calendar";
import {
  getAnnouncements,
  getAttendees,
  getBlockedIds,
  getBlockStatus,
  getCatRefs,
  getCatsForOwner,
  getCheckinSummary,
  getCurrentOwner,
  getFriendStatuses,
  getMeetup,
  getMeetupLocationFor,
  getMyCheckins,
  getOwnerLocation,
  getSeriesDates,
  getWaitlist,
  nowLocal,
} from "@/lib/data";
import { formatWhen, meetupNotes } from "@/lib/format";
import { describeDistance, distanceKm } from "@/lib/geo";
import { leaveWaitlistAction } from "@/lib/meetup-actions";
import { isVaccinationCurrent, shiftStamp } from "@/lib/time";

export default function MeetupPage({ params, searchParams }: PageProps<"/meetups/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <MeetupDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS: Record<string, string> = {
  created: "Pawsome! Your meetup is live. Share the link with cat friends. 🎉",
  updated: "Saved. If you changed the time or place, everyone going has been emailed.",
};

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
  const query = await searchParams;
  const status = Object.keys(STATUS).find((k) => query[k] === "1");

  const now = nowLocal();
  const spots = meetup.max_cats - meetup.cat_count;
  const isPast = meetup.starts_at < now;
  const cancelled = !!meetup.cancelled_at;
  const isHost = owner?.id === meetup.host_id;
  const [myCats, place, myLocation, friendStatus, waitlist, seriesDates, blockedIds, hostBlock, hostCats] = await Promise.all([
    owner ? getCatsForOwner(owner.id) : [],
    getMeetupLocationFor(meetup, owner?.id ?? null),
    owner ? getOwnerLocation(owner.id) : null,
    owner ? getFriendStatuses(owner.id) : new Map(),
    getWaitlist(id),
    getSeriesDates(meetup.series_id, id),
    owner ? getBlockedIds(owner.id) : new Set<number>(),
    owner && !isHost ? getBlockStatus(owner.id, meetup.host_id) : null,
    getCatRefs([meetup.host_id]),
  ]);
  // Everyone going, each with the cats they're bringing (only those, not all their cats).
  const people = [...Map.groupBy(attendees, (a) => a.owner_id)].map(([ownerId, cats]) => ({
    id: ownerId,
    name: cats[0].owner_name,
    cats: cats.map((c) => ({ id: c.id, name: c.name })),
  }));
  const hostPerson = people.find((p) => p.id === meetup.host_id);
  // The host's cats peek from their avatar: the ones coming if any are, otherwise all of them.
  const hostShown = hostPerson?.cats ?? hostCats.get(meetup.host_id) ?? [];
  const going = attendees.filter((a) => a.owner_id === owner?.id).map((a) => a.id);
  const isGoing = going.length > 0;
  const canSeeUpdates = isHost || isGoing;
  const [announcements, myCheckins, checkinSummary] = await Promise.all([
    canSeeUpdates ? getAnnouncements(id) : [],
    owner && isGoing && isPast ? getMyCheckins(id, owner.id) : [],
    isHost && isPast ? getCheckinSummary(id) : null,
  ]);

  const myWaiting = waitlist.filter((w) => w.owner_id === owner?.id);
  const waitable = myCats.filter((c) => !going.includes(c.id) && !myWaiting.some((w) => w.cat_id === c.id));
  const friendsGoing = new Set(attendees.filter((a) => friendStatus.get(a.owner_id) === "friends").map((a) => a.owner_name));
  const blockedGoing = new Set(attendees.filter((a) => blockedIds.has(a.owner_id)).map((a) => a.owner_name));
  const hostBlocked = !!hostBlock && (hostBlock.iBlocked || hostBlock.blockedMe);
  const unvaccinated = meetup.requires_vaccination ? myCats.filter((c) => !isVaccinationCurrent(c.vaccinated_on)) : [];
  // Heads-ups for the viewer's own cats, so they can decide who to bring.
  const myCautions = myCats
    .map((c) => ({ name: c.name, notes: meetupNotes(c).filter((n) => n.tone === "caution") }))
    .filter((c) => c.notes.length > 0);
  // Check-ins open once the meetup has started, for a week.
  const checkinOpen = isPast && !cancelled && now <= shiftStamp(meetup.starts_at, { days: 7 });

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <article className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/meetups" className="text-sm font-semibold text-muted transition hover:text-primary">
            ← All meetups
          </Link>
          {isHost && !cancelled && !isPast && (
            <Link href={`/meetups/${id}/edit`} className="btn-ghost py-1.5 text-sm">
              ✏️ Edit or cancel
            </Link>
          )}
        </div>
        {status && !cancelled && (
          <p role="status" className="animate-pop rounded-2xl bg-good-soft px-4 py-3 font-semibold text-good">
            {STATUS[status]}
          </p>
        )}
        {cancelled && (
          <p role="status" className="rounded-2xl border border-caution/40 bg-caution-soft px-4 py-3 font-semibold text-caution">
            🚫 This meetup was cancelled. Everyone going was emailed.
          </p>
        )}
        <header className="animate-fade-up space-y-3">
          <div className="flex flex-wrap gap-2">
            <span className={cancelled ? "chip-caution line-through" : "chip-lavender"}>📅 {formatWhen(meetup.starts_at)}</span>
            {meetup.series_id && <span className="chip-lavender">🔁 Repeating</span>}
            {meetup.requires_vaccination ? <span className="chip">💉 Vaccinated cats only</span> : null}
          </div>
          <h1 className="text-3xl font-extrabold sm:text-5xl">{meetup.title}</h1>
          <p className="text-muted">
            📍 {meetup.venue}, {meetup.city}
          </p>
          <Link href={`/owners/${meetup.host_id}`} className="peek-host group inline-flex max-w-full items-end gap-3">
            <OwnerAvatar id={meetup.host_id} name={meetup.host_name} cats={hostShown} size="lg" />
            <span className="min-w-0 pb-0.5 text-sm leading-tight">
              <span className="block text-muted">Hosted by</span>
              <span className="block truncate font-display text-base font-bold group-hover:text-primary">
                {meetup.host_name}
                {hostPerson && <span className="font-sans text-sm font-normal text-muted"> · {isPast && !cancelled ? "brought" : "bringing"} {shortCats(hostPerson.cats)}</span>}
              </span>
            </span>
          </Link>
          {!cancelled && !isPast && (
            <p className="flex flex-wrap gap-3 text-sm">
              <a href={`/meetups/${id}/calendar`} className="link" download>
                📆 Add to calendar (.ics)
              </a>
              <a href={googleCalendarUrl(meetup, !!place?.exact)} className="link" target="_blank" rel="noreferrer">
                Google Calendar ↗
              </a>
            </p>
          )}
        </header>
        {meetup.description && (
          <p className="card animate-fade-up whitespace-pre-line text-[17px] leading-relaxed [animation-delay:100ms]">{meetup.description}</p>
        )}

        {canSeeUpdates && !cancelled && (announcements.length > 0 || (isHost && !isPast)) && (
          <section className="card space-y-3" aria-labelledby="updates">
            <h2 id="updates" className="text-2xl font-bold">📣 Updates from the host</h2>
            {announcements.length === 0 ? (
              <p className="text-sm text-muted">No updates yet. Anything you post here is emailed to everyone going.</p>
            ) : (
              <ul className="space-y-2">
                {announcements.map((a) => (
                  <li key={a.id} className="rounded-2xl bg-lavender-soft/60 p-3 text-sm">
                    <p className="whitespace-pre-line">{a.body}</p>
                    <p className="mt-1 text-xs text-muted">{a.created_at} UTC</p>
                  </li>
                ))}
              </ul>
            )}
            {isHost && !isPast && <AnnouncementForm meetupId={id} />}
          </section>
        )}

        {owner && isGoing && checkinOpen && (
          <section id="checkin" className="card scroll-mt-24 space-y-3">
            <p className="eyebrow">Private check-in</p>
            <h2 className="text-2xl font-bold">How did it go? 🐾</h2>
            <CheckinForm
              meetupId={id}
              cats={myCats.filter((c) => going.includes(c.id)).map((c) => ({ id: c.id, name: c.name }))}
              previous={myCheckins}
            />
          </section>
        )}

        {checkinSummary && Object.values(checkinSummary).some((n) => n > 0) && (
          <section className="card space-y-2">
            <h2 className="text-xl font-bold">How the cats felt</h2>
            <p className="text-sm text-muted">From owners&apos; private check-ins. Counts only, no names.</p>
            <p className="flex flex-wrap gap-2">
              <span className="chip">😻 {checkinSummary.loved} loved it</span>
              <span className="chip-lavender">😺 {checkinSummary.okay} okay</span>
              <span className="chip-caution">😿 {checkinSummary.stressed} stressed</span>
            </p>
          </section>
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
              {waitlist.length > 0 && ` · ${waitlist.length} waiting`}
            </span>
          </div>
          {friendsGoing.size > 0 && (
            <p className="mb-3 text-sm font-semibold text-lavender">💜 Your friends {[...friendsGoing].join(", ")} will be there.</p>
          )}
          {blockedGoing.size > 0 && (
            <p className="mb-3 rounded-2xl bg-caution-soft px-3 py-2 text-sm font-semibold text-caution">
              ⛔ Heads up: {[...blockedGoing].join(", ")}, who you blocked, is going.
            </p>
          )}
          {people.length > 0 && (
            <PeopleGoing people={people} hostId={meetup.host_id} viewerId={owner?.id ?? null} over={cancelled ? "cancelled" : isPast ? "past" : null} />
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
          {isHost && waitlist.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              ⏳ Waitlist, in order: {waitlist.map((w) => `${w.cat_name} (${w.owner_name})`).join(", ")}
            </p>
          )}
        </section>

        {seriesDates.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xl font-bold">🔁 More dates</h2>
            <ul className="flex flex-wrap gap-2">
              {seriesDates.map((d) => (
                <li key={d.id}>
                  <Link href={`/meetups/${d.id}`} className="chip-lavender hover:opacity-80">
                    {formatWhen(d.starts_at)}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">Each date has its own RSVP.</p>
          </section>
        )}

        {!cancelled && !isPast && <SafetyTips />}

        {owner && !isHost && (
          <div className="flex justify-end">
            <ReportButton targetType="meetup" targetId={id} label="Report this meetup" />
          </div>
        )}
      </article>

      <aside id="join" className="card h-fit animate-fade-up scroll-mt-24 space-y-4 [animation-delay:150ms] md:sticky md:top-24">
        <h2 className="text-xl font-bold">Join this meetup</h2>
        <p className="text-sm text-muted">
          {cancelled
            ? "This meetup was cancelled."
            : isPast
              ? "This meetup has already happened."
              : spots > 0
                ? `${spots} spot${spots === 1 ? "" : "s"} left`
                : "This meetup is full. Fur real. Join the waitlist and we'll email you if a spot opens."}
        </p>
        {cancelled || isPast ? (
          isPast && isGoing && checkinOpen ? (
            <a href="#checkin" className="btn w-full">
              Check in: how did it go?
            </a>
          ) : null
        ) : !owner ? (
          <Link href="/signin" className="btn w-full">
            Sign in to RSVP
          </Link>
        ) : isHost ? (
          <p className="text-sm">You&apos;re hosting. 🎉 Post updates on the left, or edit the details.</p>
        ) : hostBlocked ? (
          <p className="text-sm text-muted">You can&apos;t join this meetup.</p>
        ) : myCats.length === 0 ? (
          <Link href="/cats/new" className="btn w-full">
            Add a cat to RSVP
          </Link>
        ) : (
          <>
            {meetup.requires_vaccination && unvaccinated.length > 0 ? (
              <p className="rounded-2xl bg-caution-soft p-3 text-sm">
                💉 The host only welcomes cats vaccinated in the last year.{" "}
                {unvaccinated.map((c, i) => (
                  <span key={c.id}>
                    {i > 0 && ", "}
                    <Link href={`/cats/${c.id}/edit`} className="link">
                      {c.name}
                    </Link>
                  </span>
                ))}{" "}
                {unvaccinated.length === 1 ? "needs" : "need"} a recent vaccination date first.
              </p>
            ) : null}
            {myCautions.length > 0 && (
              <ul className="space-y-1.5 rounded-2xl bg-caution-soft p-4 text-sm">
                {myCautions.map((c) => (
                  <li key={c.name}>
                    💛 <strong>{c.name}:</strong> {c.notes.map((n) => n.text).join(" ")}
                  </li>
                ))}
              </ul>
            )}
            {(spots > 0 || isGoing) && (
              <RsvpForm meetupId={meetup.id} cats={myCats.map((c) => ({ id: c.id, name: c.name }))} going={going} />
            )}
            {isGoing && (
              <form action={cancelRsvpAction.bind(null, meetup.id)}>
                <button className="text-xs text-muted hover:text-primary">Cancel my RSVP</button>
              </form>
            )}
            {myWaiting.length > 0 && (
              <div className="space-y-1 rounded-2xl bg-lavender-soft/60 p-3 text-sm">
                <p>
                  ⏳ On the waitlist: <strong>{myWaiting.map((w) => w.cat_name).join(", ")}</strong> (
                  {myWaiting.map((w) => `#${waitlist.indexOf(w) + 1}`).join(", ")} in line)
                </p>
                <form action={leaveWaitlistAction.bind(null, meetup.id)}>
                  <button className="text-xs text-muted hover:text-primary">Leave the waitlist</button>
                </form>
              </div>
            )}
            {spots <= 0 && waitable.length > 0 && <WaitlistForm meetupId={meetup.id} cats={waitable.map((c) => ({ id: c.id, name: c.name }))} />}
          </>
        )}
      </aside>

      {/* On phones the RSVP card sits below the details, so keep the next step in reach. */}
      {!cancelled && !isPast && !isHost && !hostBlocked && (
        <>
          <div aria-hidden className="h-16 md:hidden" />
          <div
            className={`fixed inset-x-0 z-20 border-t border-line/70 bg-surface/95 px-4 py-3 backdrop-blur-lg md:hidden ${
              owner ? "bottom-[calc(4.25rem+env(safe-area-inset-bottom))]" : "bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            }`}
          >
            <div className="mx-auto flex max-w-md items-center justify-between gap-3">
              <p className="min-w-0 text-sm">
                <span className="block font-bold">{isGoing ? "You're going 🎉" : spots > 0 ? `${spots} spot${spots === 1 ? "" : "s"} left` : "Full"}</span>
                <span className="block truncate text-xs text-muted">{formatWhen(meetup.starts_at)}</span>
              </p>
              {owner ? (
                <a href="#join" className={isGoing ? "btn-ghost btn-sm shrink-0" : "btn btn-sm shrink-0"}>
                  {isGoing ? "Manage RSVP" : spots > 0 ? "RSVP" : "Join waitlist"}
                </a>
              ) : (
                <Link href="/signin" className="btn btn-sm shrink-0">
                  Sign in to RSVP
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
