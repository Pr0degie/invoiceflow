import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { loginSchema } from "@/lib/schemas/auth";
import { apiClient } from "@/lib/api/client";
import { headers } from "next/headers";
import { refreshAccessToken, revokeRefreshToken } from "@/lib/auth/refresh";
import { forwardedForHeader } from "@/lib/auth/client-ip";
import { isAccessTokenFresh } from "@/lib/auth/session-state";

/**
 * Thrown when the backend rejects login with 403 `email_not_verified`. The
 * `code` is propagated into the sign-in redirect URL and returned to the client
 * as `res.code`, so the login form can offer "resend verification" instead of
 * the generic "wrong password" message. See docs/auth.md.
 */
class EmailNotVerifiedError extends CredentialsSignin {
  code = "email_not_verified";
}

/** 429 from the login limiter — says nothing about the credentials. */
class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

/**
 * jwt() receives no request object. It runs inside the Auth.js route handlers
 * (/api/auth/session & co.), where the incoming headers are still reachable
 * via next/headers — outside a request scope that throws, and the refresh
 * simply goes out without a client IP.
 *
 * Do NOT call `auth()` from server components: it runs jwt() too, but can't
 * persist the rotated refresh token there. Use getSessionUser / readApiToken.
 */
async function requestForwardedFor(): Promise<Record<string, string>> {
  try {
    return forwardedForHeader(await headers());
  } catch {
    return {};
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/auth/login",
    // Auth.js redirects here with ?error=… on its own failures (bad CSRF
    // token, misconfiguration). There is no separate error page — a
    // nonexistent path would be a 404.
    error: "/auth/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      // On sign-in, user object is populated; merge invoice-api tokens into the JWT.
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role ?? "USER";
        token.accessToken = user.accessToken;
        token.refreshToken = user.refreshToken;
        token.accessTokenExpires = user.accessTokenExpires;
        return token;
      }

      // On subsequent requests, check if the invoice-api access token is still valid.
      if (!token.accessToken || isAccessTokenFresh(token.accessTokenExpires)) {
        return token;
      }

      // Token expired — attempt silent refresh.
      return refreshAccessToken(token, await requestForwardedFor());
    },

    async session({ session, token }) {
      session.user.id = token.id as string;
      session.user.role = (token.role as string) ?? "USER";
      // Deliberately NOT exposing token.accessToken on the session: the
      // invoice-api token stays in the server-only JWT cookie and is attached
      // by the auth proxy (src/app/api/backend/[...path]/route.ts). XSS
      // cannot steal what never reaches the client.
      session.error = token.error as "RefreshAccessTokenError" | undefined;
      return session;
    },
  },
  events: {
    // Auth.js only deletes the session cookie. Revoke the refresh token it
    // carried as well — otherwise a copy of the cookie (shared machine, stolen
    // cookie) keeps minting new sessions for up to 30 days after logout.
    // Covers every sign-out: user menu, settings, sign-out-on-auth-error.
    async signOut(message) {
      const refreshToken = "token" in message ? message.token?.refreshToken : undefined;
      if (refreshToken) {
        await revokeRefreshToken(refreshToken, await requestForwardedFor());
      }
    },
  },
  providers: [
    Credentials({
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { data, error, response } = await apiClient.POST(
          "/api/auth/login",
          {
            headers: forwardedForHeader(request.headers),
            body: {
              email: parsed.data.email,
              password: parsed.data.password,
            },
          }
        );

        // 403 = account exists but e-mail not verified — surface distinctly so
        // the form can offer a resend. 429 = too many attempts, whatever the
        // password. All other failures stay generic (null → "Invalid
        // credentials") to avoid leaking which addresses are registered.
        if (response.status === 403) throw new EmailNotVerifiedError();
        if (response.status === 429) throw new RateLimitedError();

        if (error || !data?.token || !data?.user) return null;

        return {
          id: data.user.id ?? "",
          email: data.user.email ?? "",
          name: data.user.name ?? "",
          role: "USER",
          accessToken: data.token,
          refreshToken: data.refreshToken ?? undefined,
          accessTokenExpires: data.expiresAt ?? undefined,
        };
      },
    }),
  ],
});
