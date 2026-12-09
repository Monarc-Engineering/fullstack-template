import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

type EmptyStateAction = { label: string; icon?: LucideIcon } & ({ onClick: () => void } | { href: string })

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  /** One short line on what will show up here, or how to start. */
  description?: string
  action?: EmptyStateAction
  /** An action that brings its own button, such as a dialog's trigger. */
  children?: React.ReactNode
  className?: string
}

/**
 * What a list shows before it has anything in it: a centred icon, a short
 * title and line, and optionally the action that fills it. It fills the space
 * its parent gives it (flex-1, so the parent should be a flex column that
 * grows), never shorter than min-h-72, over a faint grid that fades out from
 * the middle. From Gigz (Blaze has the same).
 */
export function EmptyState({ icon: Icon, title, description, action, children, className }: EmptyStateProps) {
  const ActionIcon = action?.icon
  return (
    <div
      className={cn(
        'relative isolate flex min-h-72 flex-1 flex-col items-center justify-center overflow-hidden px-4 py-16 text-center',
        className,
      )}
    >
      <div
        aria-hidden="true"
        data-slot="empty-state-grid"
        className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[48px_48px] bg-center mask-circle mask-radial-closest-side mask-radial-from-0% mask-radial-to-45%"
      />
      <div className="flex max-w-sm flex-col items-center gap-4">
        <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-6" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-foreground">{title}</p>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action &&
          ('href' in action ? (
            <Button asChild>
              <Link href={action.href}>
                {ActionIcon && <ActionIcon data-icon="inline-start" aria-hidden="true" />}
                {action.label}
              </Link>
            </Button>
          ) : (
            <Button type="button" onClick={action.onClick}>
              {ActionIcon && <ActionIcon data-icon="inline-start" aria-hidden="true" />}
              {action.label}
            </Button>
          ))}
        {children}
      </div>
    </div>
  )
}
