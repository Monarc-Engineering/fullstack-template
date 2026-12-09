import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { RegisterForm } from '@/features/auth/components/RegisterForm'
import { GoogleSignInButton } from '@/features/auth/components/GoogleSignInButton'
import { Separator } from '@/components/ui/separator'
import Link from 'next/link'
import { safeRedirect } from '@/lib/safe-redirect'

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  // proxy.ts sends signed-out visitors here with ?callbackUrl=<where they were headed>.
  const { callbackUrl } = await searchParams
  const requested = typeof callbackUrl === 'string' ? callbackUrl : undefined
  const redirectTo = safeRedirect(requested, '/dashboard')
  const loginHref = requested ? `/login?callbackUrl=${encodeURIComponent(redirectTo)}` : '/login'

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Create account</CardTitle>
          <CardDescription>Sign up to get started</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <GoogleSignInButton redirectTo={redirectTo} />
          <div className="flex items-center gap-4">
            <Separator className="flex-1" />
            <span className="text-muted-foreground text-xs">or</span>
            <Separator className="flex-1" />
          </div>
          <RegisterForm redirectTo={redirectTo} />
          <p className="text-muted-foreground text-center text-sm">
            Already have an account?{' '}
            <Link
              href={loginHref}
              className="text-primary underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
