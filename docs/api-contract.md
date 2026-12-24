# API Contract — SOURCE OF TRUTH

Backend: `invoice-api` (ASP.NET Core 10). Separate repo at `../invoice-api/`.

**Never invent fields or endpoints. If it's not listed here, ask — don't fake it.**

> **Invoice numbers are scoped per user** (unique on `(UserId, Number)`), assigned
> **only at finalization** from a per-year sequence: `{year}-{NNN}` (e.g. `2026-001`,
> counter resets each year). Drafts have `number: null`. Numbers are never reused;
> legacy invoices may still carry the old `INV-{year}-{NNNN}` format.

---

## Base URL

| Env | URL |
|---|---|
| Local dev | `http://localhost:8080` — start with `docker compose up` in `../invoice-api/` |
| Production | Coolify (Hetzner) — set `API_BASE_URL` (runtime) on the frontend service; full checklist in `../invoice-api/docs/deploy.md` |

---

## Authentication

All endpoints except `/health` and the anonymous ones under `/api/auth/*` require
the header below. `/api/auth/me` and `/api/auth/change-password` are not anonymous:
```
Authorization: Bearer <jwt>
```

Browser code never sends this header itself — client calls go through the
frontend auth proxy (`/api/backend/...` → `src/app/api/backend/[...path]/route.ts`),
which injects it server-side. See `docs/auth.md`.

---

## Auth Endpoints

```
POST   /api/auth/register              { name, email, password, locale? } → 201 MessageResponse  (NO session — see below)
POST   /api/auth/login                 { email, password }               → AuthResponse | 403 email_not_verified
POST   /api/auth/refresh               { refreshToken }                  → AuthResponse
POST   /api/auth/forgot-password       { email, locale? }                → 200 MessageResponse   (always, generic)
POST   /api/auth/reset-password        { token, newPassword }            → 204
POST   /api/auth/verify-email          { token }                         → 204
POST   /api/auth/resend-verification   { email, locale? }                → 200 MessageResponse   (always, generic)
GET    /api/auth/me                                                      → UserDto
PATCH  /api/auth/me                    (any subset of UserDto's editable fields) → UserDto
DELETE /api/auth/me                                                      → 204   (deletes the account) | 403 demo_account_readonly
POST   /api/auth/change-password       { currentPassword, newPassword }  → 204 | 403 demo_account_readonly
POST   /api/auth/logout                { refreshToken }                  → 204
```

`DELETE /api/auth/me` answers `204` in both of its cases: an account without
numbered invoices is deleted outright (drafts and refresh tokens with it); one
that owns numbered invoices is anonymized instead, and the invoices with their
archived PDF/XML stay for the retention period (§ 147 AO, ADR 0005 in
invoice-api). Either way the session is dead afterwards (`401`).

`AuthResponse`: `{ token, refreshToken, expiresAt, user: UserDto }`
`MessageResponse`: `{ message: string }` (German, human-readable — safe to show as-is)

### Registration & e-mail verification (changed in Prompt 18a)

**Registration no longer logs the user in.** `POST /register` creates an
*unverified* account, e-mails a verification link, and returns `201 { message }`
— **no token, no session**. Flow the frontend must implement:

1. `register` → show a "check your inbox" screen (offer *resend*).
2. The e-mail links to `{FRONTEND_BASE_URL}/{locale}/verify-email?token=…`. That page
   calls `POST /verify-email { token }` → `204`, then routes to login.
3. `POST /login` on an unverified account returns **`403 { "error": "email_not_verified" }`**
   — surface a clear "please verify first" message with a resend action.
   (All other bad logins stay `401 { "error": "Invalid credentials." }`.)

- `register` on a duplicate e-mail → `409 { error }` (unchanged).
- `POST /resend-verification { email }` → always `200` with the **same generic
  message** whether or not the address exists / is already verified. Never reveals
  account state.

