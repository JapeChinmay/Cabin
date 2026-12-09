"use client";

import { CalendarDays, MapPin, SearchAlert, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CreateArc } from "./CreateArc";

/*
 * The phone tab bar for members: the four places people go most, with "Create" in the
 * middle where the thumb rests. Hidden from 768px up, where the header has room for links.
 */

type Tab = { href: string; label: string; icon: ReactNode; badge?: number };

const ICON = { className: "h-6 w-6", strokeWidth: 1.8, "aria-hidden": true } as const;

const TABS: Tab[] = [
  { href: "/meetups", label: "Meetups", icon: <CalendarDays {...ICON} /> },
  { href: "/lost", label: "Lost cats", icon: <SearchAlert {...ICON} /> },
  { href: "/nearby", label: "Nearby", icon: <MapPin {...ICON} /> },
  { href: "/friends", label: "Friends", icon: <UsersRound {...ICON} /> },
];

export function TabBar({ friendRequests }: { friendRequests: number }) {
  const tabs = TABS.map((t) => (t.href === "/friends" ? { ...t, badge: friendRequests } : t));
  const [left, right] = [tabs.slice(0, 2), tabs.slice(2)];
  return (
    <>
      {/* Keeps the footer clear of the bar. */}
      <div aria-hidden className="h-[calc(4.25rem+env(safe-area-inset-bottom))] md:hidden" />
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      >
        <div className="mx-auto grid h-[4.25rem] max-w-md grid-cols-5 items-stretch px-2">
          {left.map((t) => (
            <TabLink key={t.href} tab={t} />
          ))}
          <CreateArc />
          {right.map((t) => (
            <TabLink key={t.href} tab={t} />
          ))}
        </div>
      </nav>
    </>
  );
}

/** The path is only known at request time, so the plain tab is prerendered and the highlight streams in. */
function TabLink({ tab }: { tab: Tab }) {
  return (
    <Suspense fallback={<TabView tab={tab} active={false} />}>
      <ActiveTab tab={tab} />
    </Suspense>
  );
}

function ActiveTab({ tab }: { tab: Tab }) {
  const path = usePathname();
  return <TabView tab={tab} active={path === tab.href || path.startsWith(`${tab.href}/`)} />;
}

function TabView({ tab, active }: { tab: Tab; active: boolean }) {
  return (
    <Link
      href={tab.href}
      aria-current={active ? "page" : undefined}
      className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors duration-200 ${
        active ? "text-primary" : "text-muted active:text-ink"
      }`}
    >
      <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${active ? "bg-primary-soft" : ""}`}>
        {tab.icon}
        {!!tab.badge && (
          <span
            className="absolute right-2 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white ring-2 ring-canvas"
            aria-label={`${tab.badge} friend request${tab.badge === 1 ? "" : "s"}`}
          >
            {tab.badge}
          </span>
        )}
      </span>
      {tab.label}
    </Link>
  );
}
