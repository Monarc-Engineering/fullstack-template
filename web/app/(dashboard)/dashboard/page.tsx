import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { fetchUserProfile } from '@/lib/user-profile'
import type { UserProfile } from '@/lib/user-profile'
import { ProfileCard } from './ProfileCard'

export default async function DashboardPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  // Build a fallback profile from session data in case the backend fetch fails.
  const fallbackProfile: UserProfile = {
    uid: session.uid,
    email: session.email ?? '',
    displayName: session.name ?? session.email ?? 'User',
  }

  // The API is called as the signed-in user (lib/api.ts forwards the session cookie).
  let profile: UserProfile = fallbackProfile
  try {
    profile = await fetchUserProfile()
  } catch {
    // Backend unreachable or returned a non-2xx status — show session data instead.
    profile = fallbackProfile
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">Welcome back</h1>
        <p className="mt-1 text-muted-foreground">Here is your profile information.</p>
      </div>
      <ProfileCard profile={profile} />
    </div>
  )
}
