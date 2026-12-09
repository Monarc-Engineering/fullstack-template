import { createRef } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FloatingInput } from '../floating-input'
import { FloatingSelectTrigger } from '../floating-select-trigger'
import { FloatingTextarea } from '../floating-textarea'
import { Select, SelectValue } from '@/components/ui/select'

describe('FloatingInput', () => {
  it('is named by its label', async () => {
    render(<FloatingInput label="Email" type="email" />)
    const input = screen.getByRole('textbox', { name: 'Email' })
    await userEvent.setup().type(input, 'ada@example.com')
    expect(input).toHaveValue('ada@example.com')
  })

  it("rests a text field's label inside it until there's something typed", () => {
    render(<FloatingInput label="Name" />)
    expect(screen.getByText('Name')).toHaveClass('top-1/2', 'text-sm', 'peer-not-placeholder-shown:top-0')
  })

  it("keeps a date field's label raised, clear of the dd/mm/yyyy the browser shows", () => {
    render(<FloatingInput label="Starts" type="date" />)
    expect(screen.getByText('Starts')).toHaveClass('top-0', 'text-xs')
  })

  it('makes room for a suffix', () => {
    render(<FloatingInput label="Price" suffix={<span>USD</span>} />)
    expect(screen.getByText('USD')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Price' })).toHaveClass('pr-12')
  })

  it('forwards its ref and an explicit id', () => {
    const ref = createRef<HTMLInputElement>()
    render(<FloatingInput label="City" id="city" ref={ref} />)
    expect(ref.current).toBe(screen.getByRole('textbox', { name: 'City' }))
    expect(ref.current).toHaveAttribute('id', 'city')
  })
})

describe('FloatingTextarea', () => {
  it('is a labelled, multi-line text box', async () => {
    render(<FloatingTextarea label="Notes" />)
    const textarea = screen.getByRole('textbox', { name: 'Notes' })
    await userEvent.setup().type(textarea, 'line one{enter}line two')
    expect(textarea).toHaveValue('line one\nline two')
  })
})

describe('FloatingSelectTrigger', () => {
  it('names the select with its raised label', () => {
    render(
      <Select value="todo">
        <FloatingSelectTrigger label="Status">
          <SelectValue />
        </FloatingSelectTrigger>
      </Select>,
    )
    expect(screen.getByLabelText('Status')).toHaveAttribute('role', 'combobox')
  })
})
