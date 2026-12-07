import { NextResponse } from "next/server";
import { db } from "@/lib/data";

/**
 * Short permalink for a post: /lost/posts/123 → /lost/<alert>/posts/123.
 * Handy in moderation and anywhere only the post id is known.
 */
export async function GET(request: Request, { params }: RouteContext<"/lost/posts/[postId]">) {
  const id = Number((await params).postId);
  const row = Number.isInteger(id)
    ? (db().prepare("SELECT lost_cat_id FROM lost_posts WHERE id = ?").get(id) as { lost_cat_id: number } | undefined)
    : undefined;
  if (!row) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(new URL(`/lost/${row.lost_cat_id}/posts/${id}`, request.url));
}
