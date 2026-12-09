import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Inbox, Plus } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from '../EmptyState'

describe('EmptyState', () => {
  it('shows a title and a short description', () => {
    render(<EmptyState icon={Inbox} title="No projects yet" description="Projects you create show up here." />)
    expect(screen.getByText('No projects yet')).toBeInTheDocument()
    expect(screen.getByText('Projects you create show up here.')).toBeInTheDocument()
  })

  it('offers a button action', async () => {
    const onClick = vi.fn()
    render(<EmptyState icon={Inbox} title="No projects yet" action={{ label: 'New project', icon: Plus, onClick }} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'New project' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('offers a link action', () => {
    render(<EmptyState icon={Inbox} title="No projects yet" action={{ label: 'Browse templates', href: '/templates' }} />)
    expect(screen.getByRole('link', { name: 'Browse templates' })).toHaveAttribute('href', '/templates')
  })

  it('renders an action that brings its own button, such as a dialog trigger', () => {
    render(
      <EmptyState icon={Inbox} title="No projects yet">
        <button type="button">Import</button>
      </EmptyState>,
    )
    expect(screen.getByRole('button', { name: 'Import' })).toBeInTheDocument()
  })

  it('keeps its decorative grid and icon out of the accessibility tree', () => {
    const { container } = render(<EmptyState icon={Inbox} title="Empty" />)
    expect(container.querySelector('[data-slot="empty-state-grid"]')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})
