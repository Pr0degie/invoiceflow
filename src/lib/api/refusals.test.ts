import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REFUSAL_CODES, refusalCode } from "./refusals.ts";

test("a known code is read from the error body", () => {
  assert.equal(
    refusalCode({ error: "Unknown recipient country code: \"XX\".", code: "recipient_country_unknown" }),
    "recipient_country_unknown"
  );
});

test("no code, an unknown code or no body at all: the caller falls back", () => {
  // a sentence only: another error, or a backend from before the codes
  assert.equal(refusalCode({ error: "Too many requests." }), undefined);
  assert.equal(refusalCode({ error: "New rule.", code: "a_code_from_tomorrow" }), undefined);
  assert.equal(refusalCode({ error: "x", code: null }), undefined);
  assert.equal(refusalCode({ code: "toString" }), undefined);
  assert.equal(refusalCode(null), undefined);
  assert.equal(refusalCode("Bad gateway"), undefined);
});

// messages.test.ts compares en and de with each other, not with the codes
test("every code has its text, and no text is left over", () => {
  const en = JSON.parse(
    readFileSync(new URL("../../../messages/en.json", import.meta.url), "utf8")
  );
  assert.deepEqual(Object.keys(en.invoices.refusals).sort(), [...REFUSAL_CODES].sort());
});
