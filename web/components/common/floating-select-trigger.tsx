'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'
import { SelectTrigger } from '@/components/ui/select'

interface FloatingSelectTriggerProps extends React.ComponentProps<typeof SelectTrigger> {
  label: string
}

/**
 * A Select's trigger dressed like FloatingInput: the same height, border and
 * padding, with its label raised on the border. A select always shows a
 * value, so the label never rests inside it. Use it in place of
 * SelectTrigger inside <Select>. From Gigz.
 */
function FloatingSelectTrigger({ label, id, className, children, ...props }: FloatingSelectTriggerProps) {
  const generatedId = React.useId()
  const resolvedId = id ?? generatedId

  return (
    <div className="relative">
      <SelectTrigger
        id={resolvedId}
        className={cn(
          'w-full rounded-md bg-background pr-3 pl-4 data-[size=default]:h-10 dark:bg-background dark:hover:bg-background',
          'focus-visible:border-primary focus-visible:ring-0',
          className,
        )}
        {...props}
      >
        {children}
      </SelectTrigger>
      <label
        htmlFor={resolvedId}
        className="pointer-events-none absolute top-0 left-2 -translate-y-1/2 rounded-xs bg-background px-1 text-xs text-muted-foreground"
      >
        {label}
      </label>
    </div>
  )
}

export { FloatingSelectTrigger }
