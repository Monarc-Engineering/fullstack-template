'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

interface FloatingTextareaProps extends React.ComponentProps<'textarea'> {
  label: string
  /** Classes for the wrapper, e.g. to let the field grow to fill a column. */
  containerClassName?: string
}

/** FloatingInput's multi-line sibling: the label floats onto the border on focus or with text. From Gigz. */
function FloatingTextarea({ label, className, containerClassName, id, ...props }: FloatingTextareaProps) {
  const generatedId = React.useId()
  const resolvedId = id ?? generatedId

  return (
    <div className={cn('relative', containerClassName)}>
      <textarea
        id={resolvedId}
        placeholder=" "
        className={cn(
          'peer w-full rounded-md border border-input bg-background',
          'px-4 pt-2 pb-2.5 text-sm resize-none',
          'outline-none focus:border-primary transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
      <label
        htmlFor={resolvedId}
        className={cn(
          'absolute left-2 top-2 text-sm text-muted-foreground',
          'pointer-events-none px-1 bg-background rounded-xs',
          'transition-all duration-150',
          'peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:text-xs',
          'peer-not-placeholder-shown:top-0 peer-not-placeholder-shown:-translate-y-1/2 peer-not-placeholder-shown:text-xs',
        )}
      >
        {label}
      </label>
    </div>
  )
}

export { FloatingTextarea }
