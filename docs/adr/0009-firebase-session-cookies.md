# ADR 0009 — Firebase session cookies replace NextAuth on the web

**Status:** Accepted
**Date:** 2026-12-10
**Amends:** [0004](0004-firebase-auth.md) — step 5 of its flow (NextAuth on the web)

## Context

ADR 0004 put Firebase Auth on every layer, with NextAuth wrapping it on the web. NextAuth's Credentials provider stored only the decoded claims, so the web server never held a credential the Go API could verify. In practice:

- Server Components could not call protected API routes as the user. `fetchUserProfile` sent an `X-User-Id` header the API ignores, so `/api/v1/me` always returned 401 and the dashboard showed its fallback.
- Two session systems (NextAuth's JWT and Firebase's) could disagree, and `AUTH_SECRET` was one more production secret.

Every project made from the template hit this and solved it differently: ActionChallenge and Blaze removed NextAuth and sent Firebase ID tokens from the browser; Gigz kept NextAuth and attached ID tokens client-side; news and occurances replaced Firebase on the web with their own accounts (their ADR 0009). The template's own rule is that backend calls go through Server Components and Server Actions (`web/AGENTS.md`), which rules out a browser-only answer.

## Decision

Keep Firebase as the only identity provider and use **Firebase session cookies** — the server-side half of Firebase Auth — instead of NextAuth.

1. The browser signs in with the Firebase client SDK, as before.
2. It hands the fresh ID token to a Server Action (`startSession`). The server verifies it, **requires the sign-in to be under five minutes old**, and mints a session cookie with firebase-admin's `createSessionCookie`: httpOnly, `SameSite=Lax`, `Secure` outside development, five days.
3. Server code reads the user with `getSession()` (`verifySessionCookie`, signature and expiry checked locally). `proxy.ts` checks the cookie exists; pages verify it.
4. Server-side calls to the Go API (`backendFetch`) send the session cookie as the bearer token. The API's `FirebaseAuth` middleware verifies a bearer token as an ID token and, failing that, as a session cookie.
5. Browser code that calls the API directly (storage presign, FCM) and the Android app keep sending ID tokens.
6. If the server refuses a session, the browser signs out of Firebase too, so the two never disagree.

Admin access is a verified-email allowlist (`ADMIN_EMAILS`) checked by the API, replacing shared admin passwords some projects used.

## Consequences

### Positive
- Server-rendered pages, Server Actions and tRPC call the API as the signed-in user; the dashboard's profile fetch works.
- One identity system and one source of truth per side; no `AUTH_SECRET`, no NextAuth upgrades (it was a beta).
- The session cookie never reaches page JavaScript.
- Mobile and browser ID-token calls are unchanged.

### Negative / trade-offs
- Session cookies are not checked for revocation per request (that would be a network call to Firebase on every request). Revoking a user's refresh tokens ends their session within its five-day lifetime, not immediately. Add `verifySessionCookie(cookie, true)` where immediate revocation matters.
- A session can only be started within five minutes of signing in; a user whose cookie expires while Firebase still remembers them signs in again.
- firebase-admin needs service-account credentials on the web server (`FIREBASE_SERVICE_ACCOUNT_JSON`) to mint cookies.
- Projects that want accounts without Firebase (news, occurances) still need their own approach.
