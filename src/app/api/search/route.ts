import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth";
import { getCurrentOwner, searchFor } from "@/lib/data";
import { rateLimit } from "@/lib/rate-limit";
import { SEARCH_MAX_CHARS, SEARCH_MIN_CHARS } from "@/lib/search";

/**
 * Search suggestions for the search panel. A GET route rather than a server action:
 * actions are queued one at a time and can't be cancelled, while the panel aborts a request
 * as soon as a newer one starts. Results depend on who's asking (blocks, members-only
 * results), so they're never cached by browsers or proxies.
 */
const PRIVATE = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, SEARCH_MAX_CHARS);
  if (q.length < SEARCH_MIN_CHARS) return NextResponse.json({ error: "Type at least 2 characters." }, { status: 400, headers: PRIVATE });

  // Generous for typing, but enough to stop anyone walking the whole member list.
  const me = await getCurrentOwner();
  const key = me ? `search:owner:${me.id}` : `search:ip:${await clientIp()}`;
  if (!rateLimit(key, 120, 60)) {
    return NextResponse.json({ error: "That's a lot of searching. Give it a moment." }, { status: 429, headers: { ...PRIVATE, "Retry-After": "60" } });
  }

  return NextResponse.json(await searchFor(q), { headers: PRIVATE });
}
