'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

// Date-like inputs always show their format (dd/mm/yyyy) and never count as
// placeholder-shown, so their label sits raised from the start.
const ALWAYS_RAISED = new Set(['date', 'time', 'datetime-local', 'month', 'week'])

interface FloatingInputProps extends React.ComponentProps<'input'> {
  label: string
  /** Shown inside the right edge, e.g. a unit or a visibility toggle. */
  suffix?: React.ReactNode
  /** Classes for the wrapper, e.g. to let the field grow in a row. */
  containerClassName?: string
}

/**
 * A text input whose label rests inside it and floats onto the border on
 * focus or once there is a value. The label is a real <label>, so the input
 * is named for screen readers. From Gigz (also in Blaze, news, occurances
 * and ActionChallenge).
 */
function FloatingInput({ label, className, containerClassName, suffix, id, type, ...props }: FloatingInputProps) {
  const generatedId = React.useId()
  const resolvedId = id ?? generatedId
  const raised = type !== undefined && ALWAYS_RAISED.has(type)

  return (
    <div className={cn('relative', containerClassName)}>
      <input
        id={resolvedId}
        type={type}
        placeholder=" "
        className={cn(
          'peer w-full rounded-md border border-input bg-background',
          'px-4 pt-2 pb-2.5 text-sm',
          'outline-none focus:border-primary transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          suffix && 'pr-12',
          className,
        )}
        {...props}
      />
      <label
        htmlFor={resolvedId}
        className={cn(
          'absolute left-2 -translate-y-1/2 text-muted-foreground',
          'pointer-events-none px-1 bg-background rounded-xs',
          'transition-all duration-150',
          raised
            ? 'top-0 text-xs'
            : [
                'top-1/2 text-sm',
                'peer-focus:top-0 peer-focus:text-xs',
                'peer-not-placeholder-shown:top-0 peer-not-placeholder-shown:text-xs',
              ],
        )}
      >
        {label}
      </label>
      {suffix && <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center">{suffix}</div>}
    </div>
  )
}

export { FloatingInput }
