"use client";

import { Command } from "cmdk";
import { ArrowRight, BookOpen, CalendarDays, CornerDownLeft, History, LoaderCircle, Search, Siren, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CatAvatar } from "@/components/CatGlyph";
import type { SearchHit, SearchKind, SearchResults } from "@/types";
import { DESTINATIONS, fold, matchDestinations, terms, type Destination } from "./destinations";

/*
 * Search for everything in Cabin, from the header: a field on wide screens, an icon on phones.
 * Opens with ⌘K / Ctrl+K or "/".
 *
 * Not a request per keystroke:
 * - nothing is sent until typing pauses for DEBOUNCE_MS, and never under 2 characters;
 * - a request still in flight is cancelled when a newer one starts;
 * - answers are kept for a minute, so deleting a letter or retyping costs nothing;
 * - once a query finds nothing, longer versions of it aren't sent either (more words or
 *   letters can only narrow the results);
 * - pages, actions and cat care topics are matched in the browser, so they show at once.
 */

const DEBOUNCE_MS = 250;
const MIN_CHARS = 2;
const CACHE_MS = 60_000;
const CACHE_SIZE = 40;
const RECENT_KEY = "cabin-recent-searches";
const MAX_RECENT = 6;

type Status = "idle" | "loading" | "done" | "error";

const GROUPS: { kind: SearchKind; heading: string }[] = [
  { kind: "meetup", heading: "Meetups" },
  { kind: "lost", heading: "Lost cats" },
  { kind: "cat", heading: "Cats" },
  { kind: "owner", heading: "People" },
];

function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

const subscribeNever = () => () => {};
const useIsMac = () =>
  useSyncExternalStore(
    subscribeNever,
    () => /Mac|iPhone|iPad/.test(navigator.userAgent),
    () => false,
  );

