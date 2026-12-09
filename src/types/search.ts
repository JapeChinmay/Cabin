/** What the search index holds. */
export type SearchKind = "meetup" | "cat" | "owner" | "lost";

/** One search result, ready to show: no private fields ever reach this shape. */
export type SearchHit = {
  kind: SearchKind;
  id: number;
  title: string;
  /** A short second line: when and where, breed and owner, city, or how far away. */
  detail: string;
  href: string;
  /** For the cat avatar colour on cat and lost cat results. */
  catId?: number;
};

export type SearchResults = {
  query: string;
  /** The single best match, shown first and not repeated in its group. */
  top: SearchHit | null;
  groups: Record<SearchKind, SearchHit[]>;
  total: number;
};
