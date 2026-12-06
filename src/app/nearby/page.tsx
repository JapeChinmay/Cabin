import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FriendButton } from "@/components/FriendButton";
import { getCurrentOwner, getFriendStatuses, getNearbyOwners, getOwnerLocation, NEARBY_KM } from "@/lib/data";
import { describeDistance } from "@/lib/geo";

export const metadata: Metadata = { title: "Cat people nearby" };

export default function NearbyPage() {
  return (
    <div className="space-y-6">
      <header className="animate-fade-up">
        <p className="eyebrow">Within {NEARBY_KM} km</p>
        <h1 className="text-4xl font-extrabold">Cat people nearby</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Owners near you who chose to be found. Distances are rounded, and nobody&apos;s home is ever shown.
        </p>
      </header>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <NearbyList />
      </Suspense>
    </div>
  );
}

async function NearbyList() {
  const me = await getCurrentOwner();
  if (!me) redirect("/signin");
  const here = await getOwnerLocation(me.id);

  // Only people who share their own rough location can see others: no lurking.
  if (!here || !me.discoverable) {
    return (
      <div className="card flex animate-pop flex-col items-center gap-3 border-2 border-dashed border-primary/30 p-10 text-center">
        <span className="text-5xl animate-float">🗺️</span>
        <h2 className="text-2xl font-bold">Show up on the map first</h2>
        <p className="max-w-md text-sm text-muted">
          Set your neighbourhood and turn on &ldquo;Let nearby cat people find me&rdquo;. It&apos;s only fair: you see
          others when they can see you.
        </p>
        <Link href="/me#location" className="btn">
          Set my neighbourhood
        </Link>
      </div>
    );
  }

  const [people, statuses] = await Promise.all([getNearbyOwners(me.id, here), getFriendStatuses(me.id)]);
  if (people.length === 0) {
    return (
      <p className="card text-center text-muted">
        Nobody nearby yet. Invite a cat friend, the more the meowier! 😺
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {people.map((p, i) => (
        <li key={p.id} className="card card-hover animate-fade-up space-y-3" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lavender font-display text-xl font-bold text-white">
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <Link href={`/owners/${p.id}`} className="font-display text-lg font-bold hover:text-primary">
                {p.name}
              </Link>
              <p className="text-sm text-muted">
                📏 {describeDistance(p.distance_km)}
                {p.city ? ` · ${p.city}` : ""}
              </p>
            </div>
          </div>
          {p.cats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {p.cats.map((c) => (
                <span key={c} className="chip">
                  🐱 {c}
                </span>
              ))}
            </div>
          )}
          <FriendButton ownerId={p.id} status={statuses.get(p.id) ?? "none"} compact />
        </li>
      ))}
    </ul>
  );
}
