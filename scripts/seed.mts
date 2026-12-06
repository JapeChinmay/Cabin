/**
 * Fills the local database with a few owners, cats and meetups so there's something to look at.
 * Run with: npm run seed   (add -- --reset to wipe existing data first)
 */
import { randomUUID } from "node:crypto";
import { openDb } from "../src/lib/db.ts";

const db = openDb();

if (process.argv.includes("--reset")) {
  db.exec("DELETE FROM rsvps; DELETE FROM meetups; DELETE FROM cats; DELETE FROM owners;");
  console.log("Cleared existing data.");
}

function inDays(days: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}

const addOwner = db.prepare("INSERT INTO owners (name, city, bio, token) VALUES (?, ?, ?, ?)");
const addCat = db.prepare(
  "INSERT INTO cats (owner_id, name, breed, age_years, temperament, notes) VALUES (?, ?, ?, ?, ?, ?)",
);
const addMeetup = db.prepare(
  "INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const addRsvp = db.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");

const owner = (name: string, city: string, bio: string) =>
  Number(addOwner.run(name, city, bio, `seed-${randomUUID()}`).lastInsertRowid);
const cat = (ownerId: number, ...rest: [string, string, number, string, string]) =>
  Number(addCat.run(ownerId, ...rest).lastInsertRowid);

const asha = owner("Asha", "Pune", "Two indies, one very loud.");
const leo = owner("Leo", "Pune", "Foster parent, always has kittens around.");
const mira = owner("Mira", "Bengaluru", "");

const biscuit = cat(asha, "Biscuit", "Indie", 3, "playful", "Will steal your hair ties.");
cat(asha, "Pepper", "Indie", 5, "calm", "Prefers watching from a shelf.");
const noodle = cat(leo, "Noodle", "Siamese mix", 1, "curious", "Fully vaccinated, loves wand toys.");
cat(mira, "Duchess", "Persian", 7, "bossy", "Rules the room. Gentle, though.");

const sunday = Number(
  addMeetup.run(
    asha,
    "Sunbeam social at the cat café",
    "A slow afternoon at the cat café. Bring a carrier and a favourite toy.",
    "Purrfect Brew café",
    "Pune",
    inDays(3, 15),
    6,
  ).lastInsertRowid,
);
addMeetup.run(
  mira,
  "Senior cats tea party",
  "Quiet meetup for older, calmer cats and their humans.",
  "Mira's living room",
  "Bengaluru",
  inDays(8, 17),
  4,
);
addRsvp.run(sunday, biscuit, asha);
addRsvp.run(sunday, noodle, leo);

console.log("Seeded 3 owners, 4 cats and 2 meetups.");
