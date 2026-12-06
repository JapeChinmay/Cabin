/**
 * Fills the local database with a few owners, cats and meetups so there's something to look at.
 * Run with: npm run seed   (add -- --reset to wipe existing data first)
 */
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { openDb } from "../src/lib/db.ts";

const db = openDb();

if (process.argv.includes("--reset")) {
  db.exec("DELETE FROM sessions; DELETE FROM rsvps; DELETE FROM meetups; DELETE FROM cats; DELETE FROM owners;");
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
  `INSERT INTO cats (owner_id, name, breed, age_years, notes,
     skittishness, outgoingness, dominance, spontaneity, friendliness)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const addMeetup = db.prepare(
  "INSERT INTO meetups (host_id, title, description, venue, city, starts_at, max_cats) VALUES (?, ?, ?, ?, ?, ?, ?)",
);
const addRsvp = db.prepare("INSERT INTO rsvps (meetup_id, cat_id, owner_id) VALUES (?, ?, ?)");

const owner = (name: string, city: string, bio: string) =>
  Number(addOwner.run(name, city, bio, `seed-${randomUUID()}`).lastInsertRowid);
// traits: [skittishness, outgoingness, dominance, spontaneity, friendliness], each 1–5
type Traits = [number, number, number, number, number];
const cat = (ownerId: number, ...rest: [string, string, number, string, ...Traits]) =>
  Number(addCat.run(ownerId, ...rest).lastInsertRowid);

// Demo login for local development only (same format as src/lib/auth.ts hashPassword).
export const DEMO_EMAIL = "demo@cabin.test";
export const DEMO_PASSWORD = "cabin-demo-123";
const salt = randomBytes(16);
const demoHash = `scrypt$${salt.toString("hex")}$${scryptSync(DEMO_PASSWORD, salt, 64).toString("hex")}`;

const asha = owner("Asha", "Pune", "Two indies, one very loud.");
db.prepare("UPDATE owners SET email = ?, password_hash = ? WHERE id = ?").run(DEMO_EMAIL, demoHash, asha);
const leo = owner("Leo", "Pune", "Foster parent, always has kittens around.");
const mira = owner("Mira", "Bengaluru", "");

const biscuit = cat(asha, "Biscuit", "Indie", 3, "Will steal your hair ties.", 1, 5, 2, 4, 4);
cat(asha, "Pepper", "Indie", 5, "Prefers watching from a shelf.", 4, 2, 1, 1, 3);
const noodle = cat(leo, "Noodle", "Siamese mix", 1, "Fully vaccinated, loves wand toys.", 2, 4, 2, 5, 5);
cat(mira, "Duchess", "Persian", 7, "Rules the room. Gentle with people, though.", 2, 3, 5, 2, 4);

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
console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (Asha)`);
