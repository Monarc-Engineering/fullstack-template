import posthog, { type CaptureResult } from 'posthog-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { initAnalytics, posthogHosts, posthogRewrites, track, withoutGeoIP } from './analytics'

vi.mock('posthog-js', () => ({
  default: { __loaded: false, init: vi.fn(), capture: vi.fn() },
}))

const mocked = posthog as unknown as {
  __loaded: boolean
  init: ReturnType<typeof vi.fn>
  capture: ReturnType<typeof vi.fn>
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
