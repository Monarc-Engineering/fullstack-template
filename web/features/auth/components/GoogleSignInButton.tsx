'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { desktopBridge } from '@/lib/desktop'
import { googleSignInUrl } from '@/lib/google-sign-in'
import { createHandoff, type Handoff } from '@/lib/sealed-handoff'
import { useGoogleSession } from '../hooks/useGoogleSession'
import { GoogleIcon } from './GoogleIcon'

export interface GoogleSignInButtonProps {
  /** Where to go once signed in; already checked with safeRedirect. */
  redirectTo?: string
}

/**
 * Signs in with Google in this tab, never a popup: the page goes to Google's
 * account picker, and Google sends it back to /login/google (GoogleReturn),
 * which finishes the sign-in.
 *
 * Google refuses to sign people in inside the desktop app's window, so there
 * the system browser does it (DesktopSignIn) and hands the result back sealed.
 */
export function GoogleSignInButton({ redirectTo = '/dashboard' }: GoogleSignInButtonProps) {
  const startSession = useGoogleSession()
  const [isPending, setIsPending] = useState(false)
  /** The desktop app's sign-in under way in the browser. */
  const handoff = useRef<Handoff | null>(null)
  const [inBrowser, setInBrowser] = useState(false)

  function failed(err: unknown) {
    console.error('Google sign-in failed', err)
    toast.error('Google sign-in failed.', { description: (err as { code?: string }).code ?? 'Please try again.' })
  }

  useEffect(
    () =>
      desktopBridge()?.onSignIn(async (sealed) => {
        if (!handoff.current) return
        setIsPending(true)
        try {
          const accessToken = await handoff.current.open(sealed)
          handoff.current = null
          setInBrowser(false)
          await startSession(accessToken, redirectTo)
        } catch (err) {
          failed(err)
        } finally {
          setIsPending(false)
        }
      }),
    // One subscription for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // Coming back with the Back button can restore the page as it was left, still waiting.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => event.persisted && setIsPending(false)
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  async function handleClick() {
    setIsPending(true)
    try {
      const desktop = desktopBridge()
      if (desktop) {
        handoff.current = await createHandoff()
        await desktop.startSignIn(handoff.current.key)
        setInBrowser(true)
        // Ready to press again, in case they closed the browser.
        setIsPending(false)
      } else {
        window.location.assign(await googleSignInUrl({ callbackUrl: redirectTo }))
      }
    } catch (err) {
      failed(err)
      setIsPending(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={handleClick} disabled={isPending}>
        <GoogleIcon />
        {isPending ? 'Signing in…' : 'Continue with Google'}
      </Button>
      {inBrowser && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Finish signing in in your browser, then come back here.
        </p>
      )}
    </>
  )
}
