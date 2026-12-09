import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
  it.each([
    ['/settings', '/settings'],
    ['/dashboard?tab=2#top', '/dashboard?tab=2#top'],
    [null, '/'],
    [undefined, '/'],
    ['', '/'],
    ['https://evil.test', '/'],
    ['//evil.test', '/'],
    ['/\\evil.test', '/'],
    ['settings', '/'],
    ['javascript:alert(1)', '/'],
    // Browsers strip tabs and newlines, so these would become //evil.test.
    ['/\t/evil.test', '/'],
    ['/\n/evil.test', '/'],
    // Encoded, they stay a path on this site.
    ['/%09/evil.test', '/%09/evil.test'],
  ])('%s -> %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })

  it('uses the provided fallback', () => {
    expect(safeRedirect('https://evil.test', '/dashboard')).toBe('/dashboard')
  })
})
