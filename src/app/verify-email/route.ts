import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/data";
import { consumeEmailToken } from "@/lib/tokens";

/** The link from the "confirm your email" message. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token")?.slice(0, 100) ?? "";
  const ownerId = token ? consumeEmailToken(token, "verify") : null;
  if (ownerId === null) return NextResponse.redirect(new URL("/me?verify=expired", request.url));
  db().prepare("UPDATE owners SET email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?").run(ownerId);
  revalidatePath("/", "layout");
  return NextResponse.redirect(new URL("/me?verified=1", request.url));
}
