'use client'

import { createTRPCReact } from '@trpc/react-query'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { httpBatchStreamLink } from '@trpc/client'
import type { AppRouter } from '@/server/routers/_app'
import { getBaseUrl } from './utils'

export const trpc = createTRPCReact<AppRouter>()

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        // Queries made together still go in one request, but each answer
        // streams back as soon as it's ready, so a page doesn't wait for its
        // slowest query (from Gigz). Procedures can't set response headers or
        // cookies once streaming starts — use a Server Action for those.
        httpBatchStreamLink({
          url: `${getBaseUrl()}/api/trpc`,
        }),
      ],
    })
  )

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  )
}
