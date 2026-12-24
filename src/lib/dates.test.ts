import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isIssueDateAllowed,
  isoDateFromToday,
  issueDateRange,
  proposedIssueDate,
  reopenedIssueDate,
  statsRange,
} from "./dates.ts";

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

test("the issue date starts with the current year", () => {
  assert.deepEqual(issueDateRange(null, "2027-01-15"), { min: "2027-01-01", numberYear: null });
  assert.deepEqual(issueDateRange(undefined, "2026-12-23"), { min: "2026-01-01", numberYear: null });
});

test("a reopened invoice may go back to the year of its number", () => {
  assert.deepEqual(issueDateRange("2026-004", "2027-01-15"), { min: "2026-01-01", numberYear: "2026" });
  assert.deepEqual(issueDateRange("INV-2026-0004", "2027-01-15"), { min: "2026-01-01", numberYear: "2026" });
  // same year: nothing beyond the rule for every invoice
  assert.deepEqual(issueDateRange("2027-001", "2027-01-15"), { min: "2027-01-01", numberYear: null });
});

test("the finalize date is a day of the current year up to today", () => {
  const today = "2026-12-24";
  assert.equal(isIssueDateAllowed("2026-01-01", null, today), true);
  assert.equal(isIssueDateAllowed(today, null, today), true);
  assert.equal(isIssueDateAllowed("2026-12-25", null, today), false);
  assert.equal(isIssueDateAllowed("2025-12-31", null, today), false);
  // what a date input holds while it is typed or cleared
  assert.equal(isIssueDateAllowed("", null, today), false);
  assert.equal(isIssueDateAllowed("0026-12-24", null, today), false);
});

test("a reopened invoice may be finalized in its number's year, not in between", () => {
  const today = "2027-01-15";
  assert.equal(isIssueDateAllowed("2026-12-10", "2026-004", today), true);
  assert.equal(isIssueDateAllowed("2025-12-31", "2026-004", today), false);
  assert.equal(isIssueDateAllowed("2027-01-16", "2026-004", today), false);
  // the API refuses 2026 for a 2025 number
  assert.equal(isIssueDateAllowed("2026-06-01", "2025-004", today), false);
});

test("the dialog proposes the given date within the limits, otherwise today", () => {
  const today = "2027-01-15";
  assert.equal(proposedIssueDate("2027-01-10", null, today), "2027-01-10");
  assert.equal(proposedIssueDate("2027-01-20", null, today), today);
  assert.equal(proposedIssueDate("2026-12-10", null, today), today);
  assert.equal(proposedIssueDate("2026-12-10", "2026-004", today), "2026-12-10");
  assert.equal(proposedIssueDate(undefined, "2026-004", today), today);
});

test("only a reopened draft brings its stored issue date along", () => {
  assert.equal(reopenedIssueDate({ number: "2026-004", issueDate: "2026-12-10" }), "2026-12-10");
  assert.equal(reopenedIssueDate({ number: null, issueDate: "2026-12-10" }), undefined);
});
