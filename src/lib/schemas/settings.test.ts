import { test } from "node:test";
import assert from "node:assert/strict";
import { profileSchema, taxSchema } from "./settings.ts";

const valid = {
  taxNumber: "143/262/12345",
  vatId: "DE 123 456 789",
  isSmallBusiness: true,
  street: "Musterstraße 1",
  postalCode: "80331",
  city: "München",
  country: "Deutschland",
  phone: "+49 89 1234567",
  iban: "DE89 3704 0044 0532 0130 00",
  bic: "COBA DE FF XXX",
  bankName: "Commerzbank",
};

function messages(input: unknown): string[] {
  const result = taxSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${String(i.path[0])} ${i.message}`);
}

test("identifiers are sent without the spaces they were typed with", () => {
  const values = taxSchema.parse(valid);
  assert.equal(values.vatId, "DE123456789");
  assert.equal(values.iban, "DE89370400440532013000");
  assert.equal(values.bic, "COBADEFFXXX");
});

test("a value beyond the API's limit names its field and the limit", () => {
  assert.deepEqual(messages({ ...valid, phone: "1".repeat(31) }), ["phone tooLong:30"]);
  assert.deepEqual(messages({ ...valid, bic: "A".repeat(12) }), ["bic tooLong:11"]);
  assert.deepEqual(messages({ ...valid, iban: "DE12" }), ["iban iban"]);
});

test("the composed sender address has a limit of its own", () => {
  assert.deepEqual(
    messages({ ...valid, street: "s".repeat(150), city: "c".repeat(60) }),
    ["street addressTooLong:200"]
  );
});

test("the name needs two characters, not counting spaces", () => {
  assert.equal(profileSchema.safeParse({ name: " A " }).success, false);
  assert.deepEqual(profileSchema.parse({ name: " Al " }), { name: "Al" });
  assert.equal(profileSchema.safeParse({ name: "x".repeat(201) }).success, false);
});
