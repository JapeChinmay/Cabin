import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { legacyToken, normalizeEmail, startSession } from "@/lib/auth";
import { db } from "@/lib/data";
import { fetchGoogleProfile, googleEnabled, OAUTH_STATE_COOKIE, OAUTH_VERIFIER_COOKIE } from "@/lib/google";

/** Step 2: Google sends the browser back here with a one-time code. */
export async function GET(request: Request) {
  const fail = (reason: string) => NextResponse.redirect(new URL(`/signin?error=${reason}`, request.url));
  if (!googleEnabled()) return fail("google_not_configured");

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expectedState = jar.get(OAUTH_STATE_COOKIE)?.value;
  const verifier = jar.get(OAUTH_VERIFIER_COOKIE)?.value;
  jar.delete({ name: OAUTH_STATE_COOKIE, path: "/auth/google" });
  jar.delete({ name: OAUTH_VERIFIER_COOKIE, path: "/auth/google" });

  if (url.searchParams.get("error")) return fail("google_cancelled");
  if (!code || !state || !expectedState || !verifier || state !== expectedState) return fail("google_state");

  let profile;
  try {
    profile = await fetchGoogleProfile(request, code, verifier);
  } catch (e) {
    console.error(e);
    return fail("google_failed");
  }

  const conn = db();
  let owner = conn.prepare("SELECT id FROM owners WHERE google_sub = ?").get(profile.sub) as { id: number } | undefined;
  let isNew = false;

  if (!owner) {
    const email = profile.email && profile.email_verified ? normalizeEmail(profile.email) : null;
    if (email && conn.prepare("SELECT id FROM owners WHERE email = ?").get(email)) {
      // An account with this email already exists (made with a password). We don't merge
      // automatically: that email was never verified, so the account might not be theirs.
      return fail("email_in_use");
    }
    const result = conn
      .prepare("INSERT INTO owners (name, city, email, google_sub, avatar_url, token) VALUES (?, '', ?, ?, ?, ?)")
      .run(profile.name?.slice(0, 60) || "Cat owner", email, profile.sub, profile.picture ?? null, legacyToken());
    owner = { id: Number(result.lastInsertRowid) };
    isNew = true;
  }

  await startSession(owner.id);
  revalidatePath("/", "layout");
  return NextResponse.redirect(new URL(isNew ? "/me?welcome=1" : "/me", request.url));
}
