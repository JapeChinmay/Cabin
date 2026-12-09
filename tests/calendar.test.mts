import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, catDay, clampDay, clampStamp, monthCells, outOfRange, timeLabel } from "../src/components/calendar/dates.ts";

test("monthCells gives six Sunday-first weeks around the month", () => {
  const cells = monthCells(2026, 11); // December 2026 starts on a Tuesday
  assert.equal(cells.length, 42);
  assert.equal(cells[0].key, "2026-11-29");
  assert.equal(cells[0].weekday, 0);
  assert.equal(cells[2].key, "2026-12-01");
  assert.equal(cells.filter((c) => c.inMonth).length, 31);
});

test("addDays and addMonths roll over months and keep the day inside short months", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-15", -12), "2025-12-15");
});

test("min and max accept days or full stamps and compare by day", () => {
  assert.equal(outOfRange("2026-12-08", "2026-12-09T10:30"), true);
  assert.equal(outOfRange("2026-12-09", "2026-12-09T10:30"), false);
  assert.equal(outOfRange("2026-12-10", undefined, "2026-12-09"), true);
  assert.equal(clampDay("2026-12-01", "2026-12-09T10:30"), "2026-12-09");
});

test("clampStamp keeps the time inside the allowed range on the edge day", () => {
  assert.equal(clampStamp("2026-12-09", "08:00", "2026-12-09T10:30"), "2026-12-09T10:30");
  assert.equal(clampStamp("2026-12-09", "23:00", undefined, "2026-12-09T18:05"), "2026-12-09T18:05");
  assert.equal(clampStamp("2026-12-10", "08:00", "2026-12-09T10:30"), "2026-12-10T08:00");
});

test("timeLabel and cat days", () => {
  assert.equal(timeLabel("00:05"), "12:05 AM");
  assert.equal(timeLabel("14:00"), "2:00 PM");
  assert.equal(catDay("2027-08-08"), "International Cat Day");
  assert.equal(catDay("2027-08-09"), null);
});
