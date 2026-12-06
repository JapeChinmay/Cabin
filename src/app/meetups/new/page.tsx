import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MeetupForm } from "@/components/forms";
import { getCurrentOwner, nowLocal } from "@/lib/data";

export const metadata: Metadata = { title: "Host a meetup" };

export default function NewMeetupPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-bold">Host a meetup</h1>
      <p className="mb-6 mt-1 text-bark/70">Keep it small: cats are happier with a few new faces at a time.</p>
      <Suspense fallback={<div className="card h-96 animate-pulse bg-bark/5" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/join");
  await connection(); // nowLocal() reads the clock, so render per request
  return <MeetupForm defaultCity={owner.city} minStart={nowLocal()} />;
}
