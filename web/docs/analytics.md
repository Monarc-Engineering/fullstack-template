---
topic: analytics
last_verified: 2026-12-10
sources:
  - lib/analytics.ts
  - instrumentation-client.ts
  - next.config.ts
  - .env.example
---

# Product analytics (PostHog)

`posthog-js` 1.458.0. Errors, traces and replays are Sentry's job (see [observability](observability.md)); PostHog is for product analytics only.

## Turning it on

| Variable | Example | Notes |
|---|---|---|
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | `phc_...` | Public project token. Unset → analytics off |
| `NEXT_PUBLIC_POSTHOG_HOST` | `https://eu.i.posthog.com` | The region's ingestion host. Unset → analytics off, no proxy |

Set both on production only, so local runs and previews aren't counted.

## How it starts

`instrumentation-client.ts` calls `initAnalytics()` (`lib/analytics.ts`) after Sentry. It returns `false` and does nothing when either variable is missing.

`posthog.init` options:

| Option | Value | Why |
|---|---|---|
| `api_host` | `/ingest` | Events go through this site; ad blockers that block posthog.com don't drop them |
| `ui_host` | the region's app host | Links from the toolbar open the right PostHog region |
| `person_profiles` | `identified_only` | Anonymous visitors don't create person profiles |
| `capture_exceptions` | `false` | Errors go to Sentry |
| `disable_session_recording` | `true` | Sentry Replay already records sessions, masked |
| `before_send` | `withoutGeoIP` | Sets `$geoip_disable` on every event, so no location is derived from the IP address |

## The /ingest proxy

`next.config.ts` adds two rewrites from `posthogRewrites(NEXT_PUBLIC_POSTHOG_HOST)`: `/ingest/static/*` to the region's assets host and `/ingest/*` to its ingestion host. `skipTrailingSlashRedirect: true` is required — PostHog's API paths end in a slash, and Next's trailing-slash redirect would break ingestion. With no host set there are no rewrites.

## Tracking an event

```ts
import { track } from '@/lib/analytics'

track('project_created', { template: 'blank' })
```

`track` is a no-op while analytics is off, so call sites need no guard. Never put names, email addresses or other personal data in event properties.

## Privacy policy

If you turn PostHog on, list it in your privacy policy as a processor of usage data.
