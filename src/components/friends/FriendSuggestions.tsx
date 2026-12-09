import { CalendarCheck, Heart, Search, Users } from "lucide-react";
import Link from "next/link";
import { OwnerAvatar, shortCats } from "@/components/avatar/OwnerAvatar";
import { dismissSuggestionAction, sendFriendRequestAction } from "@/lib/actions";
import type { FriendSuggestion } from "@/types";

const day = (stamp: string) => new Date(stamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** One line on why this person is suggested: the latest meetup you were both at, plus how many more. */
function metLine(s: FriendSuggestion) {
  const [last, ...rest] = s.met;
  return (
    <>
      Met at{" "}
      <Link href={`/meetups/${last.id}`} className="font-semibold text-ink hover:text-primary">
        {last.title}
      </Link>{" "}
      · {day(last.starts_at)}
      {rest.length > 0 && ` · +${rest.length} more`}
    </>
  );
}

/** People the viewer met at finished meetups, each with a one-tap friend request or "Not now". */
export function FriendSuggestions({ suggestions }: { suggestions: FriendSuggestion[] }) {
  if (!suggestions.length) return null;
  return (
    <section className="space-y-3" aria-labelledby="suggestions-heading">
      <div>
        <h2 id="suggestions-heading" className="text-2xl font-bold">
          People you met at meetups
        </h2>
        <p className="text-sm text-muted">From meetups that are over. Add them while you still remember whose cat was whose.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {suggestions.map((s, i) => (
          <li key={s.id} className="card peek-host animate-fade-up flex flex-col gap-3 p-4" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="flex items-end gap-3">
              <OwnerAvatar id={s.id} name={s.name} cats={s.cats} size="lg" />
              <div className="min-w-0 pb-0.5">
                <Link href={`/owners/${s.id}`} className="font-display font-bold hover:text-primary">
                  {s.name}
                </Link>
                <p className="truncate text-xs text-muted">
                  {[s.city, s.cats.length ? `🐱 ${shortCats(s.cats)}` : null].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            <ul className="space-y-1 text-sm text-muted">
              <li className="flex items-start gap-2">
                <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                <span>{metLine(s)}</span>
              </li>
              {s.catsGotOn && (
                <li className="flex items-center gap-2">
                  <Heart className="h-4 w-4 shrink-0 text-primary" aria-hidden /> Your cats both loved it
                </li>
              )}
              {s.mutualFriends > 0 && (
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0 text-lavender" aria-hidden />
                  {s.mutualFriends === 1 ? "1 friend" : `${s.mutualFriends} friends`} in common
                </li>
              )}
              {s.helpedTogether > 0 && (
                <li className="flex items-center gap-2">
                  <Search className="h-4 w-4 shrink-0 text-caution" aria-hidden /> You both helped find a lost cat
                </li>
              )}
            </ul>
            <div className="mt-auto flex items-center gap-2">
              <form action={sendFriendRequestAction.bind(null, s.id)} className="flex-1">
                <button className="btn w-full py-2 text-sm">+ Add friend</button>
              </form>
              <form action={dismissSuggestionAction.bind(null, s.id)}>
                <button className="btn-quiet py-2 text-sm" aria-label={`Not now, hide ${s.name} from suggestions`}>
                  Not now
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