**`locale` (optional, Prompt 18c)** — `register`, `forgot-password` and
`resend-verification` accept a `locale` of `"de"` or `"en"`. It (a) picks the
language of the mail and (b) is embedded as an explicit path segment in the link:
`{FRONTEND_BASE_URL}/{locale}/verify-email?token=…` and
`…/{locale}/reset-password?token=…` — **always prefixed, even for the default
locale**. Anything other than `de`/`en` (or omitting the field) falls back to
`de`. Send the active next-intl locale (`useLocale()` / server equivalent). The
backend normalizes against the allowlist, so an unexpected value is harmless.

### Password reset (new in Prompt 18a)

1. `POST /forgot-password { email }` → **always** `200` with a generic message
   (identical for known/unknown addresses). The response time is close but not
   equal: a known address costs one more database write (accepted, ADR 0006). If
   the account exists, an e-mail links to `{FRONTEND_BASE_URL}/{locale}/reset-password?token=…`.
2. That page collects a new password and calls `POST /reset-password { token, newPassword }`
   → `204`. `newPassword` has the same rule as register (**min 8, max 128 chars** —
   BCrypt only evaluates the first 72 bytes; the cap applies to register and
   change-password too).
3. On success **all refresh tokens are revoked** — any other active session is
   logged out. The frontend should route to login afterwards.

- Reset/verify tokens are single-use and time-boxed (**reset 1 h, verify 24 h**).
  A used, expired, wrong, or superseded token → `400 { "error": "invalid_or_expired_token" }`.
  Requesting a new link invalidates the previous one.

`POST /change-password` (signed in) revokes the refresh tokens of all **other**
sessions; the session that sends the request goes on. The API recognizes it by
the `sid` claim of the access token, the client has nothing to send for it.

```typescript
interface UserDto {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  defaultSenderName: string | null;    // prefill for new invoices
  defaultSenderAddress: string | null;
  // Sender tax profile (§ 14 Abs. 4 UStG). Finalizing an invoice requires
  // street+postalCode+city+country+phone AND (taxNumber OR vatId) — 409 otherwise.
  taxNumber: string | null;            // Steuernummer
  vatId: string | null;                // USt-IdNr.
  isSmallBusiness: boolean;            // Kleinunternehmer § 19 UStG (default true for new users)
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;                // BT-42 seller contact — REQUIRED to finalize (E-Rechnung)
  iban: string | null;                 // bank details for the PDF footer (optional)
  bic: string | null;
  bankName: string | null;
}
```

`PATCH /api/auth/me` semantics per field: **null/absent = unchanged, `""` = clear**
— except `name`, which cannot be cleared (`""` → 400).
`id`, `email` and `createdAt` are not editable. IBAN is normalized (spaces
stripped, uppercased) and format-validated → 400.

Max lengths (→ 400 beyond): `name` 2–200, `defaultSenderName` 200,
`defaultSenderAddress` 200, `taxNumber` 50, `vatId` 20, `street` 200,
`postalCode` 20, `city` 100, `country` 100, `phone` 30, `iban` 34, `bic` 11,
`bankName` 100.

Refresh tokens are single-use (rotated on every refresh) with a **60 s grace
window**: re-sending a token rotated <60 s ago returns the *same* successor
tokens (concurrent-refresh safe). Reuse **after** 60 s revokes all of the
user's refresh tokens (theft signal) → 401.

### Rate limits

Fixed one-minute windows, `429` when exceeded:

| Endpoints | Limit | Bucket |
|---|---|---|
| `register`, `login`, `change-password`, `forgot-password`, `reset-password`, `verify-email`, `resend-verification` | 5 / min | client IP |
| `refresh`, `logout` | 60 / min | client IP |
| everything under `/api/invoices` | 100 / min | user |

`GET`/`PATCH`/`DELETE /api/auth/me` carry no limit of their own. The client IP
is taken from `X-Forwarded-For`, which the API only trusts from private-network
peers — the frontend forwards it on every server-side auth call
(`src/lib/auth/client-ip.ts`).

---

## Invoice Endpoints

