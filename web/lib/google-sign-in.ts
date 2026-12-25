import { base64Url } from './sealed-handoff'

/** Where Google sends people back; each origin's must be an authorised redirect URI of the OAuth client. */
export const GOOGLE_RETURN_PATH = '/login/google'

const STORED = 'google-sign-in'

/** What a sign-in is for, kept in this tab while the person is at Google. */
export interface GoogleSignInPurpose {
  /** Where to go once signed in. */
  callbackUrl?: string | null
  /** Set when signing in to the desktop app: the key to seal the result to. */
  desktopKey?: string
}

interface Stored extends GoogleSignInPurpose {
  state: string
  verifier: string
}

export class GoogleSignInError extends Error {
  constructor(readonly code: string) {
    super(`Google sign-in failed: ${code}`)
  }
}

const random = () => base64Url(crypto.getRandomValues(new Uint8Array(32)))

/** Remembers this sign-in and returns the Google page to send the tab to (authorization code flow with PKCE). */
export async function googleSignInUrl(purpose: GoogleSignInPurpose): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  if (!clientId) throw new GoogleSignInError('not-configured')
  const stored: Stored = { ...purpose, state: random(), verifier: random() }
  const challenge = base64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stored.verifier)))
  sessionStorage.setItem(STORED, JSON.stringify(stored))
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId,
    redirect_uri: window.location.origin + GOOGLE_RETURN_PATH,
    response_type: 'code',
    scope: 'openid email profile',
    state: stored.state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    // Without it Google silently reuses the account it remembers.
    prompt: 'select_account',
  })}`
}

/** The sign-in this tab left for Google with, once: a second call finds nothing. */
export function takeGoogleSignIn(): Stored | null {
  const raw = sessionStorage.getItem(STORED)
  sessionStorage.removeItem(STORED)
  return raw ? (JSON.parse(raw) as Stored) : null
}

/** Trades what Google sent back for the person's access token. */
export async function finishGoogleSignIn(stored: Stored, returned: URLSearchParams): Promise<string> {
  // Another state means this tab didn't start the sign-in.
  if (returned.get('state') !== stored.state) throw new GoogleSignInError('state-mismatch')
  const code = returned.get('code')
  if (!code) throw new GoogleSignInError(returned.get('error') ?? 'no-code')
  const res = await fetch('/api/google-sign-in', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier: stored.verifier }),
  })
  const body = (await res.json().catch(() => ({}))) as { accessToken?: string; error?: string }
  if (!body.accessToken) throw new GoogleSignInError(body.error ?? `http-${res.status}`)
  return body.accessToken
}
