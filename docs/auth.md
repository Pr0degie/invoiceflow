# Auth — Architecture & Conventions

---

## Overview

**Credentials-only.** No OAuth providers (GitHub was removed in cleanup).

Authentication is a two-layer system:
1. **NextAuth v5** — manages the session cookie, CSRF, and JWT rotation.
2. **invoice-api** — the source of truth for user identity and JWT tokens.

**The invoice-api access token never reaches the browser.** It lives only in
the server-side NextAuth JWT (httpOnly cookie); `session.accessToken` does not
exist. Client code talks to the API exclusively through the auth proxy at
`/api/backend/...`, which injects the Bearer header server-side. See
"Auth proxy" below.

---

## Login flow

```
LoginForm (client)
  → signIn("credentials") → POST /api/auth/callback/credentials (handled by NextAuth)
  → NextAuth Credentials.authorize()
      → apiClient.POST("/api/auth/login") → invoice-api
      → returns { token, refreshToken, expiresAt, user }
  → stored in NextAuth encrypted httpOnly JWT cookie
```

---

## Auth proxy (`/api/backend/[...path]`)

`src/app/api/backend/[...path]/route.ts` — the only path browser code uses to
reach invoice-api (it replaced the former passive `next.config` rewrite):

```
Browser fetch /api/backend/api/invoices     (no Authorization header —
  |                                          only the httpOnly session cookie)
  → route handler (server):
      getApiToken() — decodes the NextAuth JWT cookie (src/lib/auth/api-token.ts)
        → access token still valid (30 s buffer)? use it
        → expired? refreshAccessToken() directly against invoice-api;
          the rotated JWT is re-encoded and persisted via Set-Cookie
        → no session / refresh failed? respond 401 {"error":"Unauthorized"}
      fetch API_BASE_URL/<path>?<query>   (local dev fallback: NEXT_PUBLIC_API_BASE_URL)
        with Authorization: Bearer <access token> injected
  → response streamed back unchanged (status, error bodies, binary PDF/XML)
```

Supported methods: GET/POST/PUT/PATCH/DELETE. Backend 401s pass through
unchanged so the client-side dead-session handling (below) keeps working.