export function SearchPanel({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const isMac = useIsMac();
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<AbortController | null>(null);
  const cache = useRef(new Map<string, { at: number; data: SearchResults }>());
  const nothingFor = useRef<string[]>([]);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  const stopPending = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    inflight.current?.abort();
    inflight.current = null;
  };

  const reset = useCallback(() => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = null;
    setQuery("");
    setResults(null);
    setStatus("idle");
    setError("");
  }, []);

  const open = useCallback(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    // Reopened before the last close finished: start clean straight away.
    if (resetTimer.current) reset();
    setRecent(readRecent());
    d.showModal();
    document.documentElement.classList.add("overflow-hidden");
  }, [reset]);

  const close = useCallback(() => dialog.current?.close(), []);

  /**
   * Back to a clean slate when the panel closes, however it closed. The contents are kept
   * until the closing fade has finished, so the panel doesn't collapse while it fades out.
   */
  const onClosed = () => {
    stopPending();
    document.documentElement.classList.remove("overflow-hidden");
    resetTimer.current = setTimeout(reset, 240);
  };

  // ⌘K / Ctrl+K toggles; "/" opens unless you're typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) close();
        else open();
      } else if (e.key === "/" && !dialog.current?.open && !isTyping(e.target)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("overflow-hidden");
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, [open, close]);

  async function fetchResults(key: string) {
    const controller = new AbortController();
    inflight.current = controller;
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(key)}`, { signal: controller.signal });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Search isn't working right now. Please try again.");
        setStatus("error");
        return;
      }
      const data = (await res.json()) as SearchResults;
      cache.current.delete(key);
      cache.current.set(key, { at: Date.now(), data });
      if (cache.current.size > CACHE_SIZE) cache.current.delete(cache.current.keys().next().value!);
      if (data.total === 0) nothingFor.current = [key, ...nothingFor.current].slice(0, 20);
      setResults(data);
      setStatus("done");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError("You seem to be offline. Check your connection and try again.");
      setStatus("error");
    } finally {
      if (inflight.current === controller) inflight.current = null;
    }
  }

  function onQueryChange(value: string) {
    setQuery(value);
    setError("");
    stopPending();
    // The same words, folded: "Café  Mango" and "cafe mango" are one search.
    const key = terms(value).join(" ");
    if (key.replace(/ /g, "").length < MIN_CHARS) {
      setResults(null);
      setStatus("idle");
      return;
    }
    const cached = cache.current.get(key);
    if (cached && Date.now() - cached.at < CACHE_MS) {
      setResults(cached.data);
      setStatus("done");
      return;
    }
    if (nothingFor.current.some((none) => key.startsWith(none))) {
      setResults({ query: value, top: null, groups: { meetup: [], cat: [], owner: [], lost: [] }, total: 0 });
      setStatus("done");
      return;
    }
    // Keep showing the previous results while waiting, so the list doesn't flash.
    setStatus("loading");
    timer.current = setTimeout(() => void fetchResults(key), DEBOUNCE_MS);
  }

  function remember(q: string) {
    const clean = q.trim().replace(/\s+/g, " ").slice(0, 60);
    if (terms(clean).join("").length < MIN_CHARS) return;
    const next = [clean, ...readRecent().filter((r) => fold(r) !== fold(clean))].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  }

  function go(href: string, rememberQuery = true) {
    if (rememberQuery) remember(query);
    close();
    router.push(href);
  }

  function clearRecent() {
    localStorage.removeItem(RECENT_KEY);
    setRecent([]);
  }

  const typed = terms(query).join("");
  const searching = typed.length >= MIN_CHARS;
  const places = typed ? matchDestinations(query, signedIn, 6) : [];
  const actions = places.filter((d) => d.group === "action").slice(0, 3);
  const guide = places.filter((d) => d.group === "guide").slice(0, 3);
  const found = results?.total ?? 0;
  const nothing = searching && status === "done" && found === 0 && places.length === 0;
  const quick = DESTINATIONS.filter((d) => (signedIn ? ["host", "lost-new", "meetups", "settings"] : ["meetups", "join", "signin", "g-health"]).includes(d.id));

  const announce =
    status === "loading" ? "Searching…" : status === "error" ? error : searching && status === "done" ? `${found + places.length} results` : "";

  return (
    <>
      {/* Phones and tablets: an icon. Wide screens: a field that says what it does. */}
      <button type="button" onClick={open} aria-label="Search Cabin" aria-haspopup="dialog" className="icon-btn lg:hidden">
        <Search aria-hidden className="h-5 w-5" strokeWidth={2} />
      </button>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="group hidden h-9 w-56 items-center gap-2 rounded-full border border-line bg-surface/70 pl-3 pr-1.5 text-sm text-muted transition duration-200 ease-(--ease-out) hover:border-ink/15 hover:bg-surface hover:text-ink lg:flex xl:w-64"
      >
        <Search aria-hidden className="h-4 w-4" strokeWidth={2} />
        <span className="flex-1 text-left">Search Cabin…</span>
        <kbd className="kbd">{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </button>

      <dialog ref={dialog} aria-label="Search Cabin" className="search-dialog" onClose={onClosed} onClick={(e) => e.target === e.currentTarget && close()}>
        <Command label="Search Cabin" shouldFilter={false} loop className="flex max-h-[inherit] flex-col">
          <div className="flex items-center gap-2 border-b border-line px-4">
            <Search aria-hidden className="h-5 w-5 shrink-0 text-muted" strokeWidth={2} />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={onQueryChange}
              maxLength={60}
              placeholder={signedIn ? "Search meetups, cats, people…" : "Search meetups and cats…"}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
              onKeyDown={(e) => {
                // Enter with nothing highlighted (nothing found yet): open the full results page.
                if (e.key === "Enter" && searching && !document.querySelector(".search-dialog [cmdk-item][data-selected='true']")) {
                  e.preventDefault();
                  go(`/search?q=${encodeURIComponent(query.trim())}`);
                }
              }}
            />
            {status === "loading" && <LoaderCircle aria-hidden className="h-4 w-4 shrink-0 animate-spin text-muted motion-reduce:animate-none" />}
            {query && (
              <button type="button" onClick={() => onQueryChange("")} aria-label="Clear search" className="icon-btn h-8 w-8">
                <X aria-hidden className="h-4 w-4" />
              </button>
            )}
            <button type="button" onClick={close} className="shrink-0 text-sm font-semibold text-primary sm:hidden">
              Cancel
            </button>
            <kbd className="kbd hidden sm:inline-flex">esc</kbd>
          </div>

          <p aria-live="polite" className="sr-only">
            {announce}
          </p>

          <Command.List className="search-list min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {!searching && !typed && (
              <>
                {recent.length > 0 && (
                  <Command.Group
                    heading={
                      <span className="flex items-center justify-between">
                        Recent
                        <button type="button" onClick={clearRecent} className="normal-case tracking-normal text-primary hover:underline">
                          Clear
                        </button>
                      </span>
                    }
                  >
                    {recent.map((r) => (
                      <Row key={`recent-${r}`} value={`recent:${r}`} onSelect={() => onQueryChange(r)} icon={<History className="h-4 w-4" />} title={r} />
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Go to">
                  {quick.map((d) => (
                    <DestinationRow key={d.id} d={d} query="" onSelect={() => go(d.href, false)} />
                  ))}
                </Command.Group>
              </>
            )}

            {results?.top && searching && (
              <Command.Group heading="Top result">
                <HitRow hit={results.top} query={query} onSelect={() => go(results.top!.href)} top />
              </Command.Group>
            )}
            {searching &&
              results &&
              GROUPS.map(
                (g) =>
                  results.groups[g.kind].length > 0 && (
                    <Command.Group key={g.kind} heading={g.heading}>
                      {results.groups[g.kind].map((hit) => (
                        <HitRow key={`${hit.kind}-${hit.id}`} hit={hit} query={query} onSelect={() => go(hit.href)} />
                      ))}
                    </Command.Group>
                  ),
              )}
            {actions.length > 0 && (
              <Command.Group heading="Pages">
                {actions.map((d) => (
                  <DestinationRow key={d.id} d={d} query={query} onSelect={() => go(d.href)} />
                ))}
              </Command.Group>
            )}
            {guide.length > 0 && (
              <Command.Group heading="Cat care guide">
                {guide.map((d) => (
                  <DestinationRow key={d.id} d={d} query={query} onSelect={() => go(d.href)} />
                ))}
              </Command.Group>
            )}

            {nothing && (
              <div className="px-4 py-10 text-center">
                <p className="font-semibold">No results for &ldquo;{query.trim()}&rdquo;</p>
                <p className="mt-1 text-sm text-muted">Check the spelling, or try a cat&apos;s name, a city or a meetup.</p>
              </div>
            )}
            {status === "error" && <p className="px-4 py-6 text-center text-sm text-caution">{error}</p>}

            {searching && found > 0 && (
              <Command.Group>
                <Row
                  value="see-all"
                  onSelect={() => go(`/search?q=${encodeURIComponent(query.trim())}`)}
                  icon={<ArrowRight className="h-4 w-4" />}
                  title={`See all results for “${query.trim()}”`}
                  className="text-primary"
                />
              </Command.Group>
            )}
          </Command.List>

          <div className="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-muted sm:flex">
            <span className="flex items-center gap-1.5">
              <kbd className="kbd">↑</kbd>
              <kbd className="kbd">↓</kbd> to move
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="kbd">
                <CornerDownLeft aria-hidden className="h-3 w-3" />
              </kbd>
              to open
            </span>
            <span className="ml-auto">{signedIn ? "Lost cats and people are only shown to members." : "Sign in to search people and lost cats too."}</span>
          </div>
        </Command>
      </dialog>
    </>
  );
}

/** The part of each word that matches what was typed, in bold coral. */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = terms(query);
  if (!words.length) return <>{text}</>;
  return (
    <>
      {text.split(/(\s+)/).map((part, i) => {
        const folded = fold(part);
        const hit = words.filter((w) => folded.startsWith(w)).sort((a, b) => b.length - a.length)[0];
        return hit ? (
          <span key={i}>
            <mark className="bg-transparent font-bold text-primary">{part.slice(0, hit.length)}</mark>
            {part.slice(hit.length)}
          </span>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

function Row({
  value,
  onSelect,
  icon,
  title,
  detail,
  tag,
  className = "",
}: {
  value: string;
  onSelect: () => void;
  icon: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  tag?: string;
  className?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150 data-[selected=true]:bg-primary-soft/70 ${className}`}
    >
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-canvas text-muted">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
      </span>
      {tag && <span className="chip shrink-0">{tag}</span>}
    </Command.Item>
  );
}

