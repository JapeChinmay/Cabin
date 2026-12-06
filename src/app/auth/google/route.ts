import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authorizationUrl, googleEnabled, newPkce, OAUTH_STATE_COOKIE, OAUTH_VERIFIER_COOKIE } from "@/lib/google";

/** Step 1: send the browser to Google's consent screen. */
export async function GET(request: Request) {
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL("/signin?error=google_not_configured", request.url));
  }
  const { verifier, challenge, state } = newPkce();
  const jar = await cookies();
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 10 * 60,
    path: "/auth/google",
  };
  jar.set(OAUTH_STATE_COOKIE, state, opts);
  jar.set(OAUTH_VERIFIER_COOKIE, verifier, opts);
  return NextResponse.redirect(authorizationUrl(request, state, challenge));
}
