import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ backendFetch: vi.fn() }))
vi.mock('./api', () => api)

import { fetchUserProfile } from './user-profile'

const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

afterEach(() => vi.clearAllMocks())

describe('fetchUserProfile', () => {
  it('reads the signed-in user from GET /api/v1/me', async () => {
    api.backendFetch.mockResolvedValue(
      respond(200, { data: { uid: 'u1', email: 'ada@example.com', name: 'Ada Lovelace', photoUrl: '', claims: {} } }),
    )
    expect(await fetchUserProfile()).toEqual({ uid: 'u1', email: 'ada@example.com', displayName: 'Ada Lovelace' })
    expect(api.backendFetch).toHaveBeenCalledWith('/api/v1/me')
  })

  it('falls back to the email when the account has no name', async () => {
    api.backendFetch.mockResolvedValue(respond(200, { data: { uid: 'u1', email: 'ada@example.com', name: '' } }))
    expect((await fetchUserProfile()).displayName).toBe('ada@example.com')
  })

  it('throws on a non-2xx response', async () => {
    api.backendFetch.mockResolvedValue(respond(401, { error: { code: 'unauthorized' } }))
    await expect(fetchUserProfile()).rejects.toThrow('401')
  })

  it('throws when the response has no data envelope', async () => {
    api.backendFetch.mockResolvedValue(respond(200, {}))
    await expect(fetchUserProfile()).rejects.toThrow('data envelope')
  })
})
