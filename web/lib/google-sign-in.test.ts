import { webcrypto } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finishGoogleSignIn, googleSignInUrl, takeGoogleSignIn } from './google-sign-in'

describe('Google sign-in', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.stubGlobal('crypto', webcrypto)
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'client')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('goes to Google’s account picker and comes back to this origin', async () => {
    const url = new URL(await googleSignInUrl({ callbackUrl: '/jobs' }))
    const stored = takeGoogleSignIn()!
    expect(url.origin).toBe('https://accounts.google.com')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'client',
      redirect_uri: `${window.location.origin}/login/google`,
      prompt: 'select_account',
      state: stored.state,
      code_challenge_method: 'S256',
    })
    expect(url.href).not.toContain(stored.verifier)
    expect(stored.callbackUrl).toBe('/jobs')
    // Used once.
    expect(takeGoogleSignIn()).toBeNull()
  })

  it('trades the code for an access token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ accessToken: 'token' }))
    vi.stubGlobal('fetch', fetchMock)
    const stored = { state: 's', verifier: 'v' }
    await expect(finishGoogleSignIn(stored, new URLSearchParams('state=s&code=c'))).resolves.toBe('token')
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ code: 'c', verifier: 'v' })
  })

  it('refuses a return this tab didn’t start, and names what went wrong', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: 'invalid_grant' }, { status: 502 }))
    vi.stubGlobal('fetch', fetchMock)
    const stored = { state: 's', verifier: 'v' }
    await expect(finishGoogleSignIn(stored, new URLSearchParams('state=other&code=c'))).rejects.toMatchObject({ code: 'state-mismatch' })
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(finishGoogleSignIn(stored, new URLSearchParams('state=s&code=c'))).rejects.toMatchObject({ code: 'invalid_grant' })
  })
})
