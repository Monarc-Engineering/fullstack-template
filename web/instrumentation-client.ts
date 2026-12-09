// Runs in the browser before the app starts (Next's instrumentation-client
// convention). Replaces sentry.client.config.ts, which Turbopack never loads.
import * as Sentry from '@sentry/nextjs'
import { baseSentryOptions } from '@/lib/sentry'

// Errors, tracing and logs (lib/sentry.ts), plus Session Replay. Replay keeps
// its privacy defaults: every piece of text is masked and every image, video
// and embed blocked.
Sentry.init({
  ...baseSentryOptions(),
  integrations: [Sentry.replayIntegration()],
  // Record one session in ten, and every session that hits an error.
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
})

// Traces page changes made by the App Router.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
