'use client'

import { signOut as firebaseSignOut } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { getFirebaseAuth } from '@/lib/firebase'
import { endSession } from '../actions'

export function useSignOut() {
  const router = useRouter()

  const signOut = async () => {
    // Both halves: the server's session cookie and the browser's Firebase sign-in.
    await Promise.all([endSession(), firebaseSignOut(getFirebaseAuth())])
    router.push('/login')
    router.refresh()
  }

  return { signOut }
}
