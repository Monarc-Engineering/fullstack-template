import { existsSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Sentry from '@sentry/nextjs'

// Mock @sentry/nextjs so tests don't try to connect
vi.mock('@sentry/nextjs', () => ({
  init: vi.fn(),
  replayIntegration: vi.fn(() => ({ name: 'Replay' })),
  captureRequestError: vi.fn(),
  captureRouterTransitionStart: vi.fn(),
}))

vi.mock('@/lib/analytics', () => ({ initAnalytics: vi.fn() }))

const init = vi.mocked(Sentry.init)

/** The options of the one Sentry.init call the imported module made. */
const initOptions = () => {
  expect(init).toHaveBeenCalledTimes(1)
  return init.mock.calls[0][0] ?? {}
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2')
  vi.stubEnv('NEXT_PUBLIC_SENTRY_ENVIRONMENT', 'staging')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.doUnmock('../sentry.server.config')
  vi.doUnmock('../sentry.edge.config')
})

describe.each([
  ['server', '../sentry.server.config'],
  ['edge', '../sentry.edge.config'],
])('%s config', (_runtime, file) => {
  it('starts Sentry with the shared options', async () => {
    await import(file)
    expect(initOptions()).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/2',
      environment: 'staging',
      tracesSampleRate: 0.1,
      enableLogs: true,
    })
  })
})

describe('instrumentation.ts', () => {
  const loaded: string[] = []

  beforeEach(() => {
    loaded.length = 0
    vi.doMock('../sentry.server.config', () => {
      loaded.push('server')
      return {}
    })
    vi.doMock('../sentry.edge.config', () => {
      loaded.push('edge')
      return {}
    })
  })

  it('loads the server config in the Node.js runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    const { register } = await import('../instrumentation')
    await register()
    expect(loaded).toEqual(['server'])
  })

  it('loads the edge config in the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge')
    const { register } = await import('../instrumentation')
    await register()
    expect(loaded).toEqual(['edge'])
  })

  it('loads neither outside a Next.js server runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', '')
    const { register } = await import('../instrumentation')
    await register()
    expect(loaded).toEqual([])
  })

  it('reports server request errors to Sentry', async () => {
    const { onRequestError } = await import('../instrumentation')
    expect(onRequestError).toBe(Sentry.captureRequestError)
  })
})

describe('instrumentation-client.ts', () => {
  it('starts Sentry with the shared options and Session Replay', async () => {
    await import('../instrumentation-client')
    expect(initOptions()).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/2',
      environment: 'staging',
      tracesSampleRate: 0.1,
      enableLogs: true,
      integrations: [{ name: 'Replay' }],
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
    })
  })

  it('carries traces on to the Go API', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'https://api.example.com')
    await import('../instrumentation-client')
    expect(initOptions().tracePropagationTargets).toEqual(['localhost', /^\//, 'https://api.example.com'])
  })

  it("keeps Session Replay's privacy defaults (all text masked, all media blocked)", async () => {
    await import('../instrumentation-client')
    expect(Sentry.replayIntegration).toHaveBeenCalledWith()
  })

  it('starts product analytics too', async () => {
    const { initAnalytics } = await import('@/lib/analytics')
    await import('../instrumentation-client')
    expect(initAnalytics).toHaveBeenCalledTimes(1)
  })

  it('traces client-side navigations', async () => {
    const { onRouterTransitionStart } = await import('../instrumentation-client')
    expect(onRouterTransitionStart).toBe(Sentry.captureRouterTransitionStart)
  })

  it('replaces sentry.client.config.ts, which Turbopack never loads', () => {
    expect(existsSync(path.resolve(__dirname, '../sentry.client.config.ts'))).toBe(false)
  })
})
