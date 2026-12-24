# State Management — Conventions

---

## Server state: TanStack Query

All server data goes through `@tanstack/react-query`. No Redux, no Zustand.

### Query key structure

Centralized in `src/lib/api/query-keys.ts`:

```ts
export const queryKeys = {
  invoices: {
    all: ["invoices"] as const,
    lists: () => [...queryKeys.invoices.all, "list"] as const,
    list: (filters: InvoiceListFilters) => [...queryKeys.invoices.lists(), filters] as const,
    details: () => [...queryKeys.invoices.all, "detail"] as const,
    detail: (id: string) => [...queryKeys.invoices.details(), id] as const,
  },
  stats: (range: StatsRange) => ["stats", range] as const,
  me: ["me"] as const,
} as const;
```

### Stale-time defaults

| Query | staleTime |
|---|---|
| Invoice list | 30 s |
| Single invoice | 10 s |
| Stats | 60 s |
| Current user (`me`) | 60 s |

### Mutations

- Always invalidate affected query keys after success — not `queryClient.clear()`.
- Optimistic updates for status changes (feels instant, rolls back on error).
- Example: `useUpdateInvoiceStatus` in `src/lib/api/hooks/useInvoices.ts`.

### Hook layer

Components import only from `src/lib/api/hooks/` — never `apiClient` directly.

Available hooks:
- `useInvoices(filters?)` — list (reads every server page — the endpoint is paginated; views paginate client-side)
- `useInvoice(id)` — single
- `useStats(range?)` — dashboard KPIs
- `useCreateInvoice()` — mutation
- `useUpdateInvoice()` — mutation (PUT, drafts only — 409 otherwise)
- `useUpdateInvoiceStatus()` — mutation with optimistic update (Finalized ↔ Paid only)
- `useFinalizeInvoice()` — mutation, takes `{ id, issueDate? }` (POST `/finalize`; stamps the Ausstellungsdatum — server-today unless `issueDate` overrides — assigns number + archives PDF and E-Rechnung XML)
- `useReopenInvoice()` — mutation, takes `id` (POST `/reopen`; Finalized → Draft for pre-dispatch corrections, number retained; detail cache set from the response, lists + stats invalidated)
- `useCancelInvoice()` — mutation (POST `/cancel`, creates the Stornorechnung)
- `useDeleteInvoice()` — mutation (drafts only; reopened drafts with a number → 409)
- `useDownloadInvoicePdf()` — mutation (triggers browser download)
- `useDownloadInvoiceXml()` — mutation (downloads the E-Rechnung XML; finalized invoices only)
- `useMe()` — the signed-in user's profile
- `useUpdateProfile()` — mutation (PATCH `/me`)
- `useChangePassword()`, `useDeleteAccount()` — mutations (403 on the demo account)

Related, not a query hook: `useInvoicePdfPreview()`
(`src/components/app/invoice-pdf-preview.tsx`) — in-app PDF preview; same
`/api/backend/.../pdf` fetch as the download, blob shown in an iframe dialog
(new tab on small viewports).

Finalizing always goes through `FinalizeInvoiceDialog`
(`src/components/app/finalize-invoice-dialog.tsx`): one dialog with one
issue-date field for the detail view, the list's row menu and "Save & finalize"
in the invoice form. In the form, the draft's own `issueDate` is saved with the
draft; the date from the dialog is the one that goes to `/finalize`.

Which date the dialog proposes (Tobias, 2026-12-24): from the form, the form's
issue date; in the detail view and the list menu, the stored issue date of a
reopened draft (one that owns a number). Outside the allowed limits, and for
every other draft in those two places, it proposes today. The limits live in
`src/lib/dates.ts`; "Finalize" is disabled while the date lies outside them, also
for a typed or incomplete one.

"New invoice" saves the draft first and finalizes it second. When the
finalization fails, the form switches to that draft (`/app/invoices/{id}/edit`),
so a retry updates and finalizes it instead of creating another one.

### API client

`src/lib/api/client.ts` — typed with `openapi-fetch` against generated `schema.d.ts`.
Client-side calls carry **no auth header** — they go through the auth proxy at
`/api/backend` (`src/app/api/backend/[...path]/route.ts`), which injects the
Bearer token from the httpOnly session cookie. Queries gate on
`useSession().status === "authenticated"` instead of on a token. Server-side
callers attach the token per-call via `bearerHeader(token)` (see `docs/auth.md`).

---

## Forms

- `react-hook-form` + `zod` for the invoice form and the settings tabs, and for
  any new form of that kind.
- The auth forms (`src/components/auth/`) stay on plain `useState` with `zod`
  (Tobias, 2026-12-23).
- Zod schemas in `src/lib/schemas/` (`auth.ts` for auth, `invoice-form.ts` for invoices, `settings.ts` for the settings tabs).
- Inline errors under each field; `sonner` toast on unrecoverable submit error.
- Do NOT use `react-hook-form` for simple 1–2 field forms; plain React state is fine.
- Line items in the invoice form reorder via drag & drop (`@dnd-kit/core` +
  `@dnd-kit/sortable`, grip-handle only) wired to `useFieldArray`'s `move()` —
  the array order is what the API persists as `Position`. Keyboard sorting
  works too (focus handle, Space/Enter picks up, arrows move).

---

## Error handling

`src/lib/api/errors.ts` exports `ApiError` with `.isUnauthorized`, `.isConflict`, `.isNotFound`.
409 Conflict = lifecycle violation — delete/edit of a non-draft, a disallowed status transition, finalizing with an incomplete tax profile or missing service date/period, or cancelling an invoice that isn't Finalized → show the action-specific message (e.g. "Only draft invoices can be deleted.").
Finalize, reopen and cancel show why the API refused: its `code` picks the text under `invoices.refusals` (`src/lib/api/refusals.ts`). An error without a known code shows the API's English sentence.
Global unexpected errors → `sonner` toast with generic message.

---

## QueryProvider location

`src/components/providers/query-provider.tsx` — wrapped in `src/app/[locale]/layout.tsx`.
React Query DevTools visible in development only.
