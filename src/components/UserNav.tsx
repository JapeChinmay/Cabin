import Link from "next/link";
import { getCurrentOwner } from "@/lib/data";
import { leaveAction } from "@/lib/actions";

export async function UserNav() {
  const owner = await getCurrentOwner();
  if (!owner) {
    return (
      <Link href="/join" className="btn">
        Join Cabin
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <Link href="/meetups/new" className="btn-ghost hidden sm:inline-flex">
        Host a meetup
      </Link>
      <Link href="/me" className="text-sm font-medium hover:text-ember">
        {owner.name}
      </Link>
      <form action={leaveAction}>
        <button className="text-xs text-bark/60 hover:text-ember">Sign out</button>
      </form>
    </div>
  );
}
