import type { CatRef } from "./owner";

export type LostStatus = "missing" | "found" | "closed";

/** How a found cat was found, chosen by the owner. */
export type FoundVia = "cabin" | "came_home" | "neighbour" | "shelter" | "other";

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
  status: LostStatus;
  created_at: string;
  resolved_at: string | null;
  reopened_at: string | null;
  found_via: FoundVia | null;
  /** The "is home" or "alert closed" post on the timeline. */
  resolved_post_id: number | null;
  sightings: number;
  posts: number;
};

/** How a post shows: normally, or as a placeholder that keeps its thread readable. */
export type PostState = "ok" | "deleted" | "removed" | "unavailable";

/** What someone can choose when writing a top-level post (replies are always "reply"). */
export type PostKind = "sighting" | "post";

/** A status change shown on the timeline. */
export type PostEvent = "found" | "closed" | "reopened";

export type LostPost = {
  id: number;
  lost_cat_id: number;
  author_id: number | null;
  author_name: string | null;
  /** Up to three of the author's cats (the alert's cat first, if it's theirs), and how many they have. */
  author_cats: CatRef[];
  author_cat_count: number;
  parent_id: number | null;
  parent_author_name: string | null;
  conversation_id: number;
  kind: PostKind | "reply";
  /** Set when the post marks a status change on the alert. */
  event: PostEvent | null;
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

/** Someone who helped with a found alert. */
export type LostHelper = { owner_id: number; name: string; thanked: boolean };

/** A post on a member's profile, with the alert it belongs to. */
export type ActivityItem = LostPost & { cat_id: number; cat_name: string; alert_resolved_post_id: number | null; alert_status: LostStatus; alert_owner_id: number; liked_at?: string };

export type ActivityTab = "posts" | "replies" | "likes";