All return the entity directly — not wrapped in `{ invoice }` or `{ data }`.

```
GET    /api/invoices                    → Invoice[]   ← flat array, PAGINATED:
  ?page=<n> (default 1) & ?pageSize=<n> (default 25, max 100); no total count —
  read pages until one comes back shorter than pageSize
  ?status=Draft|Finalized|Paid|Cancelled|Overdue   ← "Overdue" is a VIRTUAL filter
                                                      (Finalized past due date)
  ?search=<text>      ← substring of the invoice number or the recipient name,
                        case-insensitive

POST   /api/invoices                    → Invoice     (status starts as Draft, number: null)
GET    /api/invoices/{id}               → Invoice
PUT    /api/invoices/{id}               → Invoice     (Draft only — 409 otherwise)

  Status rules also hold for concurrent requests on one invoice (double click,
  edit during a finalization): the request that comes second gets the same 409
  as if it had been sent a moment later. PUT and /finalize wait for each other,
  so the archived PDF/XML always matches the stored invoice; of two edits of one
  draft, the later one wins.

POST   /api/invoices/{id}/finalize      → Invoice     (Draft only)
  body (OPTIONAL): { issueDate?: "YYYY-MM-DD" }
  Sets the legal Ausstellungsdatum: today by default, or the explicit issueDate
  (400 if in the future or before the current year, Europe/Berlin; a reopened
  invoice may also carry a date in the year of the number it keeps, see below).
  dueDate shifts to keep the draft's payment-term span
  (dueDate − issueDate, clamped to ≥ 0). The invoice-number year derives from
  the FINAL issueDate. Assigns the sequential number, snapshots isSmallBusiness
  (§ 19 → taxRate forced to 0), renders + archives the PDF, sets status
  Finalized. Also generates + archives the legally binding E-Rechnung
  (XRechnung 3.0, EN 16931 CII XML) — see /xml below. 409 when: not a Draft,
  sender tax profile incomplete (now also requires phone), no service
  date/period, OR the recipient lacks a structured address (street+postalCode
  +city) or email (BT-49), OR a country is unknown: recipientCountryCode has to
  be a two-letter ISO 3166-1 code, the profile's country one of those or the
  German/English name of a DACH country. buyerReference defaults to "-", an
  empty recipient country to "DE".
  Afterwards the invoice is IMMUTABLE — corrections go through /cancel
  (or, ONLY before dispatch, /reopen).
  Re-finalizing a reopened invoice REUSES its existing number (no new draw
  from the sequence) and re-archives the PDF. Its issueDate may lie in the
  current year or in the year of that number: 2026-004, reopened in January
  2027, can keep a 2026 date. Any other year → 400.

POST   /api/invoices/{id}/reopen        → Invoice     (Finalized only)
  Audited GoBD exception (ADR 0003 in invoice-api): resets Finalized → Draft
  for corrections BEFORE the invoice is sent to the recipient. The invoice
  keeps its number; the number sequence is untouched. The archived PDF is
  discarded (re-archived at re-finalization) and an append-only audit entry
  is written. 400 if already a Draft; 409 for Paid, Cancelled and
  Cancellation invoices (those are corrected via /cancel + new invoice).

POST   /api/invoices/{id}/cancel        → Invoice     (the new Stornorechnung)
  Finalized only (Paid must be set back to Finalized first — 409 otherwise).
  One storno per invoice: concurrent calls (double click) → one 200, the rest 409.
  Creates a Cancellation-type invoice (own sequential number, negated amounts,
  reference to the original) and sets the original to Cancelled (terminal).

PATCH  /api/invoices/{id}/status        → Invoice     (409 on a forbidden transition)
  body: { status: "Finalized"|"Paid" }
  allowed transitions:
    Finalized → Paid
    Paid      → Finalized      (undo path; paidAt survives Paid→Finalized→Paid)
  Draft→Finalized only via /finalize; Cancelled only via /cancel.
  paidAt is set on first Paid, cleared when the invoice is cancelled.

DELETE /api/invoices/{id}                             (Draft only — 409 otherwise)
  Reopened drafts (number already assigned) can NOT be deleted (409) —
  deleting would tear a gap into the number sequence. Re-finalize instead.
GET    /api/invoices/{id}/pdf           → application/pdf (binary)
  Finalized/Paid/Cancelled: the PDF archived at finalization (GoBD — never
  re-rendered). Draft: live preview with an ENTWURF watermark.

GET    /api/invoices/{id}/xml           → application/xml (binary; E-Rechnung)
  The XRechnung 3.0 (EN 16931 CII) XML archived at finalization. Draft → 409
  (drafts have no legal E-Rechnung). Legacy invoices finalized before E-Rechnung
  support are backfilled on demand ONLY if they carry structured recipient data
  + email and a seller phone; otherwise 409 names what's missing.
  Storno invoices are type 384 (Corrected invoice) with negative totals and
  reference the original in BT-25; § 19 invoices use tax category E (0 %).
```

