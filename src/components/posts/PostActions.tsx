"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { deleteLostPostAction, setLostPostLikeAction } from "@/lib/post-actions";
import { compactCount } from "@/lib/posts";
import { ReportButton } from "../ReportButton";
import { HeartIcon, MoreIcon, ReplyIcon, ShareIcon } from "./icons";

/**
 * Makes the whole post open its permalink when clicked, like a timeline, without nesting
 * links: clicks on links, buttons, forms or while selecting text are left alone.
 * Keyboard users reach the permalink through the timestamp link.
 */
export function ClickablePost({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <article
      className={className}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("a, button, form, input, textarea, select, label, summary, [data-no-open]")) return;
        if (window.getSelection()?.toString()) return;
        if (e.metaKey || e.ctrlKey) window.open(href, "_blank", "noopener");
        else router.push(href);
      }}
    >
      {children}
    </article>
  );
}

/** Reply count, linking to the conversation. */
export function ReplyLink({ href, count, label }: { href: string; count: number; label: string }) {
  return (
    <Link
      href={href}
      aria-label={`${count} ${count === 1 ? "reply" : "replies"}. ${label}`}
      className="group -ml-2 inline-flex items-center gap-1 text-[13px] text-muted transition hover:text-lavender"
    >
      <span className="rounded-full p-2 transition group-hover:bg-lavender-soft">
        <ReplyIcon />
      </span>
      {count > 0 && <span className="tabular-nums">{compactCount(count)}</span>}
    </Link>
  );
}

/**
 * Optimistic like: the heart fills at once and the server catches up. Only the reply to the
 * newest tap is applied, so fast double taps can't leave it in the wrong state.
 */
export function LikeButton({ postId, liked, count, disabled = false }: { postId: number; liked: boolean; count: number; disabled?: boolean }) {
  const [state, setState] = useState({ liked, count });
  const [bump, setBump] = useState(0);
  const [, startTransition] = useTransition();
  const seq = useRef(0);

  const toggle = () => {
    const next = !state.liked;
    const before = state;
    const mine = ++seq.current;
    setState({ liked: next, count: Math.max(0, state.count + (next ? 1 : -1)) });
    if (next) setBump((b) => b + 1);
    startTransition(async () => {
      const result = await setLostPostLikeAction(postId, next);
      if (mine !== seq.current) return;
      if ("error" in result) setState(before);
      else setState(result);
    });
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={state.liked}
      aria-label={`${state.liked ? "Unlike" : "Like"}. ${state.count} ${state.count === 1 ? "like" : "likes"}`}
      className={`group inline-flex items-center gap-1 text-[13px] transition disabled:opacity-40 ${state.liked ? "text-[#e0245e]" : "text-muted hover:text-[#e0245e]"}`}
    >
      <span key={bump} className={`rounded-full p-2 transition group-hover:bg-[#fde3ec] ${bump && state.liked ? "animate-pop" : ""}`}>
        <HeartIcon filled={state.liked} />
      </span>
      {state.count > 0 && <span className="tabular-nums">{compactCount(state.count)}</span>}
    </button>
  );
}

/** Share sheet on phones, copy link elsewhere. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Cancelled, or not allowed: fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      aria-label={copied ? "Link copied" : "Share post"}
      className="group relative inline-flex items-center text-[13px] text-muted transition hover:text-primary"
    >
      <span className="rounded-full p-2 transition group-hover:bg-primary-soft">
        <ShareIcon />
      </span>
      <span
        role="status"
        className={`pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white transition ${copied ? "opacity-100" : "opacity-0"}`}
      >
        {copied ? "Link copied" : ""}
      </span>
    </button>
  );
}

/** The "⋯" menu: delete your own post, or report someone else's. */
export function PostMenu({ postId, mine }: { postId: number; mine: boolean }) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [pending, startTransition] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) {
        setOpen(false);
        setReporting(false);
      }
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative" data-no-open>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        className="-mr-2 -mt-1 rounded-full p-2 text-muted transition hover:bg-primary-soft hover:text-primary"
      >
        <MoreIcon />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-9 z-30 w-72 animate-pop overflow-hidden rounded-2xl bg-surface p-1 shadow-lift ring-1 ring-line">
          {mine ? (
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Delete this post? This can't be undone.")) return;
                startTransition(async () => {
                  await deleteLostPostAction(postId);
                  setOpen(false);
                });
              }}
              className="w-full rounded-xl px-4 py-3 text-left text-sm font-bold text-[#d0312d] transition hover:bg-[#fdecec]"
            >
              {pending ? "Deleting…" : "🗑️ Delete post"}
            </button>
          ) : reporting ? (
            <div className="p-1">
              <ReportButton targetType="lost_post" targetId={postId} label="Report post" startOpen />
            </div>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => setReporting(true)}
              className="w-full rounded-xl px-4 py-3 text-left text-sm font-bold transition hover:bg-canvas"
            >
              🚩 Report post
            </button>
          )}
        </div>
      )}
    </div>
  );
}
