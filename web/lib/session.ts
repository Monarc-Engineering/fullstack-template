import 'server-only'

import { cache } from 'react'
import { cookies } from 'next/headers'
import { getAdminAuth } from './firebase-admin'
import { SESSION_COOKIE } from './session-cookie'

export { SESSION_COOKIE }

// Server-side sign-in state: a Firebase session cookie (docs/auth.md).
//
// At sign-in the browser signs in with the Firebase client SDK and hands the
// fresh ID token to a Server Action, which trades it here for a session cookie
// minted by firebase-admin. The cookie is httpOnly, so page JavaScript never
// sees it. Server Components, Server Actions and tRPC read it with
// getSession(); calls to the Go API forward it as the bearer token
// (lib/api.ts), and the API verifies it as a session cookie.

/** Session length: five days (Firebase allows up to two weeks). */
export const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60
/** How recent the sign-in behind an ID token must be to mint a session. */
export const RECENT_SIGN_IN_SECONDS = 5 * 60

export interface SessionUser {
  uid: string
  email: string | null
  name: string | null
  picture: string | null
}

export const sessionCookieOptions = (nodeEnv: string | undefined = process.env.NODE_ENV) => ({
  httpOnly: true,
  secure: nodeEnv !== 'development',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_MAX_AGE_SECONDS,
})

/**
 * Firebase's guidance: only mint a session from an ID token whose sign-in
 * just happened, so an ID token stolen later cannot become a five-day session.
 */
export const isRecentSignIn = (authTime: number, nowSeconds = Math.floor(Date.now() / 1000)) =>
  nowSeconds - authTime <= RECENT_SIGN_IN_SECONDS

const toUser = (claims: { uid: string; email?: string; name?: unknown; picture?: string }): SessionUser => ({
  uid: claims.uid,
  email: claims.email ?? null,
  name: typeof claims.name === 'string' ? claims.name : null,
  picture: claims.picture ?? null,
})

/** Verifies a fresh ID token and sets the session cookie. Throws if either step fails. */
export async function createSession(idToken: string): Promise<SessionUser> {
  const auth = getAdminAuth()
  const decoded = await auth.verifyIdToken(idToken)
  if (!isRecentSignIn(decoded.auth_time)) {
    throw new Error('A recent sign-in is required to start a session')
  }
  const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn: SESSION_MAX_AGE_SECONDS * 1000 })
  ;(await cookies()).set(SESSION_COOKIE, sessionCookie, sessionCookieOptions())
  return toUser(decoded)
}

/**
 * The signed-in user, or null. Verifies the cookie's signature and expiry
 * locally (no revocation lookup); memoised for the rest of the request.
 */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value
  if (!cookie) return null
  try {
    return toUser(await getAdminAuth().verifySessionCookie(cookie))
  } catch {
    return null
  }
})

/** The raw session cookie, to forward to the Go API as a bearer token. */
export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null
}

/** Signs the browser out on the server side. */
export async function clearSession(): Promise<void> {
  ;(await cookies()).delete(SESSION_COOKIE)
}
