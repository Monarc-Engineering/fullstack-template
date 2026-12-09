import { signOut, type User } from 'firebase/auth'
import { getFirebaseAuth } from '@/lib/firebase'
import { startSession } from './actions'

/**
 * Finishes any sign-in (password, Google, registration): hands the user's ID
 * token to the server, which sets the session cookie. If the server refuses,
 * signs out of Firebase too, so the browser and the server never disagree
 * about who is signed in.
 *
 * Pass refreshToken after changing the profile (e.g. setting a display name)
 * so the session carries the new claims.
 */
export async function completeSignIn(user: User, { refreshToken = false } = {}): Promise<boolean> {
  const idToken = await user.getIdToken(refreshToken)
  const result = await startSession(idToken)
  if (!result.ok) {
    await signOut(getFirebaseAuth())
    return false
  }
  return true
}
