---
topic: auth
last_verified: 2026-12-25
sources:
  - lib/session.ts
  - lib/session-cookie.ts
  - lib/firebase.ts
  - lib/firebase-admin.ts
  - proxy.ts
  - lib/safe-redirect.ts
  - lib/admin.ts
  - lib/ensure-user.ts
  - app/(auth)/login/page.tsx
  - app/(auth)/register/page.tsx
  - server/trpc.ts
  - server/routers/auth.ts
  - features/auth/actions.ts
  - features/auth/complete-sign-in.ts
  - features/auth/types.ts
  - features/auth/validation.ts
  - features/auth/components/LoginForm.tsx
  - features/auth/components/RegisterForm.tsx
  - features/auth/components/GoogleSignInButton.tsx
  - features/auth/components/GoogleReturn.tsx
  - features/auth/components/DesktopSignIn.tsx
  - features/auth/hooks/useGoogleSession.ts
  - lib/google-sign-in.ts
  - lib/sealed-handoff.ts
  - lib/desktop.ts
  - app/api/google-sign-in/route.ts
  - app/(auth)/login/google/page.tsx
  - app/(auth)/desktop/sign-in/page.tsx
  - features/auth/components/UserMenu.tsx
  - features/auth/hooks/useSession.ts
  - features/auth/hooks/useSignOut.ts
  - app/(dashboard)/dashboard/page.tsx
  - app/(dashboard)/settings/page.tsx
---

# Authentication

Firebase Auth end to end, with **Firebase session cookies** for the server. No NextAuth. See ADR 0009 for why.

| Who needs to know | Reads | Source of truth |
|---|---|---|
| Server Components, Server Actions, tRPC | `getSession()` (`lib/session.ts`) | the httpOnly `session` cookie, verified with firebase-admin |
| Calls to the Go API from the server | `getSessionToken()` → `Authorization: Bearer <cookie>` | the same cookie; the API verifies it as a session cookie |
| Client UI (nav, user menu) | `useSession()` | the browser's Firebase SDK (`onAuthStateChanged`) |
| Calls to the Go API from the browser (storage presign, FCM) | `user.getIdToken()` | a Firebase ID token |

## Sign-in flow

