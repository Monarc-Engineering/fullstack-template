// Runs once when a Next.js server starts (Next's instrumentation convention):
// starts Sentry for the runtime it is in, and reports errors from Server
// Components, route handlers, Server Actions and the proxy.
import * as Sentry from '@sentry/nextjs'

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}

export const onRequestError = Sentry.captureRequestError
