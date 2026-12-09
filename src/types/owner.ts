/** What anyone signed in may see about an owner. */
export type Owner = { id: number; name: string; city: string; bio: string; created_at?: string; /** Found alerts this owner helped with. */ helped_count?: number };

/** The signed-in owner, with their own private settings. */
export type CurrentOwner = Owner & {
  email: string | null;
  avatar_url: string | null;
  has_google: number;
  discoverable: number;
  email_verified_at: string | null;
  email_notifications: number;
  lost_alerts: number;
  /** Moderator: a verified email listed in CABIN_ADMIN_EMAILS. */
  is_admin: boolean;
};

export type NearbyOwner = Owner & { distance_km: number; cats: string[] };

export type FriendStatus = "none" | "friends" | "sent" | "received";

export type FriendEntry = Owner & { since: string; cats: string[] };
