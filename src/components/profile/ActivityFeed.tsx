import Link from "next/link";
import { CatAvatar } from "@/components/CatGlyph";
import { PostCard } from "@/components/posts/PostCard";
import { getOwnerActivity } from "@/lib/data";
import type { ActivityItem, ActivityTab } from "@/types";
import { Tabs } from "./Tabs";

const EMPTY: Record<ActivityTab, { self: string; other: string }> = {
  posts: { self: "Sightings and updates you post on lost cat alerts show up here.", other: "No posts on lost cat alerts yet." },
  replies: { self: "Your replies on lost cat alerts show up here.", other: "No replies yet." },
  likes: { self: "Posts you like show up here. Only you can see this tab.", other: "" },
};

export const parseActivityTab = (raw: unknown, self: boolean): ActivityTab =>
  raw === "replies" ? "replies" : raw === "likes" && self ? "likes" : "posts";

/**
 * A member's posts, replies and (for themselves) likes on lost cat alerts, newest first,
 * each shown with the alert it belongs to. `href` builds the link for a tab and page.
 */
export async function ActivityFeed({
  ownerId,
  viewerId,
  tab,
  before,
  href,
}: {
  ownerId: number;
  viewerId: number;
  tab: ActivityTab;
  before?: string;
  href: (tab: ActivityTab, before?: string) => string;
}) {
  const self = ownerId === viewerId;
  const { items, next } = await getOwnerActivity(ownerId, viewerId, tab, before);
  const tabs: { key: ActivityTab; label: string }[] = [
    { key: "posts", label: "Posts" },
    { key: "replies", label: "Replies" },
    ...(self ? [{ key: "likes" as const, label: "Likes 🔒" }] : []),
  ];
  return (
    <div className="space-y-4">
      <Tabs label="Activity" size="sm" current={tab} items={tabs.map((t) => ({ ...t, href: href(t.key) }))} />
      {before && (
        <Link href={href(tab)} scroll={false} className="inline-block text-sm font-semibold text-primary hover:underline">
          ↑ Back to the newest
        </Link>
      )}
      {items.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 border-dashed p-10 text-center">
          <span className="text-4xl" aria-hidden>
            {tab === "likes" ? "🤍" : "🐾"}
          </span>
          <p className="max-w-sm text-sm text-muted">{before ? "That's everything." : self ? EMPTY[tab].self : EMPTY[tab].other}</p>
          {self && !before && tab !== "likes" && (
            <Link href="/lost" className="btn-ghost btn-sm mt-2">
              See lost cats near you
            </Link>
          )}
        </div>
      ) : (
        <ol className="card divide-y divide-line overflow-hidden p-0">
          {items.map((item) => (
            <li key={`${item.id}-${item.liked_at ?? ""}`} className="animate-fade-in">
              <AlertContext item={item} />
              <PostCard
                post={item}
                replyingTo={tab !== "posts"}
                ctx={{
                  lostId: item.lost_cat_id,
                  viewerId,
                  alertOwnerId: item.alert_owner_id,
                  catName: item.cat_name,
                  open: item.alert_status === "missing",
                  resolvedPostId: item.alert_resolved_post_id,
                }}
              />
            </li>
          ))}
        </ol>
      )}
      {next && (
        <Link href={href(tab, next)} scroll={false} className="btn-ghost w-full">
          Show older
        </Link>
      )}
    </div>
  );
}

/** "On Mango's lost alert · Found": where the post was made. */
function AlertContext({ item }: { item: ActivityItem }) {
  return (
    <Link
      href={`/lost/${item.lost_cat_id}`}
      className="flex items-center gap-2 px-4 pt-3 text-[13px] text-muted transition-colors hover:text-primary"
    >
      <CatAvatar id={item.cat_id} size="xs" />
      <span>
        On <strong className="font-semibold text-ink">{item.cat_name}</strong>&apos;s lost alert
      </span>
      <AlertStatusDot status={item.alert_status} />
    </Link>
  );
}

export function AlertStatusDot({ status }: { status: ActivityItem["alert_status"] }) {
  const map = {
    missing: ["bg-caution", "Missing"],
    found: ["bg-good", "Found"],
    closed: ["bg-lavender", "Closed"],
  } as const;
  const [color, label] = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${color}`} />
      {label}
    </span>
  );
}