---

## Stats Endpoint

```
GET /api/invoices/stats?from=<iso>&to=<iso>
  Both optional: to defaults to today (calendar day in Europe/Berlin), from to
  one year before today. monthlyRevenue always covers the 12 months ending
  with the month of to, whatever from is.
  from > to → 400. A range longer than 5 years is cut to the 5 years before to.
→ {
    totalOutstanding: number,     // Finalized (unpaid); Cancellation invoices excluded
    totalPaid: number,
    totalDraft: number,
    overdueCount: number,         // subset of finalizedCount past its due date
    draftCount: number,
    finalizedCount: number,
    paidCount: number,
    monthlyRevenue: [{ month: "2026-01", paid: number, finalized: number }],
    topRecipients:  [{ name: string, total: number, count: number }]
  }
```

---

## Invoice Schema

```typescript
type InvoiceStatus = "Draft" | "Finalized" | "Paid" | "Cancelled";
// NOTE: "Overdue" is NOT a status — it is derived server-side as isOverdue
// (Finalized + past due date) and accepted as a virtual ?status= filter value.
type InvoiceType   = "Invoice" | "Cancellation";  // Cancellation = Stornorechnung
type LineItemUnit  = "h" | "flat" | "piece" | "day";  // what the form offers — the API
                     // stores any string up to 20 chars (default "h")

interface LineItem {
  id?: string;           // present on existing items only
  description: string;
  quantity: number;      // negative on Cancellation invoices
  unit: LineItemUnit;
  unitPrice: number;
  total: number;         // computed server-side; field is "total" not "lineTotal"
  displayMode: "AsEntered" | "FlatRate";  // see lineItems below; default AsEntered
}

interface Invoice {
  id: string;            // UUID
  number: string | null; // null while Draft; "2026-001" after finalization
  status: InvoiceStatus;
  type: InvoiceType;
  isOverdue: boolean;    // derived: Finalized ∧ dueDate < today (never on drafts/stornos)
  senderName: string;
  senderAddress: string; // multiline, \n-separated
  recipientName: string;
  recipientAddress: string;      // legacy free-text; server composes it from the structured fields below
  // Structured recipient (buyer) data — for the E-Rechnung. Nullable on drafts /
  // legacy invoices; street+postalCode+city+email enforced at finalization.
  recipientStreet: string | null;
  recipientPostalCode: string | null;
  recipientCity: string | null;
  recipientCountryCode: string | null;  // ISO 3166-1 alpha-2, defaults to "DE"
  recipientEmail: string | null;        // BT-49 buyer electronic address
  recipientVatId: string | null;        // BT-48 (optional)
  buyerReference: string | null;        // BT-10; defaults to "-" at finalize
  taxRate: number;       // 0.19 = 19%; § 19 forces 0 at finalization
  isSmallBusiness: boolean; // § 19 snapshot taken at finalization
  currency: string;      // "EUR"
  lineItems: LineItem[];  // ALWAYS in input order — the API stores a per-item
                          // Position (array index at create/update) and sorts
                          // every response by it; send arrays in display order.
                          // Each item carries displayMode: "AsEntered" | "FlatRate".
                          // FlatRate is DISPLAY-ONLY: PDF + detail view render the
                          // position as 1 × pauschal × line total; the stored
                          // quantity/unit/unitPrice stay untouched and drive totals.

  subtotal: number;      // computed (net)
  taxAmount: number;     // computed (0 for Kleinunternehmer)
  total: number;         // computed (gross; = subtotal when § 19)
  issueDate: string;     // "YYYY-MM-DD"
  dueDate: string;       // "YYYY-MM-DD"
  // Leistungsdatum OR Leistungszeitraum — exactly one form; required to finalize
  serviceDate: string | null;
  servicePeriodStart: string | null;
  servicePeriodEnd: string | null;
  paidAt: string | null; // "YYYY-MM-DD"
  notes: string | null;
  // Storno cross-references:
  cancellationOfId: string | null;      // on Cancellation invoices: the original's id
  cancellationOfNumber: string | null;  // …and its number (snapshot)
  cancelledByNumber: string | null;     // on Cancelled originals (detail GET only)
  createdAt: string;
  updatedAt: string;
}
```

