import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MeetupCard } from "@/components/MeetupCard";
import { getCatsForOwner, getCurrentOwner, getMeetupsForOwner } from "@/lib/data";
import { TEMPERAMENT_EMOJI } from "@/lib/format";

export const metadata: Metadata = { title: "My Cabin" };

export default function MePage() {
  return (
    <Suspense fallback={<div className="card h-64 animate-pulse bg-bark/5" />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/join");
  const [cats, meetups] = await Promise.all([getCatsForOwner(owner.id), getMeetupsForOwner(owner.id)]);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold">Hi, {owner.name} 👋</h1>
        <p className="mt-1 text-bark/70">
          {owner.city}
          {owner.bio && ` · ${owner.bio}`}
        </p>
      </header>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Your cats</h2>
          <Link href="/cats/new" className="btn-ghost">
            + Add a cat
          </Link>
        </div>
        {cats.length === 0 ? (
          <p className="text-sm text-bark/60">No cats yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {cats.map((cat) => (
              <li key={cat.id} className="card">
                <p className="text-lg font-semibold">
                  {TEMPERAMENT_EMOJI[cat.temperament] ?? "🐱"} {cat.name}
                </p>
                <p className="text-xs text-bark/60">
                  {[cat.breed, cat.age_years != null && `${cat.age_years} yrs`, cat.temperament]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {cat.notes && <p className="mt-2 text-sm text-bark/75">{cat.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Your meetups</h2>
        {meetups.length === 0 ? (
          <p className="text-sm text-bark/60">
            You haven&apos;t hosted or joined any meetups yet.{" "}
            <Link href="/meetups" className="text-ember hover:underline">
              Browse meetups
            </Link>
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {meetups.map((m) => (
              <MeetupCard key={m.id} meetup={m} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
