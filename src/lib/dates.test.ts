import { test } from "node:test";
import assert from "node:assert/strict";
import { isoDateFromToday, statsRange } from "./dates.ts";

test("today is the local calendar day", () => {
  assert.equal(isoDateFromToday(0, new Date(2026, 11, 8, 23, 59)), "2026-12-08");
});

test("offsets roll over month and year ends", () => {
  assert.equal(isoDateFromToday(14, new Date(2026, 11, 20, 9, 0)), "2027-01-03");
  assert.equal(isoDateFromToday(30, new Date(2027, 0, 31, 9, 0)), "2027-03-02");
});

test("each call reads the clock again", () => {
  // The invoice form's defaults were module constants once: a tab left open
  // over midnight kept yesterday as issue date.
  assert.equal(isoDateFromToday(0, new Date(2026, 11, 8, 23, 59)), "2026-12-08");
  assert.equal(isoDateFromToday(0, new Date(2026, 11, 9, 0, 1)), "2026-12-09");
});

test("stats ranges are local days, also in the first hour of the year", () => {
  const newYear = new Date(2027, 0, 1, 0, 30);
  assert.deepEqual(statsRange("ytd", newYear), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(statsRange("30d", newYear), { from: "2026-12-02", to: "2027-01-01" });
  assert.deepEqual(statsRange("12m", newYear), { from: "2026-01-01", to: "2027-01-01" });
  assert.deepEqual(statsRange("all", newYear), {});
});
