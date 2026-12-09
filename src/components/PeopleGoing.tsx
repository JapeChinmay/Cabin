"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { CatRef } from "@/types";
import { OwnerAvatar } from "./avatar/OwnerAvatar";

type Person = { id: number; name: string; cats: CatRef[] };
type Open = { id: number; top: number; left: number; arrow: number };

const BUBBLE_WIDTH = 288;
const list = new Intl.ListFormat("en-GB");

/**
 * Everyone going to a meetup. Tapping someone opens a bubble under them with the cats they're
 * bringing and a link to their profile. It closes on Escape, a tap elsewhere, or a second tap.
 */
export function PeopleGoing({
  people,
  hostId,
  viewerId,
  over,
}: {
  people: Person[];
  hostId: number;
  viewerId: number | null;
  /** Whether the meetup has happened, or was cancelled, which changes "is bringing". */
  over: "past" | "cancelled" | null;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const bubbleId = useId();

  useEffect(() => {
    if (!open) return;
    // Keep the bubble clear of the bars at the bottom of a phone screen (see its scroll margin).
    bubble.current?.scrollIntoView({ block: "nearest" });
    const close = () => setOpen(null);
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!bubble.current?.contains(target) && !(root.current?.contains(target) && target.closest("button"))) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      root.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]")?.focus();
      close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    // Its position is worked out when it opens, and names wrap differently at a new width.
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle(id: number, item: HTMLElement) {
    if (open?.id === id) return setOpen(null);
    // Centred under the person, but never past either edge of the list.
    const room = root.current!.clientWidth;
    const middle = item.offsetLeft + item.offsetWidth / 2;
    const left = Math.max(0, Math.min(middle - BUBBLE_WIDTH / 2, room - BUBBLE_WIDTH));
    setOpen({ id, left, top: item.offsetTop + item.offsetHeight + 10, arrow: middle - left });
  }

  return (
    <ul ref={root} className="relative mb-4 flex flex-wrap gap-x-3 gap-y-4" aria-label="People going">
      {people.map((p) => {
        const isMe = p.id === viewerId;
        const isOpen = open?.id === p.id;
        const verb = over === "past" ? "brought" : `${isMe ? (over ? "were" : "are") : over ? "was" : "is"} bringing`;
        return (
          <li key={p.id} className="w-20">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? bubbleId : undefined}
              onClick={(e) => toggle(p.id, e.currentTarget.parentElement!)}
              className="peek-host group flex w-full cursor-pointer flex-col items-center gap-1 rounded-2xl text-center"
            >
              <OwnerAvatar id={p.id} name={p.name} cats={p.cats} size="lg" />
              <span className="w-full truncate text-xs font-semibold group-hover:text-primary">
                {p.name}
                {p.id === hostId && <span className="sr-only">, host</span>}
              </span>
              <span className="w-full truncate text-[11px] text-muted">{p.cats.length === 1 ? p.cats[0].name : `${p.cats.length} cats`}</span>
            </button>
            {isOpen && (
              <div
                ref={bubble}
                id={bubbleId}
                className="absolute z-10 max-w-full animate-pop scroll-mb-40 rounded-2xl bg-ink p-4 text-sm text-white shadow-pop md:scroll-mb-6"
                style={{ width: BUBBLE_WIDTH, top: open.top, left: open.left, transformOrigin: `${open.arrow}px 0` }}
              >
                <span aria-hidden className="absolute -top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[3px] bg-ink" style={{ left: open.arrow }} />
                <p role="status" className="wrap-break-word">
                  {isMe ? "You" : p.name} {verb} <strong>{list.format(p.cats.map((c) => c.name))}</strong>.
                </p>
                <Link
                  href={`/owners/${p.id}`}
                  onClick={() => setOpen(null)}
                  className="mt-3 flex items-center justify-center gap-1 rounded-full bg-surface px-4 py-2 font-bold text-ink transition hover:text-primary"
                >
                  <span className="truncate">{isMe ? "View your profile" : `View ${p.name}`}</span>
                  <span aria-hidden>→</span>
                </Link>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
