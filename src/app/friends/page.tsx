import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/EmptyState";
import { FriendSuggestions } from "@/components/friends/FriendSuggestions";
import { PersonRow } from "@/components/friends/PersonRow";
import { getCommonGrounds, getCurrentOwner, getFriendLists, getFriendSuggestions } from "@/lib/data";

export const metadata: Metadata = { title: "Friends" };

/** Friend requests you've received, and people to add. Your friends themselves live on your profile (/me?tab=friends). */
export default function FriendsPage() {
  return (
    <div className="space-y-8">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your cat crew</p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">Friends</h1>
          <p className="mt-1 max-w-2xl text-muted">Requests waiting for you, and people you&apos;ve met at meetups.</p>
        </div>
        <Link href="/me?tab=friends" className="btn-quiet">
          Your friends →
        </Link>
      </header>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Lists />
      </Suspense>
    </div>
  );
}

async function Lists() {
  const me = await getCurrentOwner();
  if (!me) redirect("/signin");
  const [{ received }, suggestions] = await Promise.all([getFriendLists(me.id), getFriendSuggestions(me.id)]);
  const grounds = await getCommonGrounds(
    me.id,
    received.map((p) => p.id),
  );

  if (!received.length && !suggestions.length) {
    return (
      <EmptyState
        icon="🤝"
        title="All caught up"
        heading="h2"
        action={{ href: "/meetups", label: "Browse meetups" }}
        secondary={{ href: "/nearby", label: "Find cat people nearby" }}
      >
        No requests waiting. Go to a meetup, and the people you meet there will show up here afterwards.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-10">
      {received.length > 0 && (
        <section className="animate-pop space-y-3">
          <h2 className="text-2xl font-bold">Friend requests 💌</h2>
          <ul className="space-y-2">
            {received.map((p) => (
              <PersonRow key={p.id} person={p} status="received" ground={grounds.get(p.id)} />
            ))}
          </ul>
        </section>
      )}

      <FriendSuggestions suggestions={suggestions} />
    </div>
  );
}
