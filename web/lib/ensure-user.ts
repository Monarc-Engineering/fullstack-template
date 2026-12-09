import 'server-only'

import * as Sentry from '@sentry/nextjs'
import { backendFetch } from './api'

/**
 * Creates the signed-in user's record in the API if it's missing
 * (POST /api/v1/me). Called on sign-up and every sign-in, because "Continue
 * with Google" can't tell them apart; an existing record is left untouched.
 * Sends the fresh ID token from sign-in, not the session cookie set moments
 * earlier in the same request.
 *
 * Never throws: a failure is reported to Sentry and sign-in carries on — the
 * next sign-in creates the record. Returns whether it is there now.
 */
export async function ensureUser(idToken: string): Promise<boolean> {
  try {
    const res = await backendFetch('/api/v1/me', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    })
    if (res.ok) return true
    Sentry.captureException(new Error(`ensureUser: POST /api/v1/me answered ${res.status}`))
  } catch (err) {
    Sentry.captureException(err)
  }
  return false
}
