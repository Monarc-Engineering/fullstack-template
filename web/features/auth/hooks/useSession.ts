'use client'

import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { getFirebaseAuth } from '@/lib/firebase'
import type { AuthUser } from '../types'

export interface UseSessionReturn {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
}

const toAuthUser = (user: User): AuthUser => ({
  id: user.uid,
  name: user.displayName,
  email: user.email,
  image: user.photoURL,
})

/**
 * The signed-in user as the browser's Firebase SDK sees it, for client UI.
 * Server code reads the session cookie instead (lib/session.ts). Loading
 * until Firebase restores any saved sign-in; signed out when Firebase is not
 * configured, so pages still render.
 */
export function useSession(): UseSessionReturn {
  const [state, setState] = useState<{ user: AuthUser | null; isLoading: boolean }>(() => {
    try {
      getFirebaseAuth()
      return { user: null, isLoading: true }
    } catch {
      return { user: null, isLoading: false }
    }
  })

  useEffect(() => {
    let auth
    try {
      auth = getFirebaseAuth()
    } catch {
      return
    }
    return onAuthStateChanged(auth, (user) => {
      setState({ user: user ? toAuthUser(user) : null, isLoading: false })
    })
  }, [])

  return { user: state.user, isAuthenticated: state.user !== null, isLoading: state.isLoading }
}