const KIND_TAG: Record<SearchKind, string> = { meetup: "Meetup", cat: "Cat", owner: "Person", lost: "Lost cat" };

function HitRow({ hit, query, onSelect, top = false }: { hit: SearchHit; query: string; onSelect: () => void; top?: boolean }) {
  const icon =
    hit.catId !== undefined ? (
      // Sized down to the row's 36px icon slot.
      <span className="contents [&>*]:h-9 [&>*]:w-9 [&>*]:p-2">
        <CatAvatar id={hit.catId} size="sm" />
      </span>
    ) : hit.kind === "meetup" ? (
      <CalendarDays className="h-4 w-4 text-lavender" />
    ) : hit.kind === "lost" ? (
      <Siren className="h-4 w-4 text-caution" />
    ) : (
      <UserRound className="h-4 w-4" />
    );
  return (
    <Row
      value={`${hit.kind}-${hit.id}`}
      onSelect={onSelect}
      icon={icon}
      title={<Highlight text={hit.title} query={query} />}
      detail={hit.detail}
      tag={top ? KIND_TAG[hit.kind] : undefined}
    />
  );
}

function DestinationRow({ d, query, onSelect }: { d: Destination; query: string; onSelect: () => void }) {
  return (
    <Row
      value={`dest-${d.id}`}
      onSelect={onSelect}
      icon={d.emoji ? <span className="text-base">{d.emoji}</span> : d.group === "guide" ? <BookOpen className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
      title={<Highlight text={d.label} query={query} />}
    />
  );
}
