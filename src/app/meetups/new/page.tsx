import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { MeetupForm } from "@/components/forms";
import { getCurrentOwner, getOwnerLocation, nowLocal } from "@/lib/data";

export const metadata: Metadata = { title: "Host a meetup" };

export default function NewMeetupPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Host a meetup</h1>
      <p className="mb-6 mt-1 text-muted">Keep it small: cats are happier with a few new faces at a time.</p>
      <Suspense fallback={<div className="skeleton h-96" />}>
        <Form />
      </Suspense>
    </div>
  );
}

async function Form() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  if (!owner.email_verified_at) redirect("/me?verify=1"); // hosting needs a confirmed email
  await connection(); // nowLocal() reads the clock, so render per request
  const near = await getOwnerLocation(owner.id);
  return <MeetupForm defaultCity={owner.city} minStart={nowLocal()} near={near} />;
}