### Request limits (create/update body)

Enforced by model validation → `400` naming the field. Limits with a matching
DB column mirror its length.

| Field | Max |
|---|---|
| `senderName`, `recipientName` | 200 chars |
| `senderAddress`, `recipientAddress` | 500 chars |
| `recipientStreet` / `recipientPostalCode` / `recipientCity` | 200 / 20 / 100 chars |
| `recipientCountryCode` | 2 chars |
| `recipientEmail` | 256 chars |
| `recipientVatId` / `buyerReference` | 20 / 50 chars |
| `currency` | 3 chars |
| `notes` | 4000 chars |
| `lineItems` | 1–200 items |
| `lineItems[].description` / `unit` | 2000 / 20 chars |
| `lineItems[].quantity` | 0.001 – 1,000,000 |
| `lineItems[].unitPrice` | 0 – 10,000,000 |

Auth bodies: e-mail 256, name 200, passwords 128 (login included), tokens 256,
`locale` 10 chars. Any request body over **2 MB** is rejected with `413`.

---

## Error shape

Every error response is JSON `{ "error": "<message>" }` — whichever part of the
API rejects the request. `error` is a human-readable English sentence, or a
stable code where the client has to branch on it: `email_not_verified`,
`demo_account_readonly`, `invalid_or_expired_token`, `invalid_current_password`,
`validation_failed`. Match on the codes only; sentences may be reworded.

A refusal of `/finalize`, `/reopen` or `/cancel` keeps its sentence and names
the reason in a second field, `{ "error": "<sentence>", "code": "<reason>" }`.
The frontend shows its own text for it (`src/lib/api/refusals.ts`,
`invoices.refusals` in `messages/`). Every other error has no `code`; an unknown
one falls back to the sentence.

| `code` | Status | Call |
|---|---|---|
| `issue_date_in_future` | 400 | finalize |
| `issue_date_not_in_current_year` | 400 | finalize |
| `issue_date_not_in_number_year` (reopened invoice) | 400 | finalize |
| `service_date_missing` | 409 | finalize |
| `sender_profile_incomplete` | 409 | finalize |
| `recipient_incomplete` | 409 | finalize |
| `sender_country_unknown` | 409 | finalize |
| `recipient_country_unknown` | 409 | finalize |
| `invoice_not_draft` | 409 | finalize |
| `invoice_already_draft` | 400 | reopen |
| `invoice_not_reopenable` (Paid, Cancelled) | 409 | reopen |
| `cancellation_not_reopenable` | 409 | reopen |
| `invoice_paid` | 409 | cancel |
| `invoice_not_finalized` | 409 | cancel |
| `invoice_already_cancelled` (lost a race) | 409 | cancel |
| `cancellation_not_cancellable` | 409 | cancel |


