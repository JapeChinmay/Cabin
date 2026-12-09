import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CatAvatar } from "@/components/CatGlyph";
import { FocusedPost, PostCard } from "@/components/posts/PostCard";
import { PostComposer } from "@/components/posts/PostComposer";
import { getBlockStatus, getCatRefs, getCurrentOwner, getLostCat, getLostHelpers, getLostPost, getPostAncestors, getPostReplies, nowLocal } from "@/lib/data";
import { FOUND_VIA_LABELS } from "@/lib/posts";

export const metadata: Metadata = { title: "Post", robots: { index: false } };

/**
 * A post's own page, so it can be linked to and discussed: the posts it replies to above,
 * then the post, a reply box, and its replies (oldest first, paged).
 */
export default function PostPage({ params, searchParams }: PageProps<"/lost/[id]/posts/[postId]">) {
  return (
    <Suspense fallback={<div className="skeleton mx-auto h-96 max-w-2xl" />}>
      <Conversation params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Conversation({
  params,
  searchParams,
}: {
  params: PageProps<"/lost/[id]/posts/[postId]">["params"];
  searchParams: PageProps<"/lost/[id]/posts/[postId]">["searchParams"];
}) {
  const { id: rawId, postId: rawPost } = await params;
  const lostId = Number(rawId);
  const postId = Number(rawPost);
  if (!Number.isInteger(lostId) || !Number.isInteger(postId)) notFound();

  // Like the alert itself, posts are for signed-in members only.
  const viewer = await getCurrentOwner();
  if (!viewer) redirect("/signin");
  const post = await getLostPost(postId, viewer.id);
  if (!post) notFound();
  if (post.lost_cat_id !== lostId) redirect(`/lost/${post.lost_cat_id}/posts/${postId}`);
  const lost = await getLostCat(lostId);
  if (!lost) notFound();
  if (viewer.id !== lost.owner_id) {
    const block = await getBlockStatus(viewer.id, lost.owner_id);
    if (block.iBlocked || block.blockedMe) notFound();
  }

  const after = Number((await searchParams).after);
  const paging = Number.isInteger(after) && after > 0;
  const [ancestors, replies, helpers] = await Promise.all([
    getPostAncestors(post, viewer.id),
    getPostReplies(postId, viewer.id, paging ? after : undefined),
    post.event === "found" ? getLostHelpers(lostId) : Promise.resolve([]),
  ]);
  const open = lost.status === "missing";
  const ctx = {
    lostId,
    viewerId: viewer.id,
    alertOwnerId: lost.owner_id,
    catName: lost.cat_name,
    open,
    thanks: helpers.filter((h) => h.thanked).map((h) => h.name),
    foundVia: lost.found_via && lost.resolved_post_id === postId ? FOUND_VIA_LABELS[lost.found_via] : null,
    resolvedPostId: lost.resolved_post_id,
  };
  const canReply = open && post.state === "ok";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href={post.parent_id ? `/lost/${lostId}/posts/${post.parent_id}` : `/lost/${lostId}#timeline-heading`}
          aria-label="Back"
          className="rounded-full p-2 text-xl leading-none transition hover:bg-primary-soft"
        >
          ←
        </Link>
        <h1 className="text-2xl font-extrabold">Post</h1>
      </div>

      <Link href={`/lost/${lostId}`} className="card flex items-center gap-3 p-3 transition hover:bg-canvas">
        <CatAvatar id={lost.cat_id} size="sm" />
        <span className="min-w-0 flex-1 text-sm">
          On <strong>{lost.cat_name}</strong>&apos;s lost alert
          <span className="block text-muted">{open ? "🚨 Still missing" : lost.status === "found" ? "🎉 Found and home" : "Alert closed"}</span>
        </span>
        <span className="text-sm font-semibold text-primary">See alert →</span>
      </Link>

      <div className="card overflow-visible p-0">
        {ancestors.length > 0 && (
          <div>
            {post.parent_id && ancestors[0].parent_id && (
              <p className="px-4 pt-3 text-[13px] text-muted">Earlier in this conversation</p>
            )}
            {ancestors.map((a) => (
              <PostCard key={a.id} post={a} ctx={ctx} thread />
            ))}
          </div>
        )}
        <FocusedPost post={post} ctx={ctx} thread={ancestors.length > 0} />
        {canReply && !paging && (
          <div className="border-b border-line">
            <PostComposer
              lostId={lostId}
              parentId={postId}
              me={{ id: viewer.id, name: viewer.name, cats: (await getCatRefs([viewer.id])).get(viewer.id) }}
              around={{ lat: lost.lat, lng: lost.lng }}
              now={nowLocal()}
              catName={lost.cat_name}
              placeholder={post.author_name ? `Reply to ${post.author_name}` : "Post your reply"}
            />
          </div>
        )}
        {!open && <p className="border-b border-line px-4 py-3 text-sm text-muted">This alert is closed, so replies are off.</p>}

        {paging && (
          <Link href={`/lost/${lostId}/posts/${postId}`} className="block border-b border-line px-4 py-3 text-sm font-semibold text-primary hover:bg-canvas">
            ↑ Back to the first replies
          </Link>
        )}
        {replies.posts.length === 0 ? (
          !paging && post.state === "ok" && <p className="px-4 py-8 text-center text-sm text-muted">No replies yet.</p>
        ) : (
          <div className="divide-y divide-line">
            {replies.posts.map((r) => (
              <PostCard key={r.id} post={r} ctx={ctx} />
            ))}
          </div>
        )}
        {replies.nextAfter && (
          <Link
            href={`/lost/${lostId}/posts/${postId}?after=${replies.nextAfter}`}
            className="block border-t border-line px-4 py-4 text-center text-sm font-semibold text-primary hover:bg-canvas"
          >
            Show more replies
          </Link>
        )}
      </div>
    </div>
  );
}
