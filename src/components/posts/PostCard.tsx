import Link from "next/link";
import { formatWhen } from "@/lib/format";
import { compactCount } from "@/lib/posts";
import { EyeIcon, PinIcon } from "./icons";
import { OwnerAvatar } from "./OwnerAvatar";
import { ClickablePost, LikeButton, PostMenu, ReplyLink, ShareButton } from "./PostActions";
import { PostTime } from "./PostTime";
import type { LostPost } from "@/types";

type Ctx = { lostId: number; viewerId: number; alertOwnerId: number; catName: string; open: boolean };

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
  const isOwner = post.author_id === ctx.alertOwnerId;
  return (
    <ClickablePost href={href} className="relative flex cursor-pointer gap-3 px-4 pb-1 pt-3 transition-colors hover:bg-canvas/70">
      {thread && <ThreadLine />}
      <Link href={`/owners/${post.author_id}`} className="relative z-[1] h-fit" aria-label={post.author_name ?? "Member"}>
        <OwnerAvatar id={post.author_id} name={post.author_name} />
      </Link>
      <div className="min-w-0 flex-1">
        <PostHeader post={post} ctx={ctx} isOwner={isOwner} href={href} />
        {replyingTo && post.parent_author_name && (
          <p className="text-[13px] text-muted">
            Replying to <span className="text-primary">{post.parent_author_name}</span>
          </p>
        )}
        {post.kind === "sighting" && <SightingMeta post={post} />}
        <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{post.body}</p>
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
  const isOwner = post.author_id === ctx.alertOwnerId;
  return (
    <article className="relative px-4 pt-3" aria-label={`Post by ${post.author_name}`}>
      {thread && <span aria-hidden className="absolute left-[35px] top-0 h-3 w-0.5 bg-line" />}
      <div className="flex items-center gap-3">
        <Link href={`/owners/${post.author_id}`}>
          <OwnerAvatar id={post.author_id} name={post.author_name} />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <Link href={`/owners/${post.author_id}`} className="font-bold hover:underline">
            {post.author_name}
          </Link>
          {isOwner && <OwnerBadge />}
          {/* Sightings already carry their green chip below, so only label the other kinds here. */}
          {post.kind !== "sighting" && <p className="text-[13px] text-muted">{post.kind === "reply" ? "Reply" : "Update"}</p>}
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
      <p className="mt-2 whitespace-pre-wrap break-words text-[19px] leading-relaxed">{post.body}</p>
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

function ThreadLine() {
  return <span aria-hidden className="absolute bottom-0 left-[35px] top-[56px] w-0.5 bg-line" />;
}
