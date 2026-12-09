import { beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted(() => ({ createSession: vi.fn(), clearSession: vi.fn() }))
vi.mock('@/lib/session', () => session)
const users = vi.hoisted(() => ({ ensureUser: vi.fn() }))
vi.mock('@/lib/ensure-user', () => users)

import { endSession, startSession } from '../actions'

beforeEach(() => vi.clearAllMocks())

describe('startSession', () => {
  it('starts a session from a fresh ID token', async () => {
    session.createSession.mockResolvedValue({ uid: 'u1' })
    expect(await startSession('id-token')).toEqual({ ok: true })
    expect(session.createSession).toHaveBeenCalledWith('id-token')
  })

  it("creates the user's record once the session is set — on sign-up and every sign-in", async () => {
    session.createSession.mockResolvedValue({ uid: 'u1' })
    await startSession('id-token')
    expect(users.ensureUser).toHaveBeenCalledWith('id-token')
    expect(session.createSession.mock.invocationCallOrder[0]).toBeLessThan(users.ensureUser.mock.invocationCallOrder[0])
  })

  it('still signs in when the record could not be created (retried next sign-in)', async () => {
    session.createSession.mockResolvedValue({ uid: 'u1' })
    users.ensureUser.mockResolvedValue(false)
    expect(await startSession('id-token')).toEqual({ ok: true })
  })

  it('never creates a record for a refused session', async () => {
    session.createSession.mockRejectedValue(new Error('A recent sign-in is required'))
    await startSession('old-token')
    expect(users.ensureUser).not.toHaveBeenCalled()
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
