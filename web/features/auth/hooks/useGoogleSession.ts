'use client'

import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { getFirebaseAuth } from '@/lib/firebase'
import { GoogleSignInError } from '@/lib/google-sign-in'
import { safeRedirect } from '@/lib/safe-redirect'
import { completeSignIn } from '../complete-sign-in'

/** Signs in to Firebase and the app with Google's access token, then goes to the callbackUrl. */
export function useGoogleSession() {
  const router = useRouter()

  return async function startSession(accessToken: string, callbackUrl: string | null | undefined) {
    const { user } = await signInWithCredential(getFirebaseAuth(), GoogleAuthProvider.credential(null, accessToken))
    // Google and Firebase accepted them, but the server didn't start a session.
    if (!(await completeSignIn(user))) throw new GoogleSignInError('session')
    router.replace(safeRedirect(callbackUrl, '/dashboard'))
    router.refresh()
  }
}
