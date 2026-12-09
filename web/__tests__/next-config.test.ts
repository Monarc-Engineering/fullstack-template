import { afterEach, describe, expect, it, vi } from 'vitest'

import { sentryBuildOptions } from '../next.config'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('sentryBuildOptions', () => {
  it('uploads source maps to the org and project named in the environment', () => {
    expect(sentryBuildOptions({ SENTRY_ORG: 'acme', SENTRY_PROJECT: 'web' })).toMatchObject({
      org: 'acme',
      project: 'web',
      widenClientFileUpload: true,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
    })
  })

  it('leaves org and project unset, rather than empty, when they are not configured', () => {
    const options = sentryBuildOptions({ SENTRY_ORG: '', SENTRY_PROJECT: undefined })
    expect(options.org).toBeUndefined()
    expect(options.project).toBeUndefined()
  })

  it('reads them from process.env by default', () => {
    vi.stubEnv('SENTRY_ORG', 'from-env-org')
    vi.stubEnv('SENTRY_PROJECT', 'from-env-project')
    expect(sentryBuildOptions()).toMatchObject({ org: 'from-env-org', project: 'from-env-project' })
  })
})
