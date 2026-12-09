import Link from "next/link";
import { formatWhen } from "@/lib/format";
import { compactCount } from "@/lib/posts";
import { EyeIcon, PinIcon } from "./icons";
import { OwnerAvatar } from "@/components/avatar/OwnerAvatar";
import { ClickablePost, LikeButton, PostMenu, ReplyLink, ShareButton } from "./PostActions";
import { PostTime } from "./PostTime";
import type { LostPost } from "@/types";

type Ctx = {
  lostId: number;
  viewerId: number;
  alertOwnerId: number;
  catName: string;
  open: boolean;
  /** For the "is home" post: who the owner thanked, and how the cat was found. */
  thanks?: string[];
  foundVia?: string | null;
  /** The post that resolved the alert. An "is home" post from before a reopen is shown quietly. */
  resolvedPostId?: number | null;
};

/** A found post that is still the alert's current good news. */
const isCurrentFound = (post: LostPost, ctx: Ctx) => post.event === "found" && ctx.resolvedPostId === post.id;

export const postPath = (lostId: number, postId: number) => `/lost/${lostId}/posts/${postId}`;

const TOMBSTONE: Record<Exclude<LostPost["state"], "ok">, string> = {
  deleted: "This post was deleted by its author.",
  removed: "This post was removed for breaking Cabin's rules.",
  unavailable: "This post is unavailable.",
};

/**
 * One post in a timeline or conversation.
 * - `thread`: draws the line down from the avatar to the next post (for parents above a reply).
 * - `replyingTo`: shows "Replying to …" when the post appears away from its parent.
 */
export function PostCard({ post, ctx, thread = false, replyingTo = false }: { post: LostPost; ctx: Ctx; thread?: boolean; replyingTo?: boolean }) {
  const href = postPath(ctx.lostId, post.id);
  if (post.state !== "ok") {
    return (
      <div className="relative flex gap-3 px-4 py-3">
        {thread && <ThreadLine />}
        <div className="w-10 shrink-0" />
        <Link href={href} className="flex-1 rounded-2xl bg-canvas px-4 py-3 text-sm text-muted ring-1 ring-line hover:text-ink">
          {TOMBSTONE[post.state]}
          {post.reply_count > 0 && ` · ${compactCount(post.reply_count)} ${post.reply_count === 1 ? "reply" : "replies"}`}
        </Link>
      </div>
    );
  }
  if (post.event === "closed" || post.event === "reopened") return <EventRow post={post} ctx={ctx} href={href} />;
  const isOwner = post.author_id === ctx.alertOwnerId;
  const found = isCurrentFound(post, ctx);
  return (
    <ClickablePost
      href={href}
      className={`relative flex cursor-pointer gap-3 px-4 pb-1 pt-3 transition-colors ${
        found ? "bg-linear-to-br from-good-soft/80 via-good-soft/30 to-transparent hover:from-good-soft" : "hover:bg-canvas/70"
      }`}
    >
      {thread && <ThreadLine />}
      <Link href={`/owners/${post.author_id}`} className="relative z-[1] h-fit" aria-label={post.author_name ?? "Member"}>
        <OwnerAvatar id={post.author_id} name={post.author_name} cats={post.author_cats} total={post.author_cat_count} overlap />
      </Link>
      <div className="min-w-0 flex-1">
        <PostHeader post={post} ctx={ctx} isOwner={isOwner} href={href} />
        {replyingTo && post.parent_author_name && (
          <p className="text-[13px] text-muted">
            Replying to <span className="text-primary">{post.parent_author_name}</span>
          </p>
        )}
        {post.kind === "sighting" && <SightingMeta post={post} />}
        {post.event === "found" && <FoundHeadline ctx={ctx} current={found} />}
        {post.body && <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>}
        {found && <Thanks ctx={ctx} />}
        <ActionBar post={post} ctx={ctx} href={href} />
      </div>
    </ClickablePost>
  );
}

/** The post a conversation page is about: bigger text, the full time and the counts spelled out. */
export function FocusedPost({ post, ctx, thread = false }: { post: LostPost; ctx: Ctx; thread?: boolean }) {
  const href = postPath(ctx.lostId, post.id);
  if (post.state !== "ok") {
    return (
      <div className="px-4 py-4">
        <p className="rounded-2xl bg-canvas px-4 py-4 text-muted ring-1 ring-line">{TOMBSTONE[post.state]}</p>
      </div>
    );
  }
  if (post.event === "closed" || post.event === "reopened") {
    return (
      <div className="px-2 py-2">
        <EventRow post={post} ctx={ctx} href={href} />
      </div>
    );
  }
  const isOwner = post.author_id === ctx.alertOwnerId;
  const found = isCurrentFound(post, ctx);
  return (
    <article
      className={`relative px-4 pt-3 ${found ? "bg-linear-to-b from-good-soft/70 to-transparent" : ""}`}
      aria-label={`Post by ${post.author_name}`}
    >
      {thread && <span aria-hidden className="absolute left-[35px] top-0 h-3 w-0.5 bg-line" />}
      <div className="flex items-center gap-3">
        <Link href={`/owners/${post.author_id}`} className="peek-host">
          <OwnerAvatar id={post.author_id} name={post.author_name} cats={post.author_cats} total={post.author_cat_count} />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <Link href={`/owners/${post.author_id}`} className="font-bold hover:underline">
            {post.author_name}
          </Link>
          {isOwner && <OwnerBadge />}
          {/* Sightings already carry their green chip below, so only label the other kinds here. */}
          {post.kind !== "sighting" && !found && <p className="text-[13px] text-muted">{post.kind === "reply" ? "Reply" : "Update"}</p>}
        </div>
        <PostMenu postId={post.id} mine={post.author_id === ctx.viewerId} />
      </div>
      {post.parent_author_name && (
        <p className="mt-2 text-[13px] text-muted">
          Replying to <span className="text-primary">{post.parent_author_name}</span>
        </p>
      )}
      {post.kind === "sighting" && (
        <div className="mt-3">
          <SightingMeta post={post} />
        </div>
      )}
      {post.event === "found" && (
        <div className="mt-3">
          <FoundHeadline ctx={ctx} current={found} big />
        </div>
      )}
      {post.body && <p className="mt-2 whitespace-pre-wrap break-words text-[19px] leading-relaxed">{post.body}</p>}
      {found && <Thanks ctx={ctx} />}
      <p className="mt-3 text-[15px] text-muted">
        <Link href={href} className="hover:underline">
          <PostTime stamp={post.created_at} full />
        </Link>
      </p>
      {(post.reply_count > 0 || post.like_count > 0) && (
        <p className="mt-3 flex gap-5 border-t border-line pt-3 text-[15px]">
          {post.reply_count > 0 && (
            <span>
              <strong className="tabular-nums">{compactCount(post.reply_count)}</strong>{" "}
              <span className="text-muted">{post.reply_count === 1 ? "Reply" : "Replies"}</span>
            </span>
          )}
          {post.like_count > 0 && (
            <span>
              <strong className="tabular-nums">{compactCount(post.like_count)}</strong>{" "}
              <span className="text-muted">{post.like_count === 1 ? "Like" : "Likes"}</span>
            </span>
          )}
        </p>
      )}
      <div className="mt-3 border-y border-line py-1">
        <ActionBar post={post} ctx={ctx} href={href} spread />
      </div>
    </article>
  );
}

