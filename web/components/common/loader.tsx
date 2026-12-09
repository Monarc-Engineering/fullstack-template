import { Loader2Icon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LoaderProps {
  /** What is loading, for screen readers. */
  label?: string
  /** Classes for the spinner, e.g. its size. */
  className?: string
}

/** A spinner that announces itself to screen readers (role="status"). */
const Loader = ({ label = 'Loading', className }: LoaderProps) => (
  <div role="status" className="flex items-center justify-center">
    <Loader2Icon aria-hidden="true" className={cn('size-6 animate-spin text-muted-foreground', className)} />
    <span className="sr-only">{label}</span>
  </div>
)

export default Loader
