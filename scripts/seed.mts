/**
 * Fills the local database with a few owners, cats and meetups so there's something to look at.
 * Run with: npm run seed   (add -- --reset to wipe existing data first)
 */
import { randomUUID } from "node:crypto";
import { encryptField } from "../src/lib/crypto.ts";
import { openDb } from "../src/lib/db.ts";
import { blur, geohash } from "../src/lib/geo.ts";
import { hashPassword } from "../src/lib/password.ts";

const db = openDb();

if (process.argv.includes("--reset")) {
  db.exec(`DELETE FROM jobs; DELETE FROM email_tokens; DELETE FROM moderation_log; DELETE FROM reports; DELETE FROM blocks;
           DELETE FROM lost_cat_sightings; DELETE FROM lost_cats; DELETE FROM meetup_checkins; DELETE FROM meetup_announcements;
           DELETE FROM waitlist; DELETE FROM sessions; DELETE FROM rsvps; DELETE FROM friendships; DELETE FROM meetups;
           DELETE FROM cats; DELETE FROM owners; DELETE FROM rate_limits;`);
  console.log("Cleared existing data.");
}

function inDays(days: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}

type Spot = { lat: number; lng: number };

const addOwner = db.prepare("INSERT INTO owners (name, city, bio, token) VALUES (?, ?, ?, ?)");
const addCat = db.prepare(
  `INSERT INTO cats (owner_id, name, breed, age_years, notes,
     skittishness, outgoingness, dominance, spontaneity, friendliness)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
/** "YYYY-MM-DD", `months` months ago. */
function monthsAgo(months: number) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().slice(0, 10);
}
const vaccinate = (catId: number, monthsBack: number) =>
  db.prepare("UPDATE cats SET vaccinated_on = ? WHERE id = ?").run(monthsAgo(monthsBack), catId);
const insertMeetup = db.prepare(
  `INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats, lat, lng, geohash, location_private)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const addRsvp = db.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");

const owner = (name: string, city: string, bio: string) =>
  Number(addOwner.run(name, city, bio, `seed-${randomUUID()}`).lastInsertRowid);
// traits: [skittishness, outgoingness, dominance, spontaneity, friendliness], each 1–5
type Traits = [number, number, number, number, number];
const cat = (ownerId: number, ...rest: [string, string, number, string, ...Traits]) =>
  Number(addCat.run(ownerId, ...rest).lastInsertRowid);

/** Same rules as the app: owners keep only a rough (~1 km), encrypted location. */
function setHome(ownerId: number, at: Spot, discoverable: boolean, lostAlerts = false) {
  const rounded = blur(at);
  db.prepare("UPDATE owners SET location_enc = ?, location_cell = ?, discoverable = ?, lost_alerts = ?, alert_cell = ? WHERE id = ?").run(
    encryptField(JSON.stringify(rounded), `owners.location:${ownerId}`),
    discoverable ? geohash(rounded, 5) : null,
    discoverable ? 1 : 0,
    lostAlerts ? 1 : 0,
    lostAlerts ? geohash(rounded, 5) : null,
    ownerId,
  );
}

/** Public venues show the exact spot; private homes show a ~1 km area and keep the exact spot encrypted. */
function addMeetup(
  m: { host: number; title: string; description: string; venue: string; city: string; startsAt: string; maxCats: number; at: Spot },
  isPrivate = false,
) {
  const shown = isPrivate ? blur(m.at) : m.at;
  const id = Number(
    insertMeetup.run(m.host, m.title, m.description, m.venue, m.city, m.startsAt, m.maxCats, shown.lat, shown.lng, geohash(shown, 7), isPrivate ? 1 : 0)
      .lastInsertRowid,
  );
  if (isPrivate) {
    db.prepare("UPDATE meetups SET exact_location_enc = ? WHERE id = ?").run(
      encryptField(JSON.stringify(m.at), `meetups.exact_location:${id}`),
      id,
    );
  }
  return id;
}

function befriend(a: number, b: number, requestedBy: number, accepted: boolean) {
  db.prepare(
    `INSERT INTO friendships (owner_low, owner_high, requested_by, status, accepted_at)
     VALUES (?, ?, ?, ?, CASE WHEN ? THEN datetime('now') END)`,
  ).run(Math.min(a, b), Math.max(a, b), requestedBy, accepted ? "accepted" : "pending", accepted ? 1 : 0);
}

// Demo login for local development only.
export const DEMO_EMAIL = "demo@cabin.test";
export const DEMO_PASSWORD = "cabin-demo-123";

const asha = owner("Asha", "Pune", "Two indies, one very loud.");
db.prepare("UPDATE owners SET email = ?, password_hash = ?, email_verified_at = datetime('now') WHERE id = ?").run(
  DEMO_EMAIL,
  await hashPassword(DEMO_PASSWORD),
  asha,
);
const leo = owner("Leo", "Pune", "Foster parent, always has kittens around.");
const rohan = owner("Rohan", "Pune", "Cat dad to a very chatty Bengal.");
const mira = owner("Mira", "Bengaluru", "");

