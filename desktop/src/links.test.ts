import { describe, expect, it } from 'vitest'
import { linkInArgs, linkTarget, sealedSignIn } from './links'

const APP = 'https://app.example.com'

describe('linkTarget', () => {
  it.each([
    [`${APP}/docs/new`, 'app'],
    [`blob:${APP}/1b9d6bcd`, 'app'],
    ['about:blank', 'app'],
    ['https://example.com/cv.pdf', 'browser'],
    // Look-alikes of the app's own address are still the outside web.
    ['https://app.example.com.evil.test/', 'browser'],
    ['https://app.example.com@evil.test/', 'browser'],
    ['http://app.example.com/', 'browser'],
    ['mailto:hello@example.com', 'browser'],
    ['file:///etc/passwd', 'blocked'],
    ['smb://host/share', 'blocked'],
    ['javascript:alert(1)', 'blocked'],
    ['not a url', 'blocked'],
  ])('%s → %s', (url, target) => {
    expect(linkTarget(url, APP)).toBe(target)
  })
})

describe('sealedSignIn', () => {
  it('reads the sealed value from a sign-in link', () => {
    expect(sealedSignIn('company-template://sign-in?sealed=aB_-.9')).toBe('aB_-.9')
  })

  it.each(['company-template://sign-in', 'company-template://other?sealed=a', 'https://sign-in?sealed=a', 'company-template://sign-in?sealed=%3Cb%3E', 'junk'])(
    'ignores %s',
    (link) => expect(sealedSignIn(link)).toBeNull(),
  )
})

it('finds the link among launch arguments', () => {
  expect(linkInArgs(['/usr/bin/app', '--flag', 'company-template://sign-in?sealed=a'])).toBe('company-template://sign-in?sealed=a')
  expect(linkInArgs(['/usr/bin/app'])).toBeUndefined()
})
