import { describe, expect, it } from 'vitest'
import { abs, allowIndexing, siteUrl } from './site'

describe('siteUrl', () => {
  it('uses NEXT_PUBLIC_SITE_URL, without a trailing slash', () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: 'https://app.example.com/' })).toBe('https://app.example.com')
  })

  it("falls back to Vercel's production domain, then localhost", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'my-app.vercel.app' })).toBe('https://my-app.vercel.app')
    expect(siteUrl({})).toBe('http://localhost:3000')
  })
})

describe('abs', () => {
  it('makes an absolute URL on the site', () => {
    expect(abs('/sitemap.xml', 'https://app.example.com')).toBe('https://app.example.com/sitemap.xml')
  })
})

describe('allowIndexing', () => {
  it('lets search engines in by default', () => {
    expect(allowIndexing({})).toBe(true)
  })

  it('keeps staging and previews out, so they never compete with production', () => {
    expect(allowIndexing({ NEXT_PUBLIC_NO_INDEX: 'true' })).toBe(false)
    expect(allowIndexing({ VERCEL_ENV: 'preview' })).toBe(false)
    expect(allowIndexing({ VERCEL_ENV: 'production' })).toBe(true)
  })
})
