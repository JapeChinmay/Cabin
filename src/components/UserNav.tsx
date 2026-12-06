import Link from "next/link";
import { getCurrentOwner } from "@/lib/data";
import { signOutAction } from "@/lib/actions";

export async function UserNav() {
  const owner = await getCurrentOwner();
  if (!owner) {
    return (
      <div className="flex items-center gap-4">
        <Link href="/signin" className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-primary-soft hover:text-primary">
          Sign in
        </Link>
        <Link href="/join" className="btn">
          Join Cabin
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4">
      <Link href="/meetups/new" className="btn-ghost hidden py-1.5 sm:inline-flex">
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
