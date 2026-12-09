import { describe, expect, it } from 'vitest'
import type { ErrorEvent } from '@sentry/nextjs'
import { baseSentryOptions, scrubPrivateHeaders, sentryEnvironment, tracesSampleRate } from './sentry'

describe('tracesSampleRate', () => {
  it('traces every request in development', () => {
    expect(tracesSampleRate('development')).toBe(1.0)
  })

  it('traces one request in ten everywhere else', () => {
    expect(tracesSampleRate('production')).toBe(0.1)
    expect(tracesSampleRate('test')).toBe(0.1)
    expect(tracesSampleRate(undefined)).toBe(0.1)
  })
})

describe('sentryEnvironment', () => {
  it('uses NEXT_PUBLIC_SENTRY_ENVIRONMENT when it is set', () => {
    expect(sentryEnvironment({ explicit: 'staging', vercel: 'preview', nodeEnv: 'production' })).toBe('staging')
  })

  it('trims the configured name and ignores a blank one', () => {
    expect(sentryEnvironment({ explicit: '  staging ', nodeEnv: 'production' })).toBe('staging')
    expect(sentryEnvironment({ explicit: '   ', vercel: 'preview', nodeEnv: 'production' })).toBe('preview')
  })

  it("falls back to Vercel's environment, so previews aren't reported as production", () => {
    expect(sentryEnvironment({ vercel: 'preview', nodeEnv: 'production' })).toBe('preview')
  })

  it('falls back to NODE_ENV off Vercel, then to development', () => {
    expect(sentryEnvironment({ vercel: '', nodeEnv: 'production' })).toBe('production')
    expect(sentryEnvironment({ nodeEnv: '' })).toBe('development')
  })
})

describe('scrubPrivateHeaders', () => {
  it("removes headers that carry the visitor's IP address or cookies", () => {
    const event = {
      request: {
        headers: {
          'X-Forwarded-For': '203.0.113.7',
          'x-real-ip': '203.0.113.7',
          'cf-connecting-ip': '203.0.113.7',
          cookie: 'session=secret',
          'user-agent': 'test-agent',
        },
      },
    } as unknown as ErrorEvent
    expect(scrubPrivateHeaders(event).request?.headers).toEqual({ 'user-agent': 'test-agent' })
  })

  it('leaves events without request headers alone', () => {
    const event = { message: 'boom' } as ErrorEvent
    expect(scrubPrivateHeaders(event)).toEqual({ message: 'boom' })
  })
})

describe('baseSentryOptions', () => {
  it('turns on errors, tracing and logs for the given DSN and environment', () => {
    expect(baseSentryOptions({ dsn: 'https://k@o1.ingest.sentry.io/2', environment: 'staging', nodeEnv: 'production' })).toMatchObject({
      dsn: 'https://k@o1.ingest.sentry.io/2',
      environment: 'staging',
      tracesSampleRate: 0.1,
      enableLogs: true,
      debug: false,
      beforeSend: scrubPrivateHeaders,
    })
  })

  it('leaves the DSN undefined when none is configured, which keeps Sentry off', () => {
    expect(baseSentryOptions({ dsn: '', environment: 'development', nodeEnv: 'development' }).dsn).toBeUndefined()
  })

  it('never turns on default personal data (IP addresses, cookies, request bodies)', () => {
    expect(baseSentryOptions({ environment: 'production', nodeEnv: 'production' })).not.toHaveProperty('sendDefaultPii')
  })
})
