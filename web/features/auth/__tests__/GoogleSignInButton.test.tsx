import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { googleSignInUrl } from '@/lib/google-sign-in'
import { GoogleSignInButton } from '../components/GoogleSignInButton'

const startSession = vi.hoisted(() => vi.fn())
vi.mock('../hooks/useGoogleSession', () => ({ useGoogleSession: () => startSession }))
vi.mock('@/lib/google-sign-in', () => ({ googleSignInUrl: vi.fn() }))
vi.mock('@/lib/sealed-handoff', () => ({
  createHandoff: async () => ({ key: 'app-key', open: async (sealed: string) => `opened ${sealed}` }),
}))
const toastError = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { error: toastError } }))

const button = () => screen.getByRole('button', { name: /continue with google/i })

describe('GoogleSignInButton', () => {
  beforeEach(() => vi.clearAllMocks())

  it('leaves for Google in this tab, remembering where to go after', async () => {
    // A hash address: jsdom can follow it.
    vi.mocked(googleSignInUrl).mockResolvedValue('#google')
    const open = vi.spyOn(window, 'open')
    render(<GoogleSignInButton redirectTo="/jobs" />)
    await userEvent.click(button())
    await vi.waitFor(() => expect(window.location.hash).toBe('#google'))
    expect(googleSignInUrl).toHaveBeenCalledWith({ callbackUrl: '/jobs' })
    expect(open).not.toHaveBeenCalled()
  })

  it('says why when it can’t leave, and can be pressed again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(googleSignInUrl).mockRejectedValue(Object.assign(new Error(), { code: 'not-configured' }))
    render(<GoogleSignInButton redirectTo="/jobs" />)
    await userEvent.click(button())
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith('Google sign-in failed.', { description: 'not-configured' }))
    expect(button()).toBeEnabled()
  })

  describe('in the desktop app', () => {
    let comeBack: (sealed: string) => void
    const startSignIn = vi.fn()

    beforeEach(() => {
      window.desktopApp = {
        startSignIn,
        onSignIn: (callback) => {
          comeBack = callback
          return () => {}
        },
      }
    })
    afterEach(() => {
      delete window.desktopApp
    })

    it('signs in through the system browser with what it hands back', async () => {
      render(<GoogleSignInButton redirectTo="/jobs" />)
      await userEvent.click(button())
      expect(await screen.findByRole('status')).toBeInTheDocument()
      expect(startSignIn).toHaveBeenCalledWith('app-key')
      expect(googleSignInUrl).not.toHaveBeenCalled()

      comeBack('sealed')
      await vi.waitFor(() => expect(startSession).toHaveBeenCalledWith('opened sealed', '/jobs'))
    })

    it('ignores a sign-in it never asked for', async () => {
      render(<GoogleSignInButton redirectTo="/jobs" />)
      comeBack('sealed')
      await Promise.resolve()
      expect(startSession).not.toHaveBeenCalled()
    })
  })
})
