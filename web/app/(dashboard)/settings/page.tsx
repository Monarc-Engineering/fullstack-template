import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'

export default async function SettingsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage your account settings.</p>
      </div>
      <div className="rounded-lg border p-6">
        <h2 className="text-sm font-medium">Account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.name && <span className="block">{session.name}</span>}
          {session.email}
        </p>
      </div>
    </div>
  )
}
