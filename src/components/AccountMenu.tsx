"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

type Props = { name: string; avatarUrl: string | null; ownerId: number; isAdmin: boolean; signOut: () => Promise<void> };

/**
 * The signed-in person's menu: their pages and sign out.
 * Closes on Escape (returning focus to the button), on a click outside, and after choosing.
 */
export function AccountMenu({ name, avatarUrl, ownerId, isAdmin, signOut }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Account menu for ${name}`}
        className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-2 text-sm font-semibold transition duration-200 lg:pr-3 ${
          open ? "border-ink/15 bg-surface shadow-soft" : "border-transparent hover:border-line hover:bg-surface"
        }`}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small external avatar
          <img src={avatarUrl} alt="" className="h-7 w-7 rounded-full border border-line" referrerPolicy="no-referrer" />
        ) : (
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-lavender text-xs font-bold text-white">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="hidden max-w-32 truncate lg:inline">{name}</span>
        <svg aria-hidden viewBox="0 0 16 16" className={`h-3.5 w-3.5 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={menuId} className="menu">
          <Link href="/me" onClick={close} className="menu-item">
            🏡 My cabin
          </Link>
          <Link href="/me?tab=activity" onClick={close} className="menu-item">
            💬 My activity
          </Link>
          <Link href={`/owners/${ownerId}`} onClick={close} className="menu-item">
            👤 Public profile
          </Link>
          <Link href="/meetups/new" onClick={close} className="menu-item hidden md:flex lg:hidden">
            ➕ Host a meetup
          </Link>
          <Link href="/guide" onClick={close} className="menu-item md:hidden">
            📖 Cat care guide
          </Link>
          {isAdmin && (
            <Link href="/admin" onClick={close} className="menu-item">
              ⚖️ Moderation
            </Link>
          )}
          <Link href="/me?tab=settings" onClick={close} className="menu-item">
            ⚙️ Settings
          </Link>
          <div className="my-1.5 border-t border-line" />
          <form action={signOut}>
            <button className="menu-item text-muted hover:text-ink">Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
