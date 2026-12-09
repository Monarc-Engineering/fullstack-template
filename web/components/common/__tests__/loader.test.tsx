import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Loader from '../loader'

describe('Loader', () => {
  it('announces loading to screen readers', () => {
    render(<Loader />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('takes a more specific label and extra classes', () => {
    render(<Loader label="Loading projects" className="size-10" />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading projects')
    expect(status.querySelector('svg')).toHaveClass('size-10')
  })
})
