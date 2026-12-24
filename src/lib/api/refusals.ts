/**
 * Why invoice-api refused to finalize, reopen or cancel an invoice: the `code`
 * next to the English `error` sentence (docs/api-contract.md, "Error shape").
 * Each has its text under `invoices.refusals` in messages/.
 */
export const REFUSAL_CODES = [
  "issue_date_in_future",
  "issue_date_not_in_current_year",
  "issue_date_not_in_number_year",
  "service_date_missing",
  "sender_profile_incomplete",
  "recipient_incomplete",
  "sender_country_unknown",
  "recipient_country_unknown",
  "invoice_not_draft",
  "invoice_already_draft",
  "invoice_not_reopenable",
  "cancellation_not_reopenable",
  "invoice_paid",
  "invoice_not_finalized",
  "invoice_already_cancelled",
  "cancellation_not_cancellable",
] as const;

export type RefusalCode = (typeof REFUSAL_CODES)[number];

/** The code of an error body, or undefined if there is none this version knows. */
export function refusalCode(body: unknown): RefusalCode | undefined {
  const code = (body as { code?: unknown } | null | undefined)?.code;
  return REFUSAL_CODES.find((known) => known === code);
}
