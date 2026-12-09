import 'server-only'

import { getSessionToken } from './session'

/**
 * fetch() against the Go API from the server (Server Components, Server
 * Actions, tRPC), as the signed-in user: their Firebase session cookie goes
 * as the bearer token, which the API's FirebaseAuth middleware accepts.
 * An Authorization header the caller sets is kept (startSession sends the
 * fresh ID token). No Authorization header when nobody is signed in. Never
 * cached.
 */
export async function backendFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = process.env.BACKEND_URL
  if (!base) {
    throw new Error('BACKEND_URL environment variable is not set')
  }
  const headers = new Headers(init.headers)
  if (!headers.has('Authorization')) {
    const token = await getSessionToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  return fetch(`${base.replace(/\/+$/, '')}${path}`, { cache: 'no-store', ...init, headers })
}
