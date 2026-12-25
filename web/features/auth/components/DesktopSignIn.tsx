'use client'

import { useEffect, useRef, useState } from 'react'
import Loader from '@/components/common/loader'
import { googleSignInUrl } from '@/lib/google-sign-in'

/**
 * The browser's half of the desktop app's Google sign-in: goes straight on to
 * Google with the key the app put in this page's address. GoogleReturn seals
 * the result to it.
 */
export function DesktopSignIn() {
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      const desktopKey = new URLSearchParams(window.location.hash.slice(1)).get('key')
      if (!desktopKey) {
        setError('This page only works when the desktop app opens it. Start signing in from the app.')
        return
      }
      try {
        // Replaces this page, so Back from Google doesn't bounce there again.
        window.location.replace(await googleSignInUrl({ desktopKey }))
      } catch (err) {
        console.error('Desktop sign-in failed', err)
        setError('Google sign-in failed. Start again from the app.')
      }
    })()
  }, [])

  if (error) return <p role="alert" className="text-center text-sm text-muted-foreground">{error}</p>
  return <Loader label="Going to Google" />
}
