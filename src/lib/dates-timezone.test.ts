// Before anything touches a Date: west of UTC, where UTC midnight is yesterday
process.env.TZ = "America/New_York";

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDateOnly, parseApiDate } from "./dates.ts";

test("a calendar day stays that day west of UTC", () => {
  assert.equal(new Date("2026-12-08").getDate(), 7); // the trap
  const day = parseApiDate("2026-12-08");
  assert.deepEqual([day.getFullYear(), day.getMonth(), day.getDate()], [2026, 11, 8]);
});

test("a timestamp keeps its instant", () => {
  const value = "2026-12-08T01:30:00.1234567+00:00";
  assert.equal(isDateOnly(value), false);
  assert.equal(parseApiDate(value).toISOString(), "2026-12-08T01:30:00.123Z");
});
