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

/** A cat, as shown peeking from its human's avatar. `missing` while it has an open lost alert. */
export type CatRef = { id: number; name: string; missing?: boolean };

export type NearbyOwner = Owner & { distance_km: number; cats: CatRef[] };

export type FriendStatus = "none" | "friends" | "sent" | "received";

export type FriendEntry = Owner & { since: string; cats: CatRef[] };

/** A meetup two people were both at (or are both going to). */
export type SharedMeetup = { id: number; title: string; starts_at: string; past: boolean; hosted_by: "me" | "them" | null };
/** A lost cat alert, named by the cat. `owner` is set when it belongs to neither of the two people. */
export type SharedAlert = { id: number; cat: string; owner?: string };

/** What two people have in common on Cabin, shown on friend requests so the choice is easy. */
export type CommonGround = {
  meetups: SharedMeetup[];
  /** They looked out for my lost cat (posted a sighting or update, or I thanked them). */
  helpedMe: SharedAlert[];
  /** I looked out for theirs. */
  helpedThem: SharedAlert[];
  /** We both looked out for someone else's cat. */
  helpedTogether: SharedAlert[];
  mutualFriends: { id: number; name: string }[];
};

/** Someone you met at a meetup that's over, suggested as a friend. */
export type FriendSuggestion = Owner & {
  /** Cats that came to the meetups you shared come first. */
  cats: CatRef[];
  score: number;
  /** Finished meetups you were both at, most recent first. */
  met: { id: number; title: string; starts_at: string }[];
  /** At least one meetup where both your cats were checked in as having loved it. */
  catsGotOn: boolean;
  mutualFriends: number;
  helpedTogether: number;
};
