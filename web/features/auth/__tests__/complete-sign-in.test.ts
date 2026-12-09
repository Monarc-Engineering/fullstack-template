import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from 'firebase/auth'

const mocks = vi.hoisted(() => ({ startSession: vi.fn(), signOut: vi.fn() }))
vi.mock('../actions', () => ({ startSession: mocks.startSession }))
vi.mock('firebase/auth', () => ({ signOut: mocks.signOut }))
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: () => ({ name: 'auth' }) }))

import { completeSignIn } from '../complete-sign-in'

const user = (token = 'fresh-id-token') => ({ getIdToken: vi.fn().mockResolvedValue(token) }) as unknown as User & { getIdToken: ReturnType<typeof vi.fn> }

beforeEach(() => vi.clearAllMocks())

describe('completeSignIn', () => {
  it("starts the server session with the user's ID token", async () => {
    mocks.startSession.mockResolvedValue({ ok: true })
    const u = user()
    expect(await completeSignIn(u)).toBe(true)
    expect(u.getIdToken).toHaveBeenCalledWith(false)
    expect(mocks.startSession).toHaveBeenCalledWith('fresh-id-token')
    expect(mocks.signOut).not.toHaveBeenCalled()
  })

  it('can force a fresh token, so a just-set display name is in the session', async () => {
    mocks.startSession.mockResolvedValue({ ok: true })
    const u = user()
    await completeSignIn(u, { refreshToken: true })
    expect(u.getIdToken).toHaveBeenCalledWith(true)
  })

  it('signs out of Firebase when the server refuses, so the two never disagree', async () => {
    mocks.startSession.mockResolvedValue({ ok: false })
    expect(await completeSignIn(user())).toBe(false)
    expect(mocks.signOut).toHaveBeenCalledTimes(1)
  })
})
