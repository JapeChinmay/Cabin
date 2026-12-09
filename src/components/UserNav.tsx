import Link from "next/link";
import { countFriendRequests, getCurrentOwner } from "@/lib/data";
import { signOutAction } from "@/lib/actions";
import { AccountMenu } from "./AccountMenu";
import { NavLink } from "./NavLink";
import { SearchPanel } from "./search/SearchPanel";
import { TabBar } from "./TabBar";

/**
 * The header links. Members get every section from 768px up; on phones their sections live
 * in the bottom tab bar instead, so the header keeps just the logo and the account menu.
 */
export async function MainNav() {
  const owner = await getCurrentOwner();
  if (!owner) {
    return (
      <nav aria-label="Main" className="flex min-w-0 items-center gap-1">
        <NavLink href="/meetups">Meetups</NavLink>
        <NavLink href="/guide" className="hidden sm:inline-flex">
          Cat care
        </NavLink>
      </nav>
    );
  }
  const requests = await countFriendRequests(owner.id);
  return (
    <nav aria-label="Main" className="hidden min-w-0 items-center gap-1 md:flex">
      <NavLink href="/meetups">Meetups</NavLink>
      <NavLink href="/lost">Lost cats</NavLink>
      <NavLink href="/nearby">Nearby</NavLink>
      <NavLink
        href="/friends"
        badge={
          requests > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 animate-pop items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white ring-2 ring-canvas"
              aria-label={`${requests} friend request${requests === 1 ? "" : "s"}`}
            >
              {requests}
            </span>
          )
        }
      >
        Friends
      </NavLink>
      <NavLink href="/guide">Cat care</NavLink>
    </nav>
  );
}

/** Search in the header. Members can also find people and lost cats. */
export async function HeaderSearch() {
  return <SearchPanel signedIn={!!(await getCurrentOwner())} />;
}

/** The phone tab bar, for members only. */
export async function MobileTabBar() {
  const owner = await getCurrentOwner();
  if (!owner) return null;
  return <TabBar friendRequests={await countFriendRequests(owner.id)} />;
}

/** The right side of the header: the account menu, or sign-in links when signed out. */
export async function UserNav() {
  const owner = await getCurrentOwner();
  if (!owner) {
    return (
      <div className="flex items-center gap-1">
        <NavLink href="/signin">Sign in</NavLink>
        <Link href="/join" className="btn btn-sm">
          Join Cabin
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Link href="/meetups/new" className="btn btn-sm hidden lg:inline-flex">
        Host a meetup
      </Link>
      <AccountMenu name={owner.name} avatarUrl={owner.avatar_url} ownerId={owner.id} isAdmin={owner.is_admin} signOut={signOutAction} />
    </div>
  );
}