function PostHeader({ post, ctx, isOwner, href }: { post: LostPost; ctx: Ctx; isOwner: boolean; href: string }) {
  return (
    <div className="flex items-start gap-2">
      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 text-[15px] leading-snug">
        <Link href={`/owners/${post.author_id}`} className="truncate font-bold hover:underline">
          {post.author_name}
        </Link>
        {isOwner && <OwnerBadge />}
        <span aria-hidden className="text-muted">
          ·
        </span>
        <Link href={href} className="text-muted hover:underline">
          <PostTime stamp={post.created_at} />
        </Link>
      </p>
      <PostMenu postId={post.id} mine={post.author_id === ctx.viewerId} />
    </div>
  );
}

function OwnerBadge() {
  return <span className="ml-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">Owner</span>;
}

function SightingMeta({ post }: { post: LostPost }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold text-good">
      <span className="inline-flex items-center gap-1 rounded-full bg-good-soft px-2 py-0.5">
        <EyeIcon /> Sighting
      </span>
      {post.seen_at && <span className="text-muted">seen {formatWhen(post.seen_at)}</span>}
      {post.lat !== null && (
        <span className="inline-flex items-center gap-1 text-muted">
          <PinIcon /> on the map
        </span>
      )}
    </p>
  );
}

function ActionBar({ post, ctx, href, spread = false }: { post: LostPost; ctx: Ctx; href: string; spread?: boolean }) {
  return (
    <div className={`flex items-center ${spread ? "justify-around" : "max-w-md justify-between"}`}>
      <ReplyLink href={href} count={post.reply_count} label={ctx.open ? "Reply" : "See replies"} />
      <LikeButton postId={post.id} liked={post.liked} count={post.like_count} />
      <ShareButton path={href} title={`About ${ctx.catName} on Cabin`} />
    </div>
  );
}

/** The "is home" line on a found post. */
function FoundHeadline({ ctx, current, big = false }: { ctx: Ctx; current: boolean; big?: boolean }) {
  if (!current) {
    // Marked found earlier, then reopened: keep the history, without the celebration.
    return <p className="mt-0.5 text-[13px] font-semibold text-muted">🎉 Marked as found (the alert was reopened later)</p>;
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <span className={`font-display font-extrabold text-good ${big ? "text-2xl" : "text-lg"}`}>🎉 {ctx.catName} is home!</span>
      {ctx.foundVia && <span className="chip bg-surface/80 ring-1 ring-good/20">{ctx.foundVia}</span>}
    </div>
  );
}

function Thanks({ ctx }: { ctx: Ctx }) {
  if (!ctx.thanks?.length) return null;
  const names = ctx.thanks.length > 3 ? [...ctx.thanks.slice(0, 3), `${ctx.thanks.length - 3} more`] : ctx.thanks;
  return (
    <p className="mt-2 text-sm text-muted">
      💛 Thanks to <span className="font-semibold text-ink">{new Intl.ListFormat("en", { type: "conjunction" }).format(names)}</span>
    </p>
  );
}

/** "Rohan closed this alert": a quiet line in the timeline, not a full post. */
function EventRow({ post, ctx, href }: { post: LostPost; ctx: Ctx; href: string }) {
  const reopened = post.event === "reopened";
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-sm">
      <span
        aria-hidden
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base ${reopened ? "bg-caution-soft" : "bg-lavender-soft"}`}
      >
        {reopened ? "🚨" : "🔒"}
      </span>
      <p className="min-w-0 flex-1 text-muted">
        <Link href={`/owners/${post.author_id}`} className="font-semibold text-ink hover:underline">
          {post.author_name}
        </Link>{" "}
        {reopened ? `reopened the alert. ${ctx.catName} is missing again.` : "closed this alert."}
      </p>
      <Link href={href} className="shrink-0 text-muted hover:underline">
        <PostTime stamp={post.created_at} />
      </Link>
    </div>
  );
}

function ThreadLine() {
  return <span aria-hidden className="absolute bottom-0 left-[35px] top-[56px] w-0.5 bg-line" />;
}
