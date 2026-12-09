import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import Home from '../app/page'

vi.mock('@/features/auth/hooks/useSession', () => ({
  useSession: vi.fn(() => ({ user: null, isAuthenticated: false, isLoading: false })),
}))

describe('Home page', () => {
  it('renders without crashing', () => {
    const { container } = render(<Home />)
    expect(container.firstChild).toBeInTheDocument()
  })
})
