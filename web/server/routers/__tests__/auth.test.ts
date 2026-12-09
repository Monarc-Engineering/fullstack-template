import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SessionUser } from '@/lib/session'

const session = vi.hoisted(() => ({ getSession: vi.fn() }))
vi.mock('@/lib/session', () => session)

import { appRouter } from '../_app'
import { createTRPCContext } from '../../trpc'

function makeContext(user: SessionUser | null = null) {
  const req = new Request('http://localhost/api/trpc') as import('next/server').NextRequest
  session.getSession.mockResolvedValue(user)
  return createTRPCContext({ req })
}

const signedIn: SessionUser = { uid: '123', email: 'test@example.com', name: 'Test User', picture: null }

describe('protectedProcedure', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('throws UNAUTHORIZED when no session present', async () => {
    const caller = appRouter.createCaller(await makeContext(null))
    await expect(caller.auth.session()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it("returns the session cookie's user", async () => {
    const caller = appRouter.createCaller(await makeContext(signedIn))
    expect(await caller.auth.session()).toEqual({ authenticated: true, user: signedIn })
  })
})
