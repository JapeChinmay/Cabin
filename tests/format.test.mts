import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWhen, meetupNotes } from "../src/lib/format.ts";

test("formatWhen displays local meetup dates and keeps two-digit minutes", () => {
  // The app stores wall-clock strings without offsets, so local rendering
  // should show the same hour regardless of the machine's time zone.
  assert.equal(formatWhen("2026-12-12T15:30"), "Sat, Dec 12 · 3:30 PM");
  assert.equal(formatWhen("2026-12-13T09:05"), "Sun, Dec 13 · 9:05 AM");
  assert.equal(formatWhen("2026-12-13T00:00"), "Sun, Dec 13 · 12:00 AM");
});

test("meetupNotes does not infer notes from missing or midrange ratings", () => {
  assert.deepEqual(meetupNotes({}), []);
  assert.deepEqual(meetupNotes({ skittishness: null, outgoingness: 4 }), []);
  assert.deepEqual(
    meetupNotes({ skittishness: 3, dominance: 3, outgoingness: 3, friendliness: 3 }),
    [],
  );
});

test("meetupNotes can return multiple cautions alongside an affirmative note", () => {
  const notes = meetupNotes({ skittishness: 4, dominance: 4, outgoingness: 5, friendliness: 4 });
  assert.deepEqual(notes.map(({ tone }) => tone), ["caution", "caution", "calm"]);
  assert.match(notes[0].text, /Easily startled/);
  assert.match(notes[1].text, /push other cats/);
  assert.match(notes[2].text, /Affectionate/);
});

test("the explorer note needs both high outgoingness and explicitly low skittishness", () => {
  const notes = meetupNotes({ outgoingness: 4, skittishness: 2 });
  assert.equal(notes.length, 1);
  assert.equal(notes[0].tone, "calm");
  assert.match(notes[0].text, /Confident explorer/);
  assert.deepEqual(meetupNotes({ outgoingness: 4, skittishness: 3 }), []);
  assert.deepEqual(meetupNotes({ outgoingness: 3, skittishness: 2 }), []);
  assert.deepEqual(meetupNotes({ outgoingness: 4 }), []);
});
