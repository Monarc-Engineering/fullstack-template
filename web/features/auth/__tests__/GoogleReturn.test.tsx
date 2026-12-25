import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { finishGoogleSignIn, takeGoogleSignIn } from '@/lib/google-sign-in'
import { GoogleReturn } from '../components/GoogleReturn'

const startSession = vi.hoisted(() => vi.fn())
vi.mock('../hooks/useGoogleSession', () => ({ useGoogleSession: () => startSession }))
vi.mock('@/lib/google-sign-in', () => ({ finishGoogleSignIn: vi.fn(), takeGoogleSignIn: vi.fn() }))
vi.mock('@/lib/sealed-handoff', () => ({ seal: async (secret: string, key: string) => `${secret}.for.${key}` }))
const router = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const away = { state: 's', verifier: 'v' }

describe('GoogleReturn', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    window.history.replaceState(null, '', '/login/google?state=s&code=c')
    vi.mocked(finishGoogleSignIn).mockResolvedValue('token')
  })

  it('starts the session and goes on to the callbackUrl', async () => {
    vi.mocked(takeGoogleSignIn).mockReturnValue({ ...away, callbackUrl: '/jobs' })
    render(<GoogleReturn />)
    await vi.waitFor(() => expect(startSession).toHaveBeenCalledWith('token', '/jobs'))
  })

  it('hands a desktop sign-in to the app, without signing this browser in', async () => {
    vi.mocked(takeGoogleSignIn).mockReturnValue({ ...away, desktopKey: 'app-key' })
    render(<GoogleReturn />)
    expect(await screen.findByRole('link', { name: /open the app/i })).toHaveAttribute('href', 'company-template://sign-in?sealed=token.for.app-key')
    expect(startSession).not.toHaveBeenCalled()
  })

  it('goes quietly back to sign-in when they cancel, or nothing was under way', async () => {
    window.history.replaceState(null, '', '/login/google?state=s&error=access_denied')
    vi.mocked(takeGoogleSignIn).mockReturnValue({ ...away, callbackUrl: '/jobs' })
    render(<GoogleReturn />)
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?callbackUrl=%2Fjobs'))
    vi.mocked(takeGoogleSignIn).mockReturnValue(null)
    render(<GoogleReturn />)
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'))
  })

  it('names the failure and offers the way back', async () => {
    vi.mocked(takeGoogleSignIn).mockReturnValue(away)
    vi.mocked(finishGoogleSignIn).mockRejectedValue(Object.assign(new Error(), { code: 'invalid_grant' }))
    render(<GoogleReturn />)
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid_grant')
    expect(screen.getByRole('link', { name: /back to sign in/i })).toHaveAttribute('href', '/login')
  })
})
