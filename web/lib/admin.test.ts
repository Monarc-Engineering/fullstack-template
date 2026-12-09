import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ backendFetch: vi.fn() }))
vi.mock('./api', () => api)

import { isAdmin } from './admin'

afterEach(() => vi.clearAllMocks())

describe('isAdmin', () => {
  it('asks the API, which holds the allowlist', async () => {
    api.backendFetch.mockResolvedValue(new Response('{}', { status: 200 }))
    expect(await isAdmin()).toBe(true)
    expect(api.backendFetch).toHaveBeenCalledWith('/api/v1/admin/me')
  })

  it.each([401, 403, 404, 500])('is false for %i', async (status) => {
    api.backendFetch.mockResolvedValue(new Response('{}', { status }))
    expect(await isAdmin()).toBe(false)
  })

  it('is false when the API is unreachable', async () => {
    api.backendFetch.mockRejectedValue(new Error('ECONNREFUSED'))
    expect(await isAdmin()).toBe(false)
  })
})
