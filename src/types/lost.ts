export type LostCat = {
  id: number;
  cat_id: number;
  cat_name: string;
  breed: string;
  owner_id: number;
  owner_name: string;
  description: string;
  last_seen_at: string;
  lat: number;
  lng: number;
  status: "missing" | "found" | "closed";
  created_at: string;
  resolved_at: string | null;
  sightings: number;
  posts: number;
};

/** How a post shows: normally, or as a placeholder that keeps its thread readable. */
export type PostState = "ok" | "deleted" | "removed" | "unavailable";

/** What someone can choose when writing a top-level post (replies are always "reply"). */
export type PostKind = "sighting" | "post";

export type LostPost = {
  id: number;
  lost_cat_id: number;
  author_id: number | null;
  author_name: string | null;
  parent_id: number | null;
  parent_author_name: string | null;
  conversation_id: number;
  kind: PostKind | "reply";
  body: string;
  lat: number | null;
  lng: number | null;
  seen_at: string | null;
  reply_count: number;
  like_count: number;
  created_at: string;
  liked: boolean;
  state: PostState;
};
