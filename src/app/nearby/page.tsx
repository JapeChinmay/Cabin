import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OwnerAvatar } from "@/components/avatar/OwnerAvatar";
import { CatAvatar } from "@/components/CatGlyph";
import { EmptyState } from "@/components/EmptyState";
import { FriendButton } from "@/components/FriendButton";
import { getCurrentOwner, getFriendStatuses, getNearbyOwners, getOwnerLocation, NEARBY_KM } from "@/lib/data";
import { describeDistance } from "@/lib/geo";

export const metadata: Metadata = { title: "Cat people nearby" };

export default function NearbyPage() {
  return (
    <div className="space-y-6">
      <header className="animate-fade-up">
        <p className="eyebrow">Within {NEARBY_KM} km</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Cat people nearby</h1>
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
      <EmptyState icon="🗺️" title="Show up on the map first" action={{ href: "/me?tab=settings#location", label: "Set my neighbourhood" }}>
        Set your neighbourhood and turn on &ldquo;Let nearby cat people find me&rdquo;. It&apos;s only fair: you see others when they can see
        you.
      </EmptyState>
    );
  }

  const [people, statuses] = await Promise.all([getNearbyOwners(me.id, here), getFriendStatuses(me.id)]);
  if (people.length === 0) {
    return (
      <EmptyState icon="😺" title="Nobody nearby yet" action={{ href: "/meetups/new", label: "Host a meetup" }}>
        You&apos;re one of the first here. Invite a cat friend, or host a meetup so neighbours have a reason to join. The more the meowier!
      </EmptyState>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {people.map((p, i) => (
        <li key={p.id} className="card card-hover peek-host animate-fade-up space-y-3" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="flex items-end gap-3">
            <OwnerAvatar id={p.id} name={p.name} cats={p.cats} size="lg" />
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
                <span key={c.id} className="chip gap-1.5 pl-1">
                  <CatAvatar id={c.id} size="xs" />
                  {c.name}
                  {c.missing && <span className="font-bold text-caution">· missing</span>}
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
