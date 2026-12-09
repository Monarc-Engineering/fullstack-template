'use server'

import { ensureUser } from '@/lib/ensure-user'
import { clearSession, createSession } from '@/lib/session'

export type SignInResult = { ok: true } | { ok: false }

/**
 * Starts the server-side session after the browser signs in with Firebase,
 * then makes sure the user has a record in the API (created on sign-up, left
 * untouched on later sign-ins). Takes the fresh ID token; never says why it
 * failed, so a probing caller learns nothing.
 */
export async function startSession(idToken: string): Promise<SignInResult> {
  try {
    await createSession(idToken)
  } catch {
    return { ok: false }
  }
  await ensureUser(idToken)
  return { ok: true }
}

/** Ends the server-side session. The caller also signs out of the Firebase client. */
export async function endSession(): Promise<void> {
  await clearSession()
}
