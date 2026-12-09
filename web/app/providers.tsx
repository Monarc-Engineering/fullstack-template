'use client'

import { TRPCProvider } from '@/lib/trpc/client'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { Toaster } from '@/components/ui/sonner'
import { AnalyticsIdentity } from '@/components/common/AnalyticsIdentity'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NuqsAdapter>
      <TRPCProvider>{children}</TRPCProvider>
      <Toaster richColors position="top-right" />
      <AnalyticsIdentity />
    </NuqsAdapter>
  )
}
