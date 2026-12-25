import type { Metadata } from 'next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { GoogleReturn } from '@/features/auth/components/GoogleReturn'

export const metadata: Metadata = {
  title: 'Google sign-in',
  robots: { index: false },
}

/** Google sends people back here; its address is an authorised redirect URI of the OAuth client. */
export default function GoogleReturnPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Google sign-in</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <GoogleReturn />
        </CardContent>
      </Card>
    </div>
  )
}
