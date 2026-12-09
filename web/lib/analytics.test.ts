import posthog, { type CaptureResult } from 'posthog-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createIdentitySync, initAnalytics, posthogHosts, posthogRewrites, resetOnSignOut, track, withoutGeoIP } from './analytics'

vi.mock('posthog-js', () => ({
  default: {
    __loaded: false,
    init: vi.fn(),
    capture: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    get_property: vi.fn(),
    get_distinct_id: vi.fn(),
  },
}))

const mocked = posthog as unknown as {
  __loaded: boolean
  init: ReturnType<typeof vi.fn>
  capture: ReturnType<typeof vi.fn>
  identify: ReturnType<typeof vi.fn>
  reset: ReturnType<typeof vi.fn>
  get_property: ReturnType<typeof vi.fn>
  get_distinct_id: ReturnType<typeof vi.fn>
}

afterEach(() => {
  mocked.__loaded = false
  vi.clearAllMocks()
})

describe('posthogHosts', () => {
  it("derives the assets and app hosts from the region's ingestion host", () => {
    expect(posthogHosts('https://us.i.posthog.com')).toEqual({
      api: 'https://us.i.posthog.com',
      assets: 'https://us-assets.i.posthog.com',
      ui: 'https://us.posthog.com',
    })
    expect(posthogHosts('https://eu.i.posthog.com/').ui).toBe('https://eu.posthog.com')
  })
})

describe('posthogRewrites', () => {
  it('proxies /ingest to the region, assets first', () => {
    expect(posthogRewrites('https://eu.i.posthog.com/')).toEqual([
      { source: '/ingest/static/:path*', destination: 'https://eu-assets.i.posthog.com/static/:path*' },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
    ])
  })

  it('proxies nothing when PostHog is not configured', () => {
    expect(posthogRewrites(undefined)).toEqual([])
    expect(posthogRewrites('  ')).toEqual([])
  })
})

describe('withoutGeoIP', () => {
  it('turns off the location lookup from the IP address on every event', () => {
    const event = { uuid: '1', event: '$pageview', properties: { $current_url: 'x' } }
    expect(withoutGeoIP(event)?.properties).toEqual({ $current_url: 'x', $geoip_disable: true })
  })

  it('passes a dropped event through', () => {
    expect(withoutGeoIP(null as unknown as CaptureResult)).toBeNull()
  })
})

describe('initAnalytics', () => {
  it('does nothing without a project token or host', () => {
    expect(initAnalytics({ token: '', host: 'https://us.i.posthog.com' })).toBe(false)
    expect(initAnalytics({ token: 'phc_test', host: '' })).toBe(false)
    expect(mocked.init).not.toHaveBeenCalled()
  })

  it('starts PostHog through the site\'s own /ingest, leaving errors and replays to Sentry', () => {
    expect(initAnalytics({ token: 'phc_test', host: 'https://us.i.posthog.com' })).toBe(true)
    expect(mocked.init).toHaveBeenCalledTimes(1)
    const [token, options] = mocked.init.mock.calls[0]
    expect(token).toBe('phc_test')
    expect(options).toMatchObject({
      api_host: '/ingest',
      ui_host: 'https://us.posthog.com',
      person_profiles: 'identified_only',
      capture_exceptions: false,
      disable_session_recording: true,
      before_send: withoutGeoIP,
    })
  })
})

describe('track', () => {
  it('is a no-op while analytics is off', () => {
    track('signed_up')
    expect(mocked.capture).not.toHaveBeenCalled()
  })

  it('captures the event once PostHog is running', () => {
    mocked.__loaded = true
    track('signed_up', { method: 'google' })
    expect(mocked.capture).toHaveBeenCalledWith('signed_up', { method: 'google' })
  })
})

describe('resetOnSignOut', () => {
  it('resets after a user this page identified signs out', () => {
    expect(resetOnSignOut('uid-1', 'identified')).toBe(true)
  })

  it('resets a signed-in identity PostHog kept from an earlier visit', () => {
    expect(resetOnSignOut(null, 'identified')).toBe(true)
  })

  it("keeps an anonymous visitor's ID, so they stay one visitor across visits", () => {
    expect(resetOnSignOut(null, 'anonymous')).toBe(false)
    expect(resetOnSignOut(null, undefined)).toBe(false)
  })
})

describe('identity sync', () => {
  const loaded = () => {
    mocked.__loaded = true
    mocked.get_property.mockReturnValue('anonymous')
  }

  it('does nothing while analytics is off', () => {
    createIdentitySync()('uid-1')
    expect(mocked.identify).not.toHaveBeenCalled()
  })

  it('identifies a signed-in user by Firebase UID only, once', () => {
    loaded()
    const sync = createIdentitySync()
    sync('uid-1')
    sync('uid-1')
    expect(mocked.identify).toHaveBeenCalledTimes(1)
    expect(mocked.identify).toHaveBeenCalledWith('uid-1')
    expect(mocked.reset).not.toHaveBeenCalled()
  })

  it('resets on sign-out', () => {
    loaded()
    const sync = createIdentitySync()
    sync('uid-1')
    mocked.get_property.mockReturnValue('identified')
    sync(null)
    expect(mocked.reset).toHaveBeenCalledTimes(1)
  })

  it("keeps an anonymous visitor's ID on every page load", () => {
    loaded()
    createIdentitySync()(null)
    expect(mocked.reset).not.toHaveBeenCalled()
  })

  it("clears an identity left from an earlier visit when nobody is signed in now", () => {
    loaded()
    mocked.get_property.mockReturnValue('identified')
    createIdentitySync()(null)
    expect(mocked.reset).toHaveBeenCalledTimes(1)
  })

  it("doesn't let a different account inherit the previous one's identity", () => {
    loaded()
    mocked.get_property.mockReturnValue('identified')
    mocked.get_distinct_id.mockReturnValue('uid-old')
    createIdentitySync()('uid-new')
    expect(mocked.reset).toHaveBeenCalledTimes(1)
    expect(mocked.identify).toHaveBeenCalledWith('uid-new')
    expect(mocked.reset.mock.invocationCallOrder[0]).toBeLessThan(mocked.identify.mock.invocationCallOrder[0])
  })
})
