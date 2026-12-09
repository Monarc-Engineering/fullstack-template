import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DashboardLoading from '../loading'

describe('dashboard loading state', () => {
  it('shows the loader while a dashboard page loads', () => {
    render(<DashboardLoading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })
})