1. The browser signs in with the Firebase client SDK (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, or `signInWithCredential` with Google's token; see [Google sign-in](#google-sign-in)).
2. `completeSignIn(user)` (`features/auth/complete-sign-in.ts`) gets the user's ID token and calls the `startSession(idToken)` Server Action.
3. `createSession` (`lib/session.ts`) verifies the ID token with firebase-admin, **refuses it unless the sign-in happened in the last 5 minutes** (Firebase's guidance — a token stolen later can't become a long session), mints a session cookie with `createSessionCookie`, and sets it.
4. If the server refuses, `completeSignIn` signs out of Firebase too, so the browser and the server never disagree.
5. With the session set, `startSession` calls `ensureUser(idToken)` (`lib/ensure-user.ts`): `POST /api/v1/me` creates the user's record in the API **if it doesn't exist**, and leaves an existing one untouched. It runs on sign-up and on every sign-in, since "Continue with Google" can't tell the two apart. A failure goes to Sentry and doesn't block sign-in; the next sign-in creates the record.
6. The form navigates to its `redirectTo` and calls `router.refresh()`.

## Google sign-in

Google sign-in happens in the same tab everywhere, plain-http localhost included; there are no popups. It's our own OAuth authorization code flow with PKCE (`lib/google-sign-in.ts`), not Firebase's redirect, which only works over https:

1. The button stores a `state`, a PKCE verifier and its `redirectTo` in `sessionStorage`, then goes to Google (`prompt=select_account`).
2. Google returns to `/login/google`, where `GoogleReturn` checks the state and posts the code to `/api/google-sign-in`. That route adds `GOOGLE_CLIENT_SECRET` and returns Google's access token.
3. `useGoogleSession` calls Firebase's `signInWithCredential`, then `completeSignIn(user)`, and goes to where the visitor was headed.

Cancelling at Google goes quietly back to sign-in. Other failures show their code: `not-configured` means the client ID or secret isn't set, `invalid_client` that they don't match.

**Setup.** The OAuth client is the "Web client" Firebase created (Google Cloud console → APIs & Services → Credentials). It must be that one: Firebase refuses tokens from other clients. Every origin needs `<origin>/login/google` in its **Authorised redirect URIs**, or Google shows `redirect_uri_mismatch`.

## Google sign-in in the desktop app

Google refuses to sign people in inside an embedded window, so the desktop app (`desktop/`, see its README) uses the system browser:

1. In the app, `window.desktopApp` exists (`lib/desktop.ts`). `GoogleSignInButton` makes a one-time key pair (`lib/sealed-handoff.ts`) and calls `startSignIn(key)`; the shell opens `/desktop/sign-in#key=…` in the browser.
2. `DesktopSignIn` goes straight on to Google. `GoogleReturn` seals the access token to the key and follows `company-template://sign-in?sealed=…`, leaving the browser's own account as it was.
3. The shell passes the sealed value to the waiting page, which opens it and starts the session with `useGoogleSession`.

Only the page that made the key can open the result, so another program that sees the link learns nothing.

## Returning to where the visitor was headed

`proxy.ts` sends a signed-out visitor to `/login?callbackUrl=<path and query>`. The login and register pages read it, pass it through `safeRedirect(callbackUrl, '/dashboard')` (`lib/safe-redirect.ts`), and give the result to `LoginForm`, `RegisterForm` and `GoogleSignInButton` as `redirectTo`. The link between the two pages carries it along.

`safeRedirect` only accepts same-origin paths: absolute URLs, protocol-relative `//host`, backslashes and control characters (which browsers strip, turning `/\t/evil.test` into `//evil.test`) all fall back to `/dashboard`, so a crafted sign-in link can't send someone to another site.

Registration calls `completeSignIn(user, { refreshToken: true })` after `updateProfile`, so the session's claims include the new display name.

## The session cookie

| | |
|---|---|
| Name | `session` (`lib/session-cookie.ts`) |
| Lifetime | 5 days (`SESSION_MAX_AGE_SECONDS`; Firebase allows up to 14) |
| Flags | `httpOnly`, `SameSite=Lax`, `path=/`, `Secure` outside development |
| Verified | `verifySessionCookie` — signature and expiry, locally (no revocation lookup per request); memoised per request with React `cache` |

## Sign-out

`useSignOut()` calls the `endSession()` Server Action (deletes the cookie) and Firebase's `signOut` together, then navigates to `/login` and refreshes.

## Route protection

Two layers:

1. **`proxy.ts`** — for `/dashboard/*` and `/settings/*`, redirects to `/login?callbackUrl=<path>` when there is no session cookie at all. It only checks presence (cheap, no firebase-admin).
2. **The page** — `const session = await getSession(); if (!session) redirect('/login')`. This is the real check: an expired or forged cookie returns `null` here.

tRPC: `createTRPCContext` puts `getSession()` on `ctx.session`; `protectedProcedure` throws `UNAUTHORIZED` when it is `null` and narrows it to `SessionUser` for the procedure.

## Reading the session

```ts
// Server Component / Server Action / route handler
import { getSession } from '@/lib/session'
const session = await getSession() // SessionUser | null — { uid, email, name, picture }
```

```tsx
// Client Component
const { user, isAuthenticated, isLoading } = useSession() // user: { id, name, email, image }
```

`useSession` is loading until Firebase restores any saved sign-in, and treats an unconfigured Firebase (no `NEXT_PUBLIC_FIREBASE_*`) as signed out so pages still render.

## Admins

`isAdmin()` (`lib/admin.ts`, server-only) asks the Go API's `GET /api/v1/admin/me`, which checks the backend's `ADMIN_EMAILS` allowlist — so the list lives in one place. It is `false` when signed out, not listed, unverified, or when the API can't be reached; memoised per request.

```tsx
// app/(dashboard)/admin/page.tsx
import { notFound } from 'next/navigation'
import { isAdmin } from '@/lib/admin'

export default async function AdminPage() {
  if (!(await isAdmin())) notFound()
  // …
}
```

Admin-only data must also come from `/api/v1/admin/*` routes, which enforce the same check server-side; hiding a page is not access control.

## Validation (`features/auth/validation.ts`)

Zod v4 schemas:

- **`loginSchema`** — `{ email: z.email(), password: string (min 1) }`.
- **`registerSchema`** — `{ name: string (min 2), email: z.email(), password: string (min 8), confirmPassword: string }` with `.refine` for password match.
- Exports inferred types `LoginFormValues` and `RegisterFormValues`.

Used with `standardSchemaResolver` from `@hookform/resolvers/standard-schema` (required for Zod v4).

## Pages

| Route | File | Type |
|---|---|---|
| `/login` | `app/(auth)/login/page.tsx` | Server Component |
| `/register` | `app/(auth)/register/page.tsx` | Server Component |
| `/dashboard` | `app/(dashboard)/dashboard/page.tsx` | Server Component |
| `/settings` | `app/(dashboard)/settings/page.tsx` | Server Component |

Login and Register pages render a centered `Card` containing `GoogleSignInButton`, a divider, the form, and a link to the other page.

## Environment variables

| Variable | Description |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full service account JSON as a single-line string. Required outside GCP: firebase-admin needs it to mint and verify session cookies. |
| `FIREBASE_PROJECT_ID` | Firebase project ID (server-side). Used when `FIREBASE_SERVICE_ACCOUNT_JSON` is absent and ADC is available (GCP). |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web API key. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase auth domain. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | OAuth client ID for Google sign-in (the Web client Firebase created). |
| `GOOGLE_CLIENT_SECRET` | That client's secret. Server-side only. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID (client-side). |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app ID. |

There is no `AUTH_SECRET`: Firebase signs the session cookie.

## Testing

- `lib/session.test.ts` mocks `./firebase-admin` (`getAdminAuth`) and `next/headers` (`cookies`) — no network.
- Anything that builds a tRPC context mocks `@/lib/session`:

```ts
const session = vi.hoisted(() => ({ getSession: vi.fn() }))
vi.mock('@/lib/session', () => session)
session.getSession.mockResolvedValue({ uid: '123', email: 'a@b.c', name: null, picture: null }) // or null
```

- Sign-in components mock `../complete-sign-in` and assert where the router goes; `complete-sign-in.test.ts` covers the refuse-and-sign-out path.
- `lib/session` imports `server-only`; Vitest aliases it to `__mocks__/server-only.ts`.
