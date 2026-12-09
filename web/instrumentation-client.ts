// Runs in the browser before the app starts (Next's instrumentation-client
// convention). Replaces sentry.client.config.ts, which Turbopack never loads.
import * as Sentry from '@sentry/nextjs'
import { initAnalytics } from '@/lib/analytics'
import { baseSentryOptions } from '@/lib/sentry'

// Errors, tracing and logs (lib/sentry.ts), plus Session Replay. Replay keeps
// its privacy defaults: every piece of text is masked and every image, video
// and embed blocked.
Sentry.init({
  ...baseSentryOptions(),
  integrations: [Sentry.replayIntegration()],
  // Carry traces on to the Go API, so a page's API calls join its trace.
  // The API's CORS policy allows the sentry-trace and baggage headers.
  tracePropagationTargets: [
    'localhost',
    /^\//,
    ...(process.env.NEXT_PUBLIC_BACKEND_URL ? [process.env.NEXT_PUBLIC_BACKEND_URL] : []),
  ],
  // Record one session in ten, and every session that hits an error.
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
})

// Product analytics, when configured (lib/analytics.ts).
initAnalytics()

// Traces page changes made by the App Router.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
