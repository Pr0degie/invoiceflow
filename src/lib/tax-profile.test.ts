import { test } from "node:test";
import assert from "node:assert/strict";
import { isTaxProfileComplete } from "./tax-profile.ts";

// The gate lives in invoice-api (InvoiceService.EnsureSenderProfileComplete).
// If this check is looser, "Finalize" is enabled and only fails on the server.
const complete = {
  taxNumber: "143/262/12345",
  street: "Musterstraße 1",
  postalCode: "80331",
  city: "München",
  country: "DE",
  phone: "+49 89 1234567",
};

test("a complete profile passes, with either tax id", () => {
  assert.equal(isTaxProfileComplete(complete), true);
  assert.equal(
    isTaxProfileComplete({ ...complete, taxNumber: null, vatId: "DE123456789" }),
    true
  );
});

test("every field the backend requires is required here", () => {
  for (const field of Object.keys(complete)) {
    assert.equal(
      isTaxProfileComplete({ ...complete, [field]: null }),
      false,
      `${field} missing`
    );
  }
  assert.equal(isTaxProfileComplete(undefined), false);
});
