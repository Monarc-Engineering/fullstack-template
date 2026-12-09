import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ syncIdentity: vi.fn(), useSession: vi.fn() }))
vi.mock('@/lib/analytics', () => ({ syncIdentity: mocks.syncIdentity }))
vi.mock('@/features/auth/hooks/useSession', () => ({ useSession: mocks.useSession }))

import { AnalyticsIdentity } from '../AnalyticsIdentity'

beforeEach(() => vi.clearAllMocks())

describe('AnalyticsIdentity', () => {
  it('waits while Firebase restores the sign-in', () => {
    mocks.useSession.mockReturnValue({ user: null, isAuthenticated: false, isLoading: true })
    render(<AnalyticsIdentity />)
    expect(mocks.syncIdentity).not.toHaveBeenCalled()
  })

  it('identifies the signed-in user', () => {
    mocks.useSession.mockReturnValue({ user: { id: 'uid-1' }, isAuthenticated: true, isLoading: false })
    render(<AnalyticsIdentity />)
    expect(mocks.syncIdentity).toHaveBeenCalledWith('uid-1')
  })

  it('reports nobody signed in', () => {
    mocks.useSession.mockReturnValue({ user: null, isAuthenticated: false, isLoading: false })
    const { container } = render(<AnalyticsIdentity />)
    expect(mocks.syncIdentity).toHaveBeenCalledWith(null)
    expect(container).toBeEmptyDOMElement()
  })
})
