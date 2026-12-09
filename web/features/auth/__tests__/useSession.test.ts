import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from 'firebase/auth'

type Listener = (user: User | null) => void
const firebase = vi.hoisted(() => ({
  listener: null as ((user: unknown) => void) | null,
  unsubscribe: vi.fn(),
  getFirebaseAuth: vi.fn(() => ({})),
}))

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: unknown) => void) => {
    firebase.listener = cb
    return firebase.unsubscribe
  },
}))
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: firebase.getFirebaseAuth }))

import { useSession } from '../hooks/useSession'

const emit = (user: Partial<User> | null) => act(() => (firebase.listener as Listener)(user as User | null))

beforeEach(() => {
  vi.clearAllMocks()
  firebase.listener = null
  firebase.getFirebaseAuth.mockImplementation(() => ({}))
})

describe('useSession', () => {
  it('is loading until Firebase reports the sign-in state', () => {
    const { result } = renderHook(() => useSession())
    expect(result.current).toEqual({ user: null, isAuthenticated: false, isLoading: true })
  })

  it('is signed out when Firebase reports no user', () => {
    const { result } = renderHook(() => useSession())
    emit(null)
    expect(result.current).toEqual({ user: null, isAuthenticated: false, isLoading: false })
  })

  it("maps the Firebase user onto the app's user", () => {
    const { result } = renderHook(() => useSession())
    emit({ uid: 'u1', displayName: 'Ada Lovelace', email: 'ada@example.com', photoURL: 'https://img/a.png' })
    expect(result.current).toEqual({
      user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.com', image: 'https://img/a.png' },
      isAuthenticated: true,
      isLoading: false,
    })
  })

  it('stops listening on unmount', () => {
    const { unmount } = renderHook(() => useSession())
    unmount()
    expect(firebase.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('treats an unconfigured Firebase as signed out instead of crashing the page', () => {
    firebase.getFirebaseAuth.mockImplementation(() => {
      throw new Error('auth/invalid-api-key')
    })
    const { result } = renderHook(() => useSession())
    expect(result.current).toEqual({ user: null, isAuthenticated: false, isLoading: false })
  })
})
