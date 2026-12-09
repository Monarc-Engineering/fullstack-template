import posthog, { type BeforeSendFn } from 'posthog-js'

// Product analytics in PostHog (docs/analytics.md): page views and the events
// the app tracks with track().
//
// Privacy defaults: no location lookup from the IP address, person profiles
// only for signed-in users, no session recordings (Sentry Replay covers
// that) and no exception capture (errors go to Sentry). Events go through
// the site's own /ingest (next.config.ts), so ad blockers that block
// posthog.com don't drop them.
//
// Off unless NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN and NEXT_PUBLIC_POSTHOG_HOST
// are set. Leave them unset locally and on previews so they aren't counted.

/** The region's hosts, from its ingestion host (https://us.i.posthog.com or https://eu.i.posthog.com). */
export const posthogHosts = (host: string) => {
  const api = host.trim().replace(/\/+$/, '')
  return {
    api,
    assets: api.replace('.i.posthog.com', '-assets.i.posthog.com'),
    ui: api.replace('.i.posthog.com', '.posthog.com'),
  }
}

/** next.config.ts rewrites that proxy /ingest to the region; none when PostHog is off. */
export const posthogRewrites = (host: string | undefined) => {
  if (!host?.trim()) return []
  const { api, assets } = posthogHosts(host)
  return [
    { source: '/ingest/static/:path*', destination: `${assets}/static/:path*` },
    { source: '/ingest/:path*', destination: `${api}/:path*` },
  ]
}

/**
 * before_send: no location from the IP address. Set on every event as it is
 * sent, so posthog.reset() can't clear it the way it clears register()ed
 * properties.
 */
export const withoutGeoIP: BeforeSendFn = (event) =>
  event && { ...event, properties: { ...event.properties, $geoip_disable: true } }

/** Starts PostHog in the browser (instrumentation-client.ts); false when analytics is off. */
export const initAnalytics = ({
  token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
  host = process.env.NEXT_PUBLIC_POSTHOG_HOST,
}: { token?: string; host?: string } = {}) => {
  if (!token?.trim() || !host?.trim()) return false
  posthog.init(token.trim(), {
    api_host: '/ingest',
    ui_host: posthogHosts(host).ui,
    defaults: '2026-08-30',
    person_profiles: 'identified_only',
    capture_exceptions: false,
    disable_session_recording: true,
    before_send: withoutGeoIP,
  })
  return true
}

/** Records a product event; a no-op while analytics is off. */
export const track = (event: string, properties?: Record<string, unknown>) => {
  if (!posthog.__loaded) return
  posthog.capture(event, properties)
}

/**
 * When nobody is signed in, whether PostHog's identity must be cleared: when
 * someone signed out on this page, or when PostHog's storage still holds a
 * signed-in user from an earlier visit (its persisted $user_state). Never for
 * an anonymous visitor — resetting them on every load would make each visit a
 * new person. From common-mind.
 */
export const resetOnSignOut = (identifiedThisPage: string | null, userState: unknown) =>
  identifiedThisPage !== null || userState === 'identified'

/**
 * Keeps PostHog's identity in step with who is signed in. Identifies by
 * Firebase UID only — no email or name. Resets on sign-out, and before
 * identifying a different account, so one person's events never carry on
 * under another's ID. A no-op while analytics is off.
 */
export function createIdentitySync() {
  let identifiedThisPage: string | null = null
  return (uid: string | null) => {
    if (!posthog.__loaded) return
    if (uid === null) {
      if (resetOnSignOut(identifiedThisPage, posthog.get_property('$user_state'))) posthog.reset()
      identifiedThisPage = null
      return
    }
    if (uid === identifiedThisPage) return
    const persistedOther =
      posthog.get_property('$user_state') === 'identified' && posthog.get_distinct_id() !== uid
    if (identifiedThisPage !== null || persistedOther) posthog.reset()
    posthog.identify(uid)
    identifiedThisPage = uid
  }
}

/** The app's identity sync (components/common/AnalyticsIdentity.tsx). */
export const syncIdentity = createIdentitySync()
