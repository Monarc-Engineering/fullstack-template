// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '../route'

const verifier = 'v'.repeat(43)
const fetchMock = vi.fn()

function request(origin = 'http://localhost:3000', body: unknown = { code: 'c', verifier }) {
  return new NextRequest('http://localhost:3000/api/google-sign-in', {
    method: 'POST',
    headers: { origin, host: 'localhost:3000' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/google-sign-in', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', fetchMock.mockReset())
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'client')
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('returns only the access token', async () => {
    fetchMock.mockResolvedValue(Response.json({ access_token: 'token', id_token: 'id' }))
    const res = await POST(request())
    expect(await res.json()).toEqual({ accessToken: 'token' })
    const sent = fetchMock.mock.calls[0]![1].body as URLSearchParams
    expect(Object.fromEntries(sent)).toMatchObject({
      client_secret: 'secret',
      code_verifier: verifier,
      redirect_uri: 'http://localhost:3000/login/google',
    })
  })

  it('refuses other sites and malformed requests without calling Google', async () => {
    expect((await POST(request('https://evil.test'))).status).toBe(403)
    expect((await POST(request(undefined, { code: 'c' }))).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('passes on Google’s reason, and says when it isn’t set up', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    const refused = await POST(request())
    expect([refused.status, await refused.json()]).toEqual([502, { error: 'invalid_grant' }])
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    expect((await POST(request())).status).toBe(503)
  })
})
