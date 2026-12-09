import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { GoogleSignInButton } from '@/features/auth/components/GoogleSignInButton'
import { Separator } from '@/components/ui/separator'
import Link from 'next/link'
import { safeRedirect } from '@/lib/safe-redirect'

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  // proxy.ts sends signed-out visitors here with ?callbackUrl=<where they were headed>.
  const { callbackUrl } = await searchParams
  const requested = typeof callbackUrl === 'string' ? callbackUrl : undefined
  const redirectTo = safeRedirect(requested, '/dashboard')
  const registerHref = requested ? `/register?callbackUrl=${encodeURIComponent(redirectTo)}` : '/register'

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-2xl">Sign in</CardTitle>
          <CardDescription>
            Enter your credentials to access your account
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <GoogleSignInButton redirectTo={redirectTo} />
          <div className="flex items-center gap-4">
            <Separator className="flex-1" />
            <span className="text-muted-foreground text-xs">or</span>
            <Separator className="flex-1" />
          </div>
          <LoginForm redirectTo={redirectTo} />
          <p className="text-muted-foreground text-center text-sm">
            Don&apos;t have an account?{' '}
            <Link
              href={registerHref}
              className="text-primary underline-offset-4 hover:underline"
            >
              Sign up
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
