'use client'

import { useEffect } from 'react'
import { useSession } from '@/features/auth/hooks/useSession'
import { syncIdentity } from '@/lib/analytics'

/**
 * Tells PostHog who is signed in (lib/analytics.ts). Renders nothing; mounted
 * once in app/providers.tsx. Waits while Firebase restores a saved sign-in, so
 * a returning user isn't briefly treated as signed out.
 */
export function AnalyticsIdentity() {
  const { user, isLoading } = useSession()
  const uid = user?.id ?? null

  useEffect(() => {
    if (isLoading) return
    syncIdentity(uid)
  }, [uid, isLoading])

  return null
}
