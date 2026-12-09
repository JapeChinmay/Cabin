"use client";

import { Cat, PawPrint, Plus, Siren } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/*
 * The tab bar's create button. Tapping + fans three actions out above it in an arc, over a
 * soft coral tint, and the + turns into ×. Close with ×, a tap on the tint, a swipe down,
 * or Escape (which puts focus back on the button). With reduced motion the actions only fade.
 */

/** Where each action sits, from the centre of the + button. An arc that clears the tab bar. */
const ACTIONS = [
  { href: "/meetups/new", label: "Meetup", name: "Host a meetup", Icon: PawPrint, tone: "text-primary", x: -86, y: -72 },
  { href: "/lost/new", label: "Missing cat", name: "Report a missing cat", Icon: Siren, tone: "text-caution", x: 0, y: -122 },
  { href: "/cats/new", label: "Add cat", name: "Add a cat", Icon: Cat, tone: "text-lavender", x: 86, y: -72 },
] as const;

const subscribeNever = () => () => {};

export function CreateArc() {
  // The tint is portalled to <body>: inside the blurred tab bar a fixed element would only cover the bar.
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const swipeFrom = useRef<number | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    first.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="relative flex items-center justify-center">
      {/* The tint behind: covers the page, under the tab bar (z-30). */}
      {mounted &&
        createPortal(
          <div
            aria-hidden
            onPointerUp={close}
            className={`fixed inset-0 z-[29] bg-linear-to-t from-primary/30 via-lavender/15 to-canvas/10 backdrop-blur-[2px] transition-opacity duration-300 ease-(--ease-out) md:hidden ${
              open ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          />,
          document.body,
        )}

      <div
        id={menuId}
        role="menu"
        aria-label="Create"
        inert={!open}
        className="pointer-events-none absolute left-1/2 top-1/2"
        onPointerDown={(e) => (swipeFrom.current = e.clientY)}
        onPointerUp={(e) => {
          if (swipeFrom.current !== null && e.clientY - swipeFrom.current > 40) close();
          swipeFrom.current = null;
        }}
      >
        {ACTIONS.map((a, i) => (
          <Link
            key={a.href}
            ref={i === 0 ? first : undefined}
            href={a.href}
            role="menuitem"
            aria-label={a.name}
            onClick={close}
            style={
              {
                "--x": `${a.x}px`,
                "--y": `${a.y}px`,
                // Out left to right; back in all at once.
                transitionDelay: open ? `${i * 45}ms` : "0ms",
              } as CSSProperties
            }
            className={`group absolute flex w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 transition-[translate,scale,opacity] ease-(--ease-spring) motion-reduce:transition-opacity ${
              open
                ? "pointer-events-auto translate-x-[calc(-50%+var(--x))] translate-y-[calc(-50%+var(--y))] scale-100 opacity-100 duration-300 motion-reduce:duration-200"
                : "scale-50 opacity-0 duration-200 motion-reduce:translate-x-[calc(-50%+var(--x))] motion-reduce:translate-y-[calc(-50%+var(--y))] motion-reduce:scale-100"
            }`}
          >
            <span
              className={`flex h-13 w-13 items-center justify-center rounded-full border border-line/70 bg-surface shadow-lift transition-transform duration-200 group-active:scale-95 ${a.tone}`}
            >
              <a.Icon aria-hidden className="h-6 w-6" strokeWidth={2} />
            </span>
            <span className="rounded-full bg-surface/95 px-2 py-0.5 text-[11px] font-bold text-ink shadow-soft">{a.label}</span>
          </Link>
        ))}
      </div>

      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? "Close create menu" : "Create"}
        onClick={() => setOpen((o) => !o)}
        className={`relative flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-[0_8px_18px_-8px_rgb(255_111_79/0.8)] transition duration-300 ease-(--ease-spring) active:scale-95 ${
          open ? "bg-ink" : "bg-primary"
        }`}
      >
        <Plus aria-hidden strokeWidth={2.4} className={`h-6 w-6 transition-transform duration-300 ease-(--ease-spring) ${open ? "rotate-45" : ""}`} />
      </button>
    </div>
  );
}
