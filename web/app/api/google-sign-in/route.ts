import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { GOOGLE_RETURN_PATH } from '@/lib/google-sign-in'

const bodySchema = z.object({ code: z.string().min(1), verifier: z.string().min(43).max(128) })

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Trades Google's one-time code for an access token, which needs the client secret and so happens here. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  if (!origin || URL.parse(origin)?.host !== req.headers.get('host')) return fail('forbidden', 403)

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return fail('invalid-request', 400)

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) return fail('not-configured', 503)

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code: parsed.data.code,
        code_verifier: parsed.data.verifier,
        redirect_uri: origin + GOOGLE_RETURN_PATH,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    const data = (await res.json()) as { access_token?: string; error?: string }
    if (!res.ok || !data.access_token) {
      console.error('Google refused the sign-in code', res.status, data.error)
      return fail(data.error ?? 'google-error', 502)
    }
    return NextResponse.json({ accessToken: data.access_token }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('Could not reach Google', err)
    return fail('google-unreachable', 502)
  }
}
