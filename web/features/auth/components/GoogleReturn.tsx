'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Loader from '@/components/common/loader'
import { Button } from '@/components/ui/button'
import { desktopSignInLink } from '@/lib/desktop'
import { finishGoogleSignIn, takeGoogleSignIn } from '@/lib/google-sign-in'
import { seal } from '@/lib/sealed-handoff'
import { useGoogleSession } from '../hooks/useGoogleSession'

type View = { is: 'working' } | { is: 'desktop'; link: string } | { is: 'failed'; message: string; loginHref?: string }

/** Where Google sends people back (/login/google): finishes the sign-in here, or hands it to the desktop app. */
export function GoogleReturn() {
  const router = useRouter()
  const startSession = useGoogleSession()
  const [view, setView] = useState<View>({ is: 'working' })
  const finishing = useRef(false)

  useEffect(() => {
    if (finishing.current) return
    finishing.current = true
    void (async () => {
      const returned = new URLSearchParams(window.location.search)
      const stored = takeGoogleSignIn()
      if (!stored) return router.replace('/login')
      const loginHref = stored.callbackUrl ? `/login?callbackUrl=${encodeURIComponent(stored.callbackUrl)}` : '/login'
      try {
        if (returned.get('error') === 'access_denied') {
          // They changed their mind at Google.
          if (stored.desktopKey) setView({ is: 'failed', message: 'Sign-in cancelled. Start again from the app.' })
          else router.replace(loginHref)
          return
        }
        const accessToken = await finishGoogleSignIn(stored, returned)
        if (stored.desktopKey) {
          const link = desktopSignInLink(await seal(accessToken, stored.desktopKey))
          setView({ is: 'desktop', link })
          window.location.assign(link)
        } else {
          await startSession(accessToken, stored.callbackUrl)
        }
      } catch (err) {
        console.error('Google sign-in failed', err)
        const code = (err as { code?: string }).code
        const reason = `Google sign-in failed${code ? ` (${code})` : ''}.`
        setView(
          stored.desktopKey
            ? { is: 'failed', message: `${reason} Start again from the app.` }
            : { is: 'failed', message: reason, loginHref },
        )
      }
    })()
    // Once, on the return from Google.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (view.is === 'desktop') {
    return (
      <>
        <p role="status" className="text-center text-sm text-muted-foreground">
          You’re signed in. If the app didn’t open, use the button below.
        </p>
        <Button asChild className="w-full">
          <a href={view.link}>Open the app</a>
        </Button>
      </>
    )
  }
  if (view.is === 'failed') {
    return (
      <>
        <p role="alert" className="text-center text-sm text-muted-foreground">{view.message}</p>
        {view.loginHref && (
          <Button asChild className="w-full">
            <Link href={view.loginHref}>Back to sign in</Link>
          </Button>
        )}
      </>
    )
  }
  return <Loader label="Signing you in" />
}
