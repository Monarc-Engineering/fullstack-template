// Sentry in the edge runtime (any route that opts into `runtime = "edge"`), loaded by
// register() in instrumentation.ts. Options are shared with the other runtimes (lib/sentry.ts).
import * as Sentry from '@sentry/nextjs'
import { baseSentryOptions } from '@/lib/sentry'

Sentry.init(baseSentryOptions())