| Status | When | `error` |
|---|---|---|
| `400` | rule violated in the service layer | sentence, or `invalid_or_expired_token` / `invalid_current_password` |
| `400` | validation or binding failed (see below) | `validation_failed` |
| `401` | wrong credentials, dead refresh token | `Invalid credentials.` / `Invalid or expired refresh token.` |
| `401` | missing, expired or invalid Bearer token; deleted account | `Unauthorized.` / `User not found.` |
| `403` | | `email_not_verified` / `demo_account_readonly` / `Forbidden.` |
| `404` | resource not found; unknown route; `id` that is not a GUID | sentence / `Not found.` |
| `405` | wrong HTTP method | `Method not allowed.` |
| `409` | conflict (non-draft edit/delete, delete of a reopened draft that owns a number, forbidden status transition, finalize with incomplete tax profile or missing service date, cancel of a non-Finalized invoice, reopen of a Paid/Cancelled/Cancellation invoice, email already registered) | sentence |
| `413` | body over 2 MB | `Request body too large.` |
| `415` | body not sent as `application/json` | `Unsupported media type.` |
| `429` | rate-limited (no `Retry-After` header) | `Too many requests.` |
| `500` | unexpected failure — details only in the server log | `An unexpected error occurred.` |

**Validation errors** — a body or query that fails validation or binding (the
limits above, a missing required field, a malformed e-mail, malformed JSON, a
wrong JSON type, an unknown enum value, a non-numeric `page`) additionally
carries the offending fields:

```json
{
  "error": "validation_failed",
  "errors": { "lineItems[0].quantity": ["<message>"] }
}
```

Keys are the names the client sent: the camelCase JSON path of the field
(`email`, `lineItems[0].quantity`), the query parameter name (`page`), or `$`
for the body as a whole (empty or unreadable body). Values are English
messages; for unreadable JSON the message is the generic
`The input was not valid.`. `errors` only exists on `validation_failed`.

There is no problem-details object (`type`/`title`/`status`/`traceId`) and no
empty error body any more.

> Applies from invoice-api PR #8 (`fix/uniform-error-shape`). Before it,
> validation errors came back as ASP.NET's problem-details object and the
> middleware `401` and every `429` had an empty body. `openapi.json` and the
> generated types describe the new shape since 2026-12-08 (`ErrorResponse`)
> and the `errors` map since 2026-12-23 (`ValidationErrorResponse`, the 400 of
> every operation that takes a body or query parameters).

---

## Input handling

- `GET /api/invoices`: `page` below 1 is treated as 1 and very large values
  are capped.
- Create/update round on input: `quantity` to 4 decimals, `unitPrice` to 2,
  `taxRate` to 4 — what the response echoes is what is stored.
- Amounts in cents (line total, tax, invoice total) are rounded commercially:
  an exact half cent rounds away from zero (0.825 → 0.83).
- `lineItems[].displayMode` outside `AsEntered | FlatRate` (e.g. a bare
  integer) → 400.
- `register`, `login`, `forgot-password`, `resend-verification` trim the
  e-mail address.
- `PATCH /api/auth/me`: an empty or whitespace-only `name` → 400.
- Stats `from`/`to`: a plain date (`2026-12-08`) is taken as that calendar day;
  only values with an offset are converted to their UTC day.

---

## What the API does NOT have

Do not build UI for these — no placeholder either unless explicitly asked:

- Customer entity (recipient is free text)
- Partial payments or payment history
- Dunning / reminder stages
- Recurring invoices
- Multi-currency conversion
- Team / workspace features
- File attachments

---

## TypeScript Types

Types are generated from the OpenAPI spec. **Never hand-write them.**

```bash
# Fetch spec (requires API running locally):
curl http://localhost:8080/swagger/v1/swagger.json > openapi.json

# Regenerate types:
npm run api:types
```

Generated output: `src/lib/api/schema.d.ts`
