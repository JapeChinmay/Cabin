import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RsvpForm } from "@/components/forms";
import { cancelRsvpAction } from "@/lib/actions";
import { getAttendees, getCatsForOwner, getCurrentOwner, getMeetup, nowLocal } from "@/lib/data";
import { formatWhen, TEMPERAMENT_EMOJI } from "@/lib/format";

export default function MeetupPage({ params }: PageProps<"/meetups/[id]">) {
  return (
    <Suspense fallback={<div className="card h-64 animate-pulse bg-bark/5" />}>
      <MeetupDetail params={params} />
    </Suspense>
  );
}

async function MeetupDetail({ params }: { params: PageProps<"/meetups/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [meetup, attendees, owner] = await Promise.all([getMeetup(id), getAttendees(id), getCurrentOwner()]);
  if (!meetup) notFound();

  const spots = meetup.max_cats - meetup.cat_count;
  const isPast = meetup.starts_at < nowLocal();
  const myCats = owner ? await getCatsForOwner(owner.id) : [];
  const going = attendees.filter((a) => a.owner_id === owner?.id).map((a) => a.id);

  return (
    <div className="grid gap-8 md:grid-cols-[1.5fr_1fr]">
      <article className="space-y-5">
        <Link href="/meetups" className="text-sm text-bark/60 hover:text-ember">
          ← All meetups
        </Link>
        <p className="text-sm font-semibold uppercase tracking-wide text-ember">{formatWhen(meetup.starts_at)}</p>
        <h1 className="text-3xl font-bold">{meetup.title}</h1>
        <p className="text-bark/75">
          📍 {meetup.venue}, {meetup.city} · hosted by {meetup.host_name}
        </p>
        {meetup.description && <p className="whitespace-pre-line leading-relaxed">{meetup.description}</p>}

        <section>
          <h2 className="mb-3 text-lg font-semibold">
            Who&apos;s coming ({meetup.cat_count}/{meetup.max_cats} cats)
          </h2>
          {attendees.length === 0 ? (
            <p className="text-sm text-bark/60">No cats yet. Be the first!</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {attendees.map((cat) => (
                <li key={cat.id} className="card p-4">
                  <p className="font-semibold">
                    {TEMPERAMENT_EMOJI[cat.temperament] ?? "🐱"} {cat.name}
                  </p>
                  <p className="text-xs text-bark/60">
                    {[cat.breed, cat.age_years != null && `${cat.age_years}y`, cat.temperament]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    · with {cat.owner_name}
                  </p>
                  {cat.notes && <p className="mt-2 text-sm text-bark/75">{cat.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </article>

      <aside className="card h-fit space-y-4 md:sticky md:top-6">
        <p className="text-sm">
          {isPast ? "This meetup has already happened." : spots > 0 ? `${spots} spot(s) left` : "This meetup is full."}
        </p>
        {isPast ? null : !owner ? (
          <Link href="/join" className="btn w-full">
            Join Cabin to RSVP
          </Link>
        ) : myCats.length === 0 ? (
          <Link href="/cats/new" className="btn w-full">
            Add a cat to RSVP
          </Link>
        ) : (
          <>
            <RsvpForm meetupId={meetup.id} cats={myCats} going={going} />
            {going.length > 0 && (
              <form action={cancelRsvpAction.bind(null, meetup.id)}>
                <button className="text-xs text-bark/60 hover:text-ember">Cancel my RSVP</button>
              </form>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
