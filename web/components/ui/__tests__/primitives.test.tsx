import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Popover, PopoverContent, PopoverTrigger } from '../popover'
import { ScrollArea } from '../scroll-area'
import { Select, SelectTrigger, SelectValue } from '../select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs'
import { Textarea } from '../textarea'

// Smoke tests for the shadcn primitives added from the projects: they render,
// stay accessible, and keep the project's cn() class merging.
describe('shadcn primitives', () => {
  it('Tabs switches panels', async () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">First</TabsTrigger>
          <TabsTrigger value="b">Second</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Panel A</TabsContent>
        <TabsContent value="b">Panel B</TabsContent>
      </Tabs>,
    )
    expect(screen.getByText('Panel A')).toBeVisible()
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Second' }))
    expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Panel B')).toBeVisible()
  })

  it('Popover opens from its trigger', async () => {
    render(
      <Popover>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>Popover body</PopoverContent>
      </Popover>,
    )
    expect(screen.queryByText('Popover body')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByText('Popover body')).toBeInTheDocument()
  })

  it('Textarea is a labelled text box that merges classes', () => {
    render(
      <label>
        Notes
        <Textarea className="custom-class" />
      </label>,
    )
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveClass('custom-class')
  })

  it('Select shows its placeholder on a combobox trigger', () => {
    render(
      <Select>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick a fruit" />
        </SelectTrigger>
      </Select>,
    )
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveTextContent('Pick a fruit')
  })

  it('ScrollArea renders its children', () => {
    render(<ScrollArea className="h-20">Long content</ScrollArea>)
    expect(screen.getByText('Long content')).toBeInTheDocument()
  })
})
