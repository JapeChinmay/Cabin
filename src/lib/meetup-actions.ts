"use server";

// Running a meetup: editing, cancelling, the waitlist, host announcements and check-ins.
// Every action re-checks who is signed in and what they're allowed to do.

import { redirect } from "next/navigation";
import { refresh, revalidatePath } from "next/cache";
import type { FormState } from "./actions";
import { encryptField } from "./crypto";
import { db, nowLocal } from "./data";
import { blur, geohash } from "./geo";
import { parseMeetupForm } from "./meetup-form";
import { cancelMeetupNow, isBlockedBetween, notifyMeetup, promoteWaitlist } from "./notify";
import { rateLimit } from "./rate-limit";
import { requireOwner, text, transaction } from "./server-utils";
import { isVaccinationCurrent } from "./time";

type MeetupRow = {
  id: number;
  host_id: number;
  title: string;
  venue: string;
  city: string;
  starts_at: string;
  max_cats: number;
  lat: number | null;
  lng: number | null;
  location_private: number;
  cancelled_at: string | null;
  series_id: string | null;
  requires_vaccination: number;
};

const loadMeetup = (id: number) =>
  db()
    .prepare(
      "SELECT id, host_id, title, venue, city, starts_at, max_cats, lat, lng, location_private, cancelled_at, series_id, requires_vaccination FROM meetups WHERE id = ?",
    )
    .get(id) as MeetupRow | undefined;

/** The signed-in host of a meetup that hasn't been cancelled. */
async function requireHost(meetupId: number) {
  const owner = await requireOwner();
  const meetup = Number.isInteger(meetupId) ? loadMeetup(meetupId) : undefined;
  if (!meetup || meetup.host_id !== owner.id) redirect(`/meetups/${meetupId}`);
  return { owner, meetup };
}

export async function updateMeetupAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const { owner, meetup: before } = await requireHost(meetupId);
  if (before.cancelled_at) return { error: "This meetup was cancelled, so it can't be changed." };
  const parsed = parseMeetupForm(form);
  if ("error" in parsed) return parsed.error;
  const m = parsed.meetup;

  const going = (db().prepare("SELECT COUNT(*) AS n FROM rsvps WHERE meetup_id = ?").get(meetupId) as { n: number }).n;
  if (m.maxCats < going) return { error: `${going} cats are already going, so the limit can't go below ${going}.` };

  const shown = m.isPrivate ? blur(m.exact) : m.exact;
  const moved = before.lat !== shown.lat || before.lng !== shown.lng || before.venue !== m.venue;
  const retimed = before.starts_at !== m.startsAt;

  transaction(() => {
    const conn = db();
    conn
      .prepare(
        `UPDATE meetups SET title = ?, description = ?, venue = ?, city = ?, starts_at = ?, max_cats = ?, lat = ?, lng = ?,
           geohash = ?, location_private = ?, requires_vaccination = ?, exact_location_enc = ?, updated_at = datetime('now'),
           reminder_sent_at = CASE WHEN ? THEN NULL ELSE reminder_sent_at END
         WHERE id = ?`,
      )
      .run(
        m.title,
        m.description,
        m.venue,
        m.city,
        m.startsAt,
        m.maxCats,
        shown.lat,
        shown.lng,
        geohash(shown, 7),
        m.isPrivate,
        m.requiresVaccination,
        m.isPrivate ? encryptField(JSON.stringify(m.exact), `meetups.exact_location:${meetupId}`) : null,
        retimed ? 1 : 0,
        meetupId,
      );
    if (retimed || moved) {
      notifyMeetup(
        conn,
        meetupId,
        {
          subject: `Updated: ${m.title}`,
          lines: [
            `The host changed the details of "${m.title}".`,
            ...(retimed ? [`New time: ${m.startsAt.replace("T", " at ")}`] : []),
            ...(moved ? [`New place: ${m.venue}, ${m.city}`] : []),
            "If this no longer works for you, please cancel your RSVP so another cat can go.",
          ],
        },
        { includeWaitlist: true, exclude: owner.id },
      );
    }
    // More room means cats on the waitlist can come.
    if (m.maxCats > before.max_cats) promoteWaitlist(conn, meetupId);
  });
  revalidatePath("/", "layout");
  redirect(`/meetups/${meetupId}?updated=1`);
}

