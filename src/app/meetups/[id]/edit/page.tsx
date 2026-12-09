import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { MeetupForm } from "@/components/forms";
import { CancelMeetupForm } from "@/components/meetup-forms";
import { getCurrentOwner, getMeetup, getMeetupLocationFor, nowLocal } from "@/lib/data";
import type { MeetupFormValues } from "@/types";

export const metadata: Metadata = { title: "Edit meetup" };

export default function EditMeetupPage({ params }: PageProps<"/meetups/[id]/edit">) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Suspense fallback={<div className="skeleton h-96" />}>
        <Edit params={params} />
      </Suspense>
    </div>
  );
}

async function Edit({ params }: { params: PageProps<"/meetups/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  const meetup = await getMeetup(id);
  if (!meetup) notFound();
  if (meetup.host_id !== owner.id || meetup.cancelled_at || meetup.starts_at < nowLocal()) redirect(`/meetups/${id}`);

  // The host gets the exact pin back, even for private homes.
  const place = await getMeetupLocationFor(meetup, owner.id);
  const initial: MeetupFormValues = {
    title: meetup.title,
    description: meetup.description,
    venue: meetup.venue,
    city: meetup.city,
    starts_at: meetup.starts_at,
    max_cats: String(meetup.max_cats),
    lat: place ? String(place.lat) : "",
    lng: place ? String(place.lng) : "",
    location_private: meetup.location_private ? "on" : "",
    requires_vaccination: meetup.requires_vaccination ? "on" : "",
  };

  return (
    <>
      <Link href={`/meetups/${id}`} className="text-sm font-semibold text-muted transition hover:text-primary">
        ← Back to the meetup
      </Link>
      <div>
        <p className="eyebrow">Edit meetup</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{meetup.title}</h1>
        <p className="mt-1 text-muted">If you change the time or place, everyone going (and waiting) gets an email.</p>
      </div>
      <MeetupForm defaultCity={meetup.city} minStart={nowLocal()} meetupId={id} initial={initial} />
      <section className="card space-y-3 border-2 border-dashed border-caution/40">
        <h2 className="text-xl font-bold">Cancel this meetup</h2>
        <p className="text-sm text-muted">Everyone going and on the waitlist gets an email. This can&apos;t be undone.</p>
        <CancelMeetupForm meetupId={id} inSeries={!!meetup.series_id} />
      </section>
    </>
  );
}
