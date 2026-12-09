import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ backendFetch: vi.fn(), captureException: vi.fn() }))
vi.mock('./api', () => ({ backendFetch: mocks.backendFetch }))
vi.mock('@sentry/nextjs', () => ({ captureException: mocks.captureException }))

import { ensureUser } from './ensure-user'

afterEach(() => vi.clearAllMocks())

describe('ensureUser', () => {
  it("asks the API to create the user's record with the fresh ID token", async () => {
    mocks.backendFetch.mockResolvedValue(new Response('{}', { status: 201 }))
    expect(await ensureUser('fresh-id-token')).toBe(true)
    expect(mocks.backendFetch).toHaveBeenCalledWith('/api/v1/me', {
      method: 'POST',
      headers: { Authorization: 'Bearer fresh-id-token' },
    })
  })

  it('treats an existing record (200) as success', async () => {
    mocks.backendFetch.mockResolvedValue(new Response('{}', { status: 200 }))
    expect(await ensureUser('t')).toBe(true)
    expect(mocks.captureException).not.toHaveBeenCalled()
  })

  it('reports a failure to Sentry without throwing, so sign-in still completes', async () => {
    mocks.backendFetch.mockResolvedValue(new Response('{}', { status: 500 }))
    expect(await ensureUser('t')).toBe(false)
    expect(mocks.captureException).toHaveBeenCalledTimes(1)
  })

  it('survives an unreachable API', async () => {
    mocks.backendFetch.mockRejectedValue(new Error('ECONNREFUSED'))
    expect(await ensureUser('t')).toBe(false)
    expect(mocks.captureException).toHaveBeenCalledTimes(1)
  })
})
