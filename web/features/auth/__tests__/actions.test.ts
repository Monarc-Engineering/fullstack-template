import { beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted(() => ({ createSession: vi.fn(), clearSession: vi.fn() }))
vi.mock('@/lib/session', () => session)

import { endSession, startSession } from '../actions'

beforeEach(() => vi.clearAllMocks())

describe('startSession', () => {
  it('starts a session from a fresh ID token', async () => {
    session.createSession.mockResolvedValue({ uid: 'u1' })
    expect(await startSession('id-token')).toEqual({ ok: true })
    expect(session.createSession).toHaveBeenCalledWith('id-token')
  })

  it('reports failure without saying why', async () => {
    session.createSession.mockRejectedValue(new Error('A recent sign-in is required'))
    expect(await startSession('old-token')).toEqual({ ok: false })
  })
})

describe('endSession', () => {
  it('clears the session cookie', async () => {
    await endSession()
    expect(session.clearSession).toHaveBeenCalledTimes(1)
  })
})
