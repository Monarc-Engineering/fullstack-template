import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted(() => ({ getSessionToken: vi.fn() }))
vi.mock('./session', () => session)

import { backendFetch } from './api'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubEnv('BACKEND_URL', 'http://api.internal:8080')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockResolvedValue(new Response('{}'))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('backendFetch', () => {
  it("calls the API as the signed-in user, with their session cookie as the bearer token", async () => {
    session.getSessionToken.mockResolvedValue('session-cookie')
    await backendFetch('/api/v1/me')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://api.internal:8080/api/v1/me')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-cookie')
    expect(init.cache).toBe('no-store')
  })

  it('sends no Authorization header when nobody is signed in', async () => {
    session.getSessionToken.mockResolvedValue(null)
    await backendFetch('/health')
    expect(new Headers(fetchMock.mock.calls[0][1].headers).has('Authorization')).toBe(false)
  })

  it("keeps the caller's method, body and headers", async () => {
    session.getSessionToken.mockResolvedValue('c')
    await backendFetch('/api/v1/me', { method: 'PUT', body: '{"name":"Ada"}', headers: { 'Content-Type': 'application/json' } })
    const init = fetchMock.mock.calls[0][1]
    expect(init.method).toBe('PUT')
    expect(init.body).toBe('{"name":"Ada"}')
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
  })

  it('fails clearly when BACKEND_URL is not set', async () => {
    vi.stubEnv('BACKEND_URL', '')
    await expect(backendFetch('/api/v1/me')).rejects.toThrow('BACKEND_URL')
  })

  it("keeps an Authorization header the caller sets, e.g. a fresh ID token at sign-in", async () => {
    session.getSessionToken.mockResolvedValue('session-cookie')
    await backendFetch('/api/v1/me', { method: 'POST', headers: { Authorization: 'Bearer fresh-id-token' } })
    expect(new Headers(fetchMock.mock.calls[0][1].headers).get('Authorization')).toBe('Bearer fresh-id-token')
  })
})
