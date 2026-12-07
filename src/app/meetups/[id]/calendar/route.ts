import { getCurrentOwner, getMeetup, getMeetupLocationFor } from "@/lib/data";
import { meetupIcs } from "@/lib/calendar";
import { db } from "@/lib/data";

/** Downloads the meetup as an .ics file for Apple Calendar, Outlook and others. */
export async function GET(_: Request, ctx: RouteContext<"/meetups/[id]/calendar">) {
  const id = Number((await ctx.params).id);
  const meetup = Number.isInteger(id) ? await getMeetup(id) : null;
  if (!meetup) return new Response("Not found", { status: 404 });
  const viewer = await getCurrentOwner();
  const place = await getMeetupLocationFor(meetup, viewer?.id ?? null);
  const row = db().prepare("SELECT COALESCE(updated_at, created_at) AS t FROM meetups WHERE id = ?").get(id) as { t: string };
  return new Response(meetupIcs(meetup, !!place?.exact, row.t), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="cabin-meetup-${id}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
