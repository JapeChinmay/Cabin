import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, Search, Siren, UserRound } from "lucide-react";
import { CatAvatar } from "@/components/CatGlyph";
import { EmptyState } from "@/components/EmptyState";
import { Tabs } from "@/components/profile/Tabs";
import { getCurrentOwner, searchFor } from "@/lib/data";
import { SEARCH_MAX_CHARS, SEARCH_MIN_CHARS } from "@/lib/search";
import type { SearchHit, SearchKind } from "@/types";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

type Tab = "all" | SearchKind;
const TABS: { key: Tab; label: string; members?: boolean }[] = [
  { key: "all", label: "All" },
  { key: "meetup", label: "Meetups" },
  { key: "lost", label: "Lost cats", members: true },
  { key: "cat", label: "Cats" },
  { key: "owner", label: "People", members: true },
];
const HEADINGS: Record<SearchKind, string> = { meetup: "Meetups", lost: "Lost cats", cat: "Cats", owner: "People" };
const ORDER: SearchKind[] = ["meetup", "lost", "cat", "owner"];

/** The full results page: what "See all results" and Enter in the search panel open. */
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Search</h1>
      <Suspense fallback={<div className="skeleton h-14 rounded-full" />}>
        <SearchForm searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function readQuery(searchParams: PageProps<"/search">["searchParams"]) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, SEARCH_MAX_CHARS) : "";
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "all";
  return { q, tab };
}

async function SearchForm({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const { q } = await readQuery(searchParams);
  // A plain GET form: it searches when submitted, never while typing.
  return (
    <form action="/search" role="search" className="flex items-center gap-2 rounded-full border border-line bg-surface p-1.5 pl-4 shadow-soft focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
      <Search aria-hidden className="h-5 w-5 shrink-0 text-muted" />
      <label htmlFor="search-q" className="sr-only">
        Search Cabin
      </label>
      <input
        id="search-q"
        name="q"
        type="search"
        defaultValue={q}
        minLength={SEARCH_MIN_CHARS}
        maxLength={SEARCH_MAX_CHARS}
        required
        placeholder="Meetups, cats, people…"
        className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
      />
      <button className="btn">Search</button>
    </form>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const { q, tab } = await readQuery(searchParams);
  const me = await getCurrentOwner();
  if (q.length < SEARCH_MIN_CHARS) {
    return (
      <EmptyState icon="🔎" title="What are you looking for?">
        Search meetups and cats by name, place or breed.{me ? " Members can find people and lost cats too." : ""}
      </EmptyState>
    );
  }

  const results = await searchFor(q, { perGroup: 50 });
  const byKind = (k: SearchKind) => [...(results.top?.kind === k ? [results.top] : []), ...results.groups[k]];
  const tabs = TABS.filter((t) => !t.members || me).map((t) => ({
    key: t.key,
    label: t.label,
    count: t.key === "all" ? results.total : byKind(t.key).length,
    href: `/search?q=${encodeURIComponent(q)}${t.key === "all" ? "" : `&tab=${t.key}`}`,
  }));

  return (
    <div className="space-y-6">
      <Tabs label="Search results" current={tab} items={tabs} />
      {results.total === 0 ? (
        <EmptyState
          icon="🐾"
          title={`No results for “${q}”`}
          action={{ href: "/meetups", label: "Browse meetups" }}
          secondary={me ? { href: "/nearby", label: "Cat people nearby" } : { href: "/signin", label: "Sign in to search more" }}
        >
          Check the spelling, or try a cat&apos;s name, a city or a meetup.
        </EmptyState>
      ) : tab === "all" ? (
        <>
          {results.top && (
            <section aria-labelledby="top-heading">
              <h2 id="top-heading" className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">
                Top result
              </h2>
              <HitList hits={[results.top]} />
            </section>
          )}
          {ORDER.filter((k) => results.groups[k].length > 0).map((k) => (
            <section key={k} aria-labelledby={`${k}-heading`}>
              <div className="mb-2 flex items-center justify-between">
                <h2 id={`${k}-heading`} className="text-sm font-bold uppercase tracking-wide text-muted">
                  {HEADINGS[k]}
                </h2>
                {results.groups[k].length > 5 && (
                  <Link href={`/search?q=${encodeURIComponent(q)}&tab=${k}`} scroll={false} className="btn-quiet btn-sm">
                    See all {byKind(k).length} →
                  </Link>
                )}
              </div>
              <HitList hits={results.groups[k].slice(0, 5)} />
            </section>
          ))}
        </>
      ) : byKind(tab).length === 0 ? (
        <EmptyState icon="🐾" title={`No ${HEADINGS[tab].toLowerCase()} match “${q}”`} compact />
      ) : (
        <HitList hits={byKind(tab)} />
      )}
    </div>
  );
}

function HitList({ hits }: { hits: SearchHit[] }) {
  return (
    <ul className="card divide-y divide-line overflow-hidden p-0">
      {hits.map((hit) => (
        <li key={`${hit.kind}-${hit.id}`}>
          <Link href={hit.href} className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-canvas">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-canvas text-muted">
              {hit.catId !== undefined ? (
                <CatAvatar id={hit.catId} size="sm" />
              ) : hit.kind === "meetup" ? (
                <CalendarDays className="h-5 w-5 text-lavender" />
              ) : hit.kind === "lost" ? (
                <Siren className="h-5 w-5 text-caution" />
              ) : (
                <UserRound className="h-5 w-5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{hit.title}</span>
              <span className="block truncate text-sm text-muted">{hit.detail}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