setHome(asha, { lat: 18.5204, lng: 73.8567 }, true, true);
setHome(leo, { lat: 18.5362, lng: 73.8939 }, true);
setHome(rohan, { lat: 18.559, lng: 73.8075 }, true);
setHome(mira, { lat: 12.9719, lng: 77.6412 }, false);

// Leo has asked Asha (the demo login) to be friends; Leo and Rohan already are.
befriend(asha, leo, leo, false);
befriend(leo, rohan, rohan, true);

const biscuit = cat(asha, "Biscuit", "Indie", 3, "Will steal your hair ties.", 1, 5, 2, 4, 4);
const pepper = cat(asha, "Pepper", "Indie", 5, "Prefers watching from a shelf.", 4, 2, 1, 1, 3);
const noodle = cat(leo, "Noodle", "Siamese mix", 1, "Fully vaccinated, loves wand toys.", 2, 4, 2, 5, 5);
const zippy = cat(rohan, "Zippy", "Bengal", 2, "Talks back. Loves fetch.", 2, 5, 3, 5, 4);
const duchess = cat(mira, "Duchess", "Persian", 7, "Rules the room. Gentle with people, though.", 2, 3, 5, 2, 4);
const mango = cat(rohan, "Mango", "Indie", 4, "Ginger, white socks, very shy.", 4, 2, 2, 2, 3);
vaccinate(biscuit, 3);
vaccinate(pepper, 15); // overdue
vaccinate(noodle, 2);
vaccinate(zippy, 6);
vaccinate(duchess, 1);

const sunday = addMeetup({
  host: asha,
  title: "Sunbeam social at the cat café",
  description: "A slow afternoon at the cat café. Bring a carrier and a favourite toy.",
  venue: "Purrfect Brew café",
  city: "Pune",
  startsAt: inDays(3, 15),
  maxCats: 6,
  at: { lat: 18.5398, lng: 73.8951 },
});
const walk = addMeetup({
  host: rohan,
  title: "Harness walk in the garden",
  description: "Gentle harness practice for adventurous cats. Shady spot, quiet morning.",
  venue: "Empress Botanical Garden",
  city: "Pune",
  startsAt: inDays(5, 9),
  maxCats: 5,
  at: { lat: 18.5132, lng: 73.8872 },
});
db.prepare("UPDATE meetups SET requires_vaccination = 1 WHERE id = ?").run(walk);
addMeetup(
  {
    host: mira,
    title: "Senior cats tea party",
    description: "Quiet meetup for older, calmer cats and their humans.",
    venue: "Mira's living room",
    city: "Bengaluru",
    startsAt: inDays(8, 17),
    maxCats: 4,
    at: { lat: 12.9716, lng: 77.6408 },
  },
  true,
);
addRsvp.run(sunday, biscuit, asha);
addRsvp.run(sunday, noodle, leo);
addRsvp.run(walk, zippy, rohan);
addRsvp.run(walk, noodle, leo);

// A small meetup that's already full, so there's a waitlist to try.
const kittens = addMeetup({
  host: leo,
  title: "Kitten socialising hour",
  description: "Tiny group for young cats meeting others for the first time.",
  venue: "Koregaon Park lawn",
  city: "Pune",
  startsAt: inDays(4, 11),
  maxCats: 2,
  at: { lat: 18.5362, lng: 73.8939 },
});
addRsvp.run(kittens, noodle, leo);
addRsvp.run(kittens, zippy, rohan);
db.prepare("INSERT INTO meetup_announcements (meetup_id, body) VALUES (?, ?)").run(
  sunday,
  "We've booked the window corner, so there's sunshine for everyone. ☀️",
);

// One that already happened, so the demo account can try the after-meetup check-in.
const past = addMeetup({
  host: leo,
  title: "Rooftop catnip picnic",
  description: "Catnip, sunshine and a lot of rolling around.",
  venue: "Leo's building rooftop",
  city: "Pune",
  startsAt: inDays(-2, 16),
  maxCats: 6,
  at: { lat: 18.5365, lng: 73.894 },
});
addRsvp.run(past, biscuit, asha);
addRsvp.run(past, noodle, leo);

// Rohan's shy cat has gone missing near Asha's neighbourhood.
db.prepare(
  "INSERT INTO lost_cats (cat_id, owner_id, description, last_seen_at, lat, lng, geohash) VALUES (?, ?, ?, ?, ?, ?, ?)",
).run(mango, rohan, "Ginger with white socks and a green collar. Very shy, will hide rather than come to you.", inDays(-1, 19), 18.525, 73.86, geohash({ lat: 18.525, lng: 73.86 }, 7));

console.log("Seeded 4 owners, 6 cats, 5 meetups, 2 friendships and 1 lost cat alert.");
console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (Asha)`);