Server-side code (RSC, NextAuth callbacks) does NOT use the proxy — it calls
the API directly (`apiClient` + `bearerHeader()`). Server components source
the token from `readApiToken(await headers())` (never refreshes — see "Token
refresh"); `getApiToken()` is for route handlers only.

---

## Token refresh

Runs **server-side** — the client never handles refresh directly. invoice-api
refresh tokens are single-use, so a refresh may only happen where the rotated
JWT can be written back into the session cookie. Three places can:

| Where | Trigger | Persists via |
|---|---|---|
| `src/proxy.ts` | page navigation to `/app/*` or `/auth/*` | `sessionCookie()` on the response (and on the request, so the render sees it) |
| auth proxy `/api/backend/*` | browser API call | `sessionCookie()` on the response |
| NextAuth `jwt()` callback | `useSession()` → `/api/auth/session` | Auth.js itself |

**Server components must not refresh.** They can't set cookies: the rotation
is lost, the next request replays the spent refresh token, and past the
backend's 60 s grace window that counts as reuse and ends all of the user's
sessions. So no `auth()` in server components (it runs `jwt()`) — use
`getSessionUser()` / `readApiToken()`, which only decode the cookie the proxy
already refreshed.

```
useSession()
  → NextAuth jwt() callback
  → if expiresAt - 30s > now: return current token
  → else: refreshAccessToken(token)
      → POST /api/auth/refresh → invoice-api
      → returns new { token, refreshToken, expiresAt }
  → new tokens stored in JWT cookie
```

If refresh fails: `session.error = "RefreshAccessTokenError"` — sign the user out and redirect.

The backend rotates refresh tokens on every refresh (single-use) with a 60 s
grace window for concurrent refreshes; reuse after the window kills all of the
user's sessions. See `../invoice-api/docs/adr/0001-refresh-token-rotation-grace.md`.

Implementation: `src/lib/auth/refresh.ts`

The auth proxy performs the same refresh via `getApiToken()` when a
`/api/backend` call arrives with an expired access token (deduped per refresh
token within the server instance; the rotated JWT is written back into the
session cookie on the proxy response). Refresh always goes directly against
invoice-api — never through the proxy itself.

---

## Dead-session handling (global)

Three layers end a dead session instead of failing silently:

1. **Server:** `proxy.ts` refreshes on navigation, then redirects `/app/*` to
   the (locale-aware) login unless the session is proven live
   (`hasLiveSession`: no recorded refresh error, access token fresh), and
   bounces `/auth/*` to `/app` only when it is — a cookie with a dead refresh
   token gets the login page instead of ping-ponging between the two
   redirects. The `(app)` layout repeats the check as a backstop.
2. **Client, session-driven:** `SessionGuard` (mounted in `Providers`) watches
   `useSession()` and calls `signOut({ callbackUrl: "/auth/login" })` when
   `session.error === "RefreshAccessTokenError"`.
3. **Client, API-driven:** the `QueryClient`'s `QueryCache`/`MutationCache`
   `onError` (in `query-provider.tsx`) triggers the same signout on any
   `ApiError` with status 401. 401s are not retried.

Both client layers funnel through `signOutOnAuthError()`
(`src/lib/auth/sign-out-on-auth-error.ts`), which dedupes concurrent triggers.

**Every sign-out revokes the refresh token** at invoice-api
(`POST /api/auth/logout`, via `events.signOut` in `src/lib/auth.ts`), so a
copied cookie can't refresh afterwards. Its access token stays valid until it
expires (≤ 15 min) — a stateless JWT can't be revoked earlier.

---

**A password change ends the other sessions, not the current one** (since
2026-12-23). invoice-api recognizes the current session by the `sid` claim of
the access token the proxy attaches; the frontend sends nothing extra.

---

## Register flow

Registration **no longer logs the user in** (the backend keeps new accounts
unverified and login on them returns `403 email_not_verified`).

```
RegisterForm (client)
  → POST /api/auth/register (Next.js API route in src/app/api/auth/register/route.ts)
  → apiClient.POST("/api/auth/register") → invoice-api
  → 201 → redirect to /auth/check-email (offers "resend", 60 s cooldown);
    the address travels in sessionStorage (src/lib/auth/pending-email.ts),
    never in the URL
```

No Prisma user creation. invoice-api owns the user store.

---

## E-mail verification & password reset flows (Prompt 18b)

All four anonymous flows have UI. The two token-landing pages live at the
**root** (`/verify-email`, `/reset-password`) — not under `/auth` — because the
backend e-mails link to `{FRONTEND_BASE_URL}/{locale}/verify-email?token=…` and
`/{locale}/reset-password?token=…` with no `/auth` segment (the locale prefix is
always present since Prompt 18c).

| Flow | Page | Proxy route | Backend endpoint |
|---|---|---|---|
| Forgot password | `/auth/forgot-password` | `POST /api/auth/forgot-password` | `POST /api/auth/forgot-password` |
| Reset password | `/reset-password?token=` | `POST /api/auth/reset-password` | `POST /api/auth/reset-password` |
| Verify e-mail | `/verify-email?token=` | `POST /api/auth/verify-email` | `POST /api/auth/verify-email` |
| Resend verification | (shared component) | `POST /api/auth/resend-verification` | `POST /api/auth/resend-verification` |
| Check inbox (post-register) | `/auth/check-email` | — | — |

**Anti-enumeration:** the `forgot-password` and `resend-verification` proxy routes
collapse every non-`429` outcome (including transport errors) to a generic
`200 { success: true }`, and the forms show one fixed confirmation regardless of
whether the address exists. Never add a "no such account" branch here.

**Login `403 email_not_verified`:** `authorize()` in `src/lib/auth.ts` throws
`EmailNotVerifiedError extends CredentialsSignin` with `code =
"email_not_verified"` on a `403`. Auth.js writes that `code` into the sign-in
redirect URL, and `signIn(..., { redirect: false })` returns it as `res.code`.
`LoginForm` reads `res.code` to show a "verify first" message + inline resend
instead of the generic "wrong password". A `429` works the same way
(`RateLimitedError`, code `rate_limited` → "too many attempts"). Every other
failure stays `null` → generic (no leak).

**Locale (Prompt 18c):** `register`, `forgot-password` and `resend-verification`
forward the active next-intl locale (`useLocale()`) in the request body; the
backend uses it to localize the mail and to prefix the link path
(`/{locale}/verify-email`). The proxy routes pass it straight through — the
schema field is a permissive `z.string().optional()` because the backend
allowlists (`de`/`en`, else `de`), so it is the authority. All four new proxy
routes call the backend via the typed `apiClient` (the earlier `backendFetch`
stopgap was removed once the OpenAPI spec caught up — regenerate types with
`npm run api:types` when the backend changes).

Shared resend UI: `src/components/auth/resend-verification.tsx` (60 s cooldown;
takes a fixed `email` prop, or renders an e-mail field when the address is
unknown, e.g. on the verify-email error state).

---

## Using the session

**Server component** (identity only — never `auth()`, see "Token refresh"):
```ts
import { getSessionUser } from "@/lib/auth/server-session";
const user = await getSessionUser(); // { name, email } | null
```

**Server component API calls** (token from the server-only JWT, no refresh):
```ts
import { headers } from "next/headers";
import { readApiToken } from "@/lib/auth/api-token";
import { apiClient, bearerHeader } from "@/lib/api/client";

const token = await readApiToken(await headers());
apiClient.GET("/api/auth/me", { headers: bearerHeader(token) });
```

**Route handlers** use `getApiToken()` instead, which refreshes — and must
then write `refreshedJwt` back with `sessionCookie()`, as the auth proxy does.

**Client component / hook** — no tokens, no auth headers. Just call the API;
`apiClient`'s client-side baseUrl is `/api/backend`, the proxy does the rest:
```ts
const result = await apiClient.GET("/api/invoices", { params: { query: filters } });
// gate queries on session status, not on a token:
const { status } = useSession();
useQuery({ ..., enabled: status === "authenticated" });
```

`bearerHeader()` returns `{}` if token is undefined — safe to call
unconditionally, but it is server-side-only by convention now.

---

## Key files

| File | Purpose |
|---|---|
| `src/lib/auth.ts` | NextAuth config — Credentials provider, jwt/session callbacks |
| `src/lib/auth/refresh.ts` | `refreshAccessToken()` — called from jwt() callback and the auth proxy |
| `src/lib/auth/api-token.ts` | Server-only access to the invoice-api token: `readApiToken()` (server components, no refresh), `getApiToken()` (route handlers, refreshes), `refreshSession()`, `sessionCookie()` |
| `src/lib/auth/server-session.ts` | `getSessionUser()` — the signed-in user for server components |
| `src/lib/auth/session-state.ts` | Pure session predicates shared by proxy, jwt() and the helpers above |
| `src/proxy.ts` | Route gate; refreshes an expired access token on navigation and persists the rotated cookie |
| `src/app/api/backend/[...path]/route.ts` | Auth proxy — injects the Bearer header for all browser API calls |
| `src/lib/api/client.ts` | `apiClient` + `bearerHeader()` (bearer: server-side only) |
| `src/types/next-auth.d.ts` | Type extensions: `session.error`, JWT fields (`accessToken` is JWT-only) |
| `src/app/api/auth/register/route.ts` | Register proxy route |
| `src/app/api/auth/{forgot-password,reset-password,verify-email,resend-verification}/route.ts` | Anonymous auth proxy routes (Prompt 18b; typed `apiClient` since 18c) |
| `src/components/auth/{forgot-password-form,reset-password-form,verify-email-client,check-email-client,resend-verification}.tsx` | 18b flow UI |
| `src/lib/auth/sign-out-on-auth-error.ts` | Deduped global signout on dead sessions |
| `src/components/providers/session-guard.tsx` | Client watcher for `session.error` |

---

## Session type shape

```ts
session.user.id          // UUID from invoice-api
session.user.email
session.user.name
session.user.role        // always "USER" — set by authorize(), the API has no roles
session.error            // "RefreshAccessTokenError" | undefined
// NO session.accessToken — the invoice-api JWT is server-only (auth proxy).
```

---

## What's NOT here

- No GitHub / Google OAuth
- No magic links
- Password reset **is** implemented (Prompt 18b) — see the flows section above
- No database adapter — sessions are pure JWT; invoice-api owns the user store.
  Prisma was removed entirely (it broke the Edge middleware and did nothing for
  Credentials logins with JWT session strategy)
