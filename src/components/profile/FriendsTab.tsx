import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { MeetupCard } from "@/components/MeetupCard";
import { PersonRow } from "@/components/friends/PersonRow";
import { getCommonGrounds, getFriendLists, getFriendsMeetups } from "@/lib/data";

/** The Friends tab on your own profile: who you're friends with, where they're going, and requests you sent. */
export async function FriendsTab({ ownerId }: { ownerId: number }) {
  const [{ friends, sent }, meetups] = await Promise.all([getFriendLists(ownerId), getFriendsMeetups(ownerId)]);
  const grounds = await getCommonGrounds(
    ownerId,
    sent.map((p) => p.id),
  );

  return (
    <div className="space-y-12">
      <section aria-labelledby="friends-heading">
        <div className="section-head">
          <h2 id="friends-heading" className="section-title">
            Your friends{friends.length > 0 && <span className="ml-2 text-base font-semibold text-muted"><span className="sr-only">, </span>{friends.length}</span>}
          </h2>
          <Link href="/friends" className="btn-quiet">
            Requests &amp; suggestions →
          </Link>
        </div>
        {friends.length === 0 ? (
          <EmptyState
            icon="🤝"
            title="No friends yet"
            heading="h3"
            compact
            action={{ href: "/friends", label: "See who you've met" }}
            secondary={{ href: "/nearby", label: "Find cat people nearby" }}
          >
            Friends see each other&apos;s cats and meetups first. People you meet at meetups show up on the Friends page.
          </EmptyState>
        ) : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {friends.map((p) => (
              <PersonRow key={p.id} person={p} status="friends" />
            ))}
          </ul>
        )}
      </section>

      {meetups.length > 0 && (
        <section aria-labelledby="friends-meetups-heading">
          <div className="section-head">
            <h2 id="friends-meetups-heading" className="section-title">
              Where your friends are going
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {meetups.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        </section>
      )}

      {sent.length > 0 && (
        <section aria-labelledby="sent-heading" className="space-y-3">
          <h2 id="sent-heading" className="text-lg font-bold text-muted">
            Requests you sent
          </h2>
          <ul className="space-y-2">
            {sent.map((p) => (
              <PersonRow key={p.id} person={p} status="sent" ground={grounds.get(p.id)} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
