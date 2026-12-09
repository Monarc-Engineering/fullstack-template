import { beforeEach, describe, expect, it, vi } from 'vitest'

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options?: Record<string, unknown>) => jar.set(name, { value, options }),
    delete: (name: string) => jar.delete(name),
  }),
}))

const adminAuth = {
  verifyIdToken: vi.fn(),
  createSessionCookie: vi.fn(),
  verifySessionCookie: vi.fn(),
}
vi.mock('./firebase-admin', () => ({ getAdminAuth: () => adminAuth }))

import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  clearSession,
  createSession,
  getSession,
  getSessionToken,
  isRecentSignIn,
  sessionCookieOptions,
} from './session'

const now = () => Math.floor(Date.now() / 1000)

beforeEach(() => {
  jar.clear()
  vi.clearAllMocks()
})

describe('sessionCookieOptions', () => {
  it('is httpOnly, lax and site-wide, secure outside development', () => {
    expect(sessionCookieOptions('production')).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    })
    expect(sessionCookieOptions('development').secure).toBe(false)
  })
})

describe('isRecentSignIn', () => {
  it('accepts a sign-in from the last five minutes only', () => {
    expect(isRecentSignIn(now() - 60, now())).toBe(true)
    expect(isRecentSignIn(now() - 6 * 60, now())).toBe(false)
  })
})

describe('createSession', () => {
  it('trades a fresh ID token for an httpOnly session cookie', async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: 'u1', email: 'a@b.c', name: 'Ada', picture: null, auth_time: now() - 10 })
    adminAuth.createSessionCookie.mockResolvedValue('minted-cookie')

    const user = await createSession('id-token')

    expect(adminAuth.createSessionCookie).toHaveBeenCalledWith('id-token', { expiresIn: SESSION_MAX_AGE_SECONDS * 1000 })
    expect(jar.get(SESSION_COOKIE)?.value).toBe('minted-cookie')
    expect(jar.get(SESSION_COOKIE)?.options).toMatchObject({ httpOnly: true, sameSite: 'lax' })
    expect(user).toEqual({ uid: 'u1', email: 'a@b.c', name: 'Ada', picture: null })
  })

  it('refuses an ID token from an old sign-in, so a stolen token cannot mint a long session', async () => {
    adminAuth.verifyIdToken.mockResolvedValue({ uid: 'u1', auth_time: now() - 3600 })
    await expect(createSession('old-token')).rejects.toThrow(/recent sign-in/)
    expect(adminAuth.createSessionCookie).not.toHaveBeenCalled()
    expect(jar.has(SESSION_COOKIE)).toBe(false)
  })

  it('refuses an invalid ID token', async () => {
    adminAuth.verifyIdToken.mockRejectedValue(new Error('bad token'))
    await expect(createSession('forged')).rejects.toThrow()
    expect(jar.has(SESSION_COOKIE)).toBe(false)
  })
})

describe('getSession', () => {
  it('is null without a cookie', async () => {
    expect(await getSession()).toBeNull()
    expect(adminAuth.verifySessionCookie).not.toHaveBeenCalled()
  })

  it('returns the user of a valid session cookie', async () => {
    jar.set(SESSION_COOKIE, { value: 'cookie' })
    adminAuth.verifySessionCookie.mockResolvedValue({ uid: 'u1', email: 'a@b.c' })
    expect(await getSession()).toEqual({ uid: 'u1', email: 'a@b.c', name: null, picture: null })
  })

  it('is null for an expired or forged cookie', async () => {
    jar.set(SESSION_COOKIE, { value: 'expired' })
    adminAuth.verifySessionCookie.mockRejectedValue(new Error('expired'))
    expect(await getSession()).toBeNull()
  })
})

describe('getSessionToken / clearSession', () => {
  it('reads and clears the raw cookie', async () => {
    jar.set(SESSION_COOKIE, { value: 'cookie' })
    expect(await getSessionToken()).toBe('cookie')
    await clearSession()
    expect(await getSessionToken()).toBeNull()
  })
})
