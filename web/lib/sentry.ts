// Options shared by Sentry in all three runtimes: the browser
// (instrumentation-client.ts), Node.js (sentry.server.config.ts) and edge
// (sentry.edge.config.ts). No runtime Sentry import here, so it is cheap to test.
//
// Off unless NEXT_PUBLIC_SENTRY_DSN is set. sendDefaultPii stays off (its
// default), and beforeSend drops the request headers that still carry the
// visitor's IP address or cookies, so Sentry gets no personal data.
//
// NEXT_PUBLIC_* variables are read by their literal names in the defaults
// below so Next can inline them into the browser bundle.
import type { ErrorEvent } from '@sentry/nextjs'

/** The share of requests and navigations traced: all of them in development, one in ten elsewhere. */
export const tracesSampleRate = (nodeEnv: string | undefined = process.env.NODE_ENV) =>
  nodeEnv === 'development' ? 1.0 : 0.1

/**
 * The environment events are filed under. NEXT_PUBLIC_SENTRY_ENVIRONMENT
 * when set (e.g. "staging"); otherwise Vercel's own environment (production,
 * preview or development), so previews aren't filed as production; otherwise
 * NODE_ENV.
 */
export const sentryEnvironment = ({
  explicit = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
  vercel = process.env.NEXT_PUBLIC_VERCEL_ENV,
  nodeEnv = process.env.NODE_ENV,
}: { explicit?: string; vercel?: string; nodeEnv?: string } = {}) =>
  explicit?.trim() || vercel?.trim() || nodeEnv || 'development'

/** Request headers that carry the visitor's IP address, or their cookies. */
const PRIVATE_REQUEST_HEADERS = new Set([
  'x-forwarded-for',
  'x-real-ip',
  'forwarded',
  'x-vercel-forwarded-for',
  'x-vercel-proxied-for',
  'cf-connecting-ip',
  'true-client-ip',
  'x-client-ip',
  'cookie',
])

/** beforeSend: drop private request headers from an event before it leaves. */
export function scrubPrivateHeaders(event: ErrorEvent): ErrorEvent {
  const headers = event.request?.headers
  if (!headers) return event
  for (const name of Object.keys(headers)) {
    if (PRIVATE_REQUEST_HEADERS.has(name.toLowerCase())) delete headers[name]
  }
  return event
}

/** What every runtime passes to Sentry.init: errors, tracing and logs, without personal data. */
export const baseSentryOptions = ({
  dsn = process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment = sentryEnvironment(),
  nodeEnv = process.env.NODE_ENV,
}: { dsn?: string; environment?: string; nodeEnv?: string } = {}) => ({
  dsn: dsn || undefined,
  environment,
  tracesSampleRate: tracesSampleRate(nodeEnv),
  enableLogs: true,
  debug: false,
  beforeSend: scrubPrivateHeaders,
})