/** Cancels this date, or (scope=series) this and every later date of a repeating meetup. */
export async function cancelMeetupAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const { meetup } = await requireHost(meetupId);
  const reason = text(form, "reason", 300);
  const wholeSeries = form.get("scope") === "series" && !!meetup.series_id;
  transaction(() => {
    const ids = wholeSeries
      ? (db()
          .prepare("SELECT id FROM meetups WHERE series_id = ? AND starts_at >= ? AND cancelled_at IS NULL")
          .all(meetup.series_id, meetup.starts_at) as { id: number }[]).map((r) => r.id)
      : [meetupId];
    for (const id of ids) cancelMeetupNow(db(), id, reason, "host");
  });
  revalidatePath("/", "layout");
  redirect(`/meetups/${meetupId}`);
}

/** Puts the chosen cats on the waitlist. If there's room after all, they go straight in. */
export async function joinWaitlistAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const meetup = loadMeetup(meetupId);
  if (!meetup || meetup.cancelled_at) return { error: "This meetup has been cancelled." };
  if (meetup.starts_at < nowLocal()) return { error: "This meetup has already started." };
  if (isBlockedBetween(db(), owner.id, meetup.host_id)) return { error: "You can't join this meetup." };

  const catIds = form.getAll("cat_id").map(Number).filter(Number.isInteger);
  const mine = db().prepare("SELECT id, name, vaccinated_on FROM cats WHERE owner_id = ?").all(owner.id) as {
    id: number;
    name: string;
    vaccinated_on: string | null;
  }[];
  const chosen = mine.filter((c) => catIds.includes(c.id));
  if (chosen.length === 0) return { error: "Choose at least one of your cats." };
  if (meetup.requires_vaccination && chosen.some((c) => !isVaccinationCurrent(c.vaccinated_on))) {
    return { error: "This host asks for cats vaccinated in the last year. Add the date on your cat's profile first." };
  }

  transaction(() => {
    const insert = db().prepare(
      "INSERT OR IGNORE INTO waitlist (meetup_id, cat_id, owner_id) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM rsvps WHERE meetup_id = ? AND cat_id = ?)",
    );
    for (const c of chosen) insert.run(meetupId, c.id, owner.id, meetupId, c.id);
    promoteWaitlist(db(), meetupId);
  });
  refresh();
  return { saved: true, message: "You're on the waitlist. We'll email you the moment a spot opens up. 🤞" };
}

export async function leaveWaitlistAction(meetupId: number) {
  const owner = await requireOwner();
  db().prepare("DELETE FROM waitlist WHERE meetup_id = ? AND owner_id = ?").run(meetupId, owner.id);
  refresh();
}

/** A one-way update from the host to everyone going. There are no replies: Cabin has no chat. */
export async function postAnnouncementAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const { owner, meetup } = await requireHost(meetupId);
  if (meetup.cancelled_at) return { error: "This meetup was cancelled." };
  const body = text(form, "body", 500);
  if (!body) return { error: "Write a short update first." };
  if (!rateLimit(`announce:owner:${owner.id}`, 10, 24 * 60 * 60)) return { error: "That's plenty of updates for today." };
  transaction(() => {
    db().prepare("INSERT INTO meetup_announcements (meetup_id, body) VALUES (?, ?)").run(meetupId, body);
    notifyMeetup(db(), meetupId, { subject: `Update from the host: ${meetup.title}`, lines: [`“${body}”`] }, { exclude: owner.id });
  });
  refresh();
  return { saved: true, message: "Posted and emailed to everyone going. 📣" };
}

const MOODS = new Set(["stressed", "okay", "loved"]);

/** Private "how did your cat do?" after a meetup. One per cat; can be changed. */
export async function checkinAction(meetupId: number, _: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const meetup = loadMeetup(meetupId);
  if (!meetup || meetup.cancelled_at) return { error: "This meetup was cancelled." };
  if (meetup.starts_at > nowLocal()) return { error: "You can check in once the meetup has started." };

  const went = db().prepare("SELECT cat_id FROM rsvps WHERE meetup_id = ? AND owner_id = ?").all(meetupId, owner.id) as { cat_id: number }[];
  let saved = 0;
  transaction(() => {
    for (const { cat_id } of went) {
      const mood = text(form, `mood_${cat_id}`, 10);
      if (!MOODS.has(mood)) continue;
      db()
        .prepare(
          `INSERT INTO meetup_checkins (meetup_id, cat_id, owner_id, mood, note) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (meetup_id, cat_id) DO UPDATE SET mood = excluded.mood, note = excluded.note, created_at = datetime('now')`,
        )
        .run(meetupId, cat_id, owner.id, mood, text(form, `note_${cat_id}`, 300));
      saved++;
    }
  });
  if (!saved) return { error: "Pick how your cat felt first." };
  refresh();
  return { saved: true, message: "Thanks! Saved to your cat's meetup history. 💛" };
}
