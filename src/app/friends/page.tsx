import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { FriendButton } from "@/components/FriendButton";
import { MeetupCard } from "@/components/MeetupCard";
import { getCurrentOwner, getFriendLists, getFriendsMeetups } from "@/lib/data";
import type { FriendEntry, FriendStatus } from "@/types";

export const metadata: Metadata = { title: "Friends" };

export default function FriendsPage() {
  return (
    <div className="space-y-8">
      <header className="animate-fade-up">
        <p className="eyebrow">Your cat crew</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Friends</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Friends can see which meetups each other are going to, so you can plan playdates together.
        </p>
      </header>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Lists />
      </Suspense>
    </div>
  );
}

function PersonRow({ person, status }: { person: FriendEntry; status: FriendStatus }) {
  return (
    <li className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lavender font-display text-lg font-bold text-white">
          {person.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <Link href={`/owners/${person.id}`} className="font-display font-bold hover:text-primary">
            {person.name}
          </Link>
          <p className="text-xs text-muted">
            {[person.city, person.cats.length ? `🐱 ${person.cats.join(", ")}` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <FriendButton ownerId={person.id} status={status} compact />
    </li>
  );
}

async function Lists() {
  const me = await getCurrentOwner();
  if (!me) redirect("/signin");
  const [{ friends, received, sent }, meetups] = await Promise.all([getFriendLists(me.id), getFriendsMeetups(me.id)]);

  return (
    <div className="space-y-10">
      {received.length > 0 && (
        <section className="animate-pop space-y-3">
          <h2 className="text-2xl font-bold">Friend requests 💌</h2>
          <ul className="space-y-2">
            {received.map((p) => (
              <PersonRow key={p.id} person={p} status="received" />
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Your friends</h2>
        {friends.length === 0 ? (
          <EmptyState
            icon="🤝"
            title="No friends yet"
            heading="h3"
            action={{ href: "/nearby", label: "Find cat people nearby" }}
            secondary={{ href: "/meetups", label: "Browse meetups" }}
          >
            Friends see each other&apos;s cats and meetups first. Say hi to someone nearby, or meet at a meetup.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {friends.map((p) => (
              <PersonRow key={p.id} person={p} status="friends" />
            ))}
          </ul>
        )}
      </section>

      {meetups.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-bold">Where your friends are going</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {meetups.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        </section>
      )}

      {sent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-muted">Requests you sent</h2>
          <ul className="space-y-2">
            {sent.map((p) => (
              <PersonRow key={p.id} person={p} status="sent" />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
