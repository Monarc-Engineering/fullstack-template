import 'server-only'

import { backendFetch } from './api'

/** The signed-in user's profile, as the dashboard shows it. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
}

/** GET /api/v1/me returns the verified Firebase claims. */
interface MeResponse {
  data?: { uid: string; email?: string; name?: string }
}

/** Fetches the signed-in user's profile from the Go API (GET /api/v1/me). */
export async function fetchUserProfile(): Promise<UserProfile> {
  const res = await backendFetch('/api/v1/me')
  if (!res.ok) {
    throw new Error(`Failed to fetch user profile: ${res.status} ${res.statusText}`)
  }
  const body = (await res.json()) as MeResponse
  if (!body.data) {
    throw new Error('Backend response missing data envelope')
  }
  const { uid, email = '', name } = body.data
  return { uid, email, displayName: name || email }
}
