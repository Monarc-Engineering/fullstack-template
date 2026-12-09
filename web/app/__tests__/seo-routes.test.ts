import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

const load = async () => ({
  robots: (await import('../robots')).default,
  sitemap: (await import('../sitemap')).default,
  manifest: (await import('../manifest')).default,
})

describe('robots.txt', () => {
  it('keeps signed-in areas and the API out, and points at the sitemap', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.example.com')
    const { robots } = await load()
    expect(robots()).toEqual({
      rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/dashboard', '/settings'] }],
      sitemap: 'https://app.example.com/sitemap.xml',
    })
  })

  it('shuts everything on a deployment that must not be indexed', async () => {
    vi.stubEnv('NEXT_PUBLIC_NO_INDEX', 'true')
    const { robots } = await load()
    expect(robots().rules).toEqual([{ userAgent: '*', disallow: '/' }])
  })
})

describe('sitemap.xml', () => {
  it('lists the public pages as absolute URLs', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.example.com')
    const { sitemap } = await load()
    expect(sitemap().map((entry) => entry.url)).toEqual(['https://app.example.com/'])
  })
})

describe('manifest', () => {
  it('describes the app for installing to a home screen', async () => {
    const { manifest } = await load()
    expect(manifest()).toMatchObject({ start_url: '/', display: 'standalone', icons: [{ src: '/favicon.ico' }] })
  })
})
