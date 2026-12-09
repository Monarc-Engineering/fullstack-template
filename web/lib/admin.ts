import 'server-only'

import { cache } from 'react'
import { backendFetch } from './api'

/**
 * Whether the signed-in user is an admin. Asks the Go API
 * (GET /api/v1/admin/me), which checks ADMIN_EMAILS — the allowlist lives in
 * one place. False when signed out, not listed, unverified, or when the API
 * can't be reached. Memoised per request.
 *
 *   if (!(await isAdmin())) notFound()
 */
export const isAdmin = cache(async (): Promise<boolean> => {
  try {
    return (await backendFetch('/api/v1/admin/me')).ok
  } catch {
    return false
  }
})
