import { CalendarHeart, HeartHandshake, Search, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { isEmptyGround } from "@/lib/friend-insights";
import type { CommonGround as Ground, SharedAlert, SharedMeetup } from "@/types";

const day = (stamp: string) => new Date(stamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function meetupLine(m: SharedMeetup, them: string) {
  const host =
    m.hosted_by === "me"
      ? m.past ? " (you hosted)" : " (you're hosting)"
      : m.hosted_by === "them"
        ? m.past ? ` (${them} hosted)` : ` (${them}'s hosting)`
        : "";
  return (
    <>
      {m.past ? "You were both at " : "You're both going to "}
      <Link href={`/meetups/${m.id}`} className="font-semibold text-ink hover:text-primary">
        {m.title}
      </Link>
      {host} · {day(m.starts_at)}
    </>
  );
}

const alertLink = (a: SharedAlert) => (
  <Link key={a.id} href={`/lost/${a.id}`} className="font-semibold text-ink hover:text-primary">
    {a.cat}
  </Link>
);

/** Joins links as "A, B and C". */
function joined(items: ReactNode[]) {
  return items.flatMap((item, i) => (i === 0 ? [item] : [i === items.length - 1 ? " and " : ", ", item]));
}

function Fact({ icon, tone, children }: { icon: ReactNode; tone: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone}`}>{icon}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

/**
 * "What you have in common" under a friend request: shared meetups, lost cats one helped the
 * other with (or both helped with), and friends in common. Renders nothing when there's nothing.
 */
export function CommonGround({ ground, them, incoming }: { ground: Ground; them: string; incoming: boolean }) {
  if (isEmptyGround(ground)) {
    return (
      <p className="text-xs text-muted">
        Nothing in common on Cabin yet.{incoming ? " Have a look at their profile before you decide." : ""}
      </p>
    );
  }
  const meetups = ground.meetups.slice(0, 2);
  const more = ground.meetups.length - meetups.length;
  const icon = "h-3.5 w-3.5";
  return (
    <div className="rounded-2xl bg-canvas p-3">
      <p className="label mb-2">What you have in common</p>
      <ul className="space-y-1.5 text-sm text-muted">
        {meetups.map((m) => (
          <Fact key={m.id} icon={<CalendarHeart className={icon} />} tone="bg-primary-soft text-primary-dark">
            {meetupLine(m, them)}
          </Fact>
        ))}
        {more > 0 && (
          <li className="pl-8 text-xs">
            and {more} more meetup{more === 1 ? "" : "s"} together
          </li>
        )}
        {ground.helpedMe.length > 0 && (
          <Fact icon={<HeartHandshake className={icon} />} tone="bg-good-soft text-good">
            {them} helped look for your {joined(ground.helpedMe.map(alertLink))} when {ground.helpedMe.length === 1 ? "it was" : "they were"}{" "}
            missing
          </Fact>
        )}
        {ground.helpedThem.length > 0 && (
          <Fact icon={<HeartHandshake className={icon} />} tone="bg-good-soft text-good">
            You helped look for {them}&apos;s {joined(ground.helpedThem.map(alertLink))}
          </Fact>
        )}
        {ground.helpedTogether.length > 0 && (
          <Fact icon={<Search className={icon} />} tone="bg-caution-soft text-caution">
            You both looked out for {joined(ground.helpedTogether.map((a) => <span key={a.id}>{a.owner}&apos;s {alertLink(a)}</span>))}
          </Fact>
        )}
        {ground.mutualFriends.length > 0 && (
          <Fact icon={<Users className={icon} />} tone="bg-lavender-soft text-lavender">
            {ground.mutualFriends.length === 1 ? "1 friend" : `${ground.mutualFriends.length} friends`} in common:{" "}
            {joined(
              ground.mutualFriends.slice(0, 3).map((f) => (
                <Link key={f.id} href={`/owners/${f.id}`} className="font-semibold text-ink hover:text-primary">
                  {f.name}
                </Link>
              )),
            )}
            {ground.mutualFriends.length > 3 ? ` and ${ground.mutualFriends.length - 3} more` : ""}
          </Fact>
        )}
      </ul>
    </div>
  );
}
