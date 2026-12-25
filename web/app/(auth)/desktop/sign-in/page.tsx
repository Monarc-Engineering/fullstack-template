import type { Metadata } from 'next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DesktopSignIn } from '@/features/auth/components/DesktopSignIn'

export const metadata: Metadata = {
  title: 'Desktop sign-in',
  robots: { index: false },
}

/** Opened in the system browser by the desktop app (desktop/src/main.ts). */
export default function DesktopSignInPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Desktop sign-in</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <DesktopSignIn />
        </CardContent>
      </Card>
    </div>
  )
}
