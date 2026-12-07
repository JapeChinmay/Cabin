import Link from "next/link";
import { countFriendRequests, getCurrentOwner } from "@/lib/data";
import { signOutAction } from "@/lib/actions";

const navLink =
  "relative rounded-full px-2.5 py-1.5 sm:px-3 text-sm font-semibold text-muted transition hover:bg-primary-soft hover:text-primary";

export async function UserNav() {
  const owner = await getCurrentOwner();
  if (!owner) {
    return (
      <div className="flex items-center gap-4">
        <Link href="/signin" className={navLink}>
          Sign in
        </Link>
        <Link href="/join" className="btn">
          Join Cabin
        </Link>
      </div>
    );
  }
  const requests = await countFriendRequests(owner.id);
  return (
    <div className="flex items-center gap-1 sm:gap-3">
      <Link href="/nearby" className={navLink}>
        Nearby
      </Link>
      <Link href="/lost" className={navLink}>
        Lost cats
      </Link>
      <Link href="/friends" className={navLink}>
        Friends
        {requests > 0 && (
          <span
            className="absolute -right-1 -top-1 flex h-5 min-w-5 animate-pop items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-white"
            aria-label={`${requests} friend request${requests === 1 ? "" : "s"}`}
          >
            {requests}
          </span>
        )}
      </Link>
      {owner.is_admin && (
        <Link href="/admin" className={navLink}>
          Moderation
        </Link>
      )}
      <Link href="/meetups/new" className="btn-ghost hidden py-1.5 lg:inline-flex">
        Host a meetup
      </Link>
      <Link href="/me" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold transition hover:bg-primary-soft hover:text-primary">
        {owner.avatar_url && (
          // eslint-disable-next-line @next/next/no-img-element -- small external avatar
          <img src={owner.avatar_url} alt="" className="h-6 w-6 rounded-full border border-line" referrerPolicy="no-referrer" />
        )}
        {owner.name}
      </Link>
      <form action={signOutAction}>
        <button className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-line hover:text-ink">Sign out</button>
      </form>
    </div>
  );
}
