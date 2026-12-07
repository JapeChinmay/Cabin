import assert from "node:assert/strict";
import test from "node:test";
import { compactCount, POST_MAX, postLength, timeAgo } from "../src/lib/posts.ts";

const NOW = Date.parse("2026-12-07T12:00:00Z");

test("postLength counts an emoji as one character, like the composer", () => {
  assert.equal(postLength("cat"), 3);
  assert.equal(postLength("🐈"), 1);
  assert.equal(postLength("🐈‍⬛"), 3); // a joined emoji is several code points
  assert.equal(postLength("x".repeat(POST_MAX)), POST_MAX);
});

test("timeAgo gives short relative times, then a date", () => {
  assert.equal(timeAgo("2026-12-07 11:59:58", NOW), "now");
  assert.equal(timeAgo("2026-12-07 11:59:30", NOW), "30s");
  assert.equal(timeAgo("2026-12-07 11:48:00.123", NOW), "12m");
  assert.equal(timeAgo("2026-12-07 09:00:00", NOW), "3h");
  assert.equal(timeAgo("2026-12-05 12:00:00", NOW), "2d");
  assert.equal(timeAgo("2026-11-20 12:00:00", NOW), "20 Nov");
  assert.equal(timeAgo("2025-11-20 12:00:00", NOW), "20 Nov 2025");
  assert.equal(timeAgo("not a date", NOW), "");
});

test("timeAgo never shows negative times for clocks slightly ahead", () => {
  assert.equal(timeAgo("2026-12-07 12:00:30", NOW), "now");
});

test("compactCount shortens big numbers", () => {
  assert.equal(compactCount(0), "0");
  assert.equal(compactCount(999), "999");
  assert.equal(compactCount(1234), "1.2K");
  assert.equal(compactCount(34_000), "34K");
  assert.equal(compactCount(1_500_000), "1.5M");
});
