'use server'

import { clearSession, createSession } from '@/lib/session'

export type SignInResult = { ok: true } | { ok: false }

/**
 * Starts the server-side session after the browser signs in with Firebase.
 * Takes the fresh ID token; never says why it failed, so a probing caller
 * learns nothing.
 */
export async function startSession(idToken: string): Promise<SignInResult> {
  try {
    await createSession(idToken)
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

/** Ends the server-side session. The caller also signs out of the Firebase client. */
export async function endSession(): Promise<void> {
  await clearSession()
}
