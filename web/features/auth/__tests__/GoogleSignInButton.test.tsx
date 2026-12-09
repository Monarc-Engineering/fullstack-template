import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signInWithPopup } from 'firebase/auth'
import { GoogleSignInButton } from '../components/GoogleSignInButton'

vi.mock('firebase/auth', () => ({
  signInWithPopup: vi.fn(),
  GoogleAuthProvider: class {
    constructor() {}
  },
}))

vi.mock('@/lib/firebase', () => ({
  getFirebaseAuth: vi.fn(),
}))

const flow = vi.hoisted(() => ({ completeSignIn: vi.fn(), push: vi.fn(), refresh: vi.fn(), toastError: vi.fn() }))

vi.mock('../complete-sign-in', () => ({ completeSignIn: flow.completeSignIn }))

vi.mock('sonner', () => ({ toast: { error: flow.toastError } }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: flow.push, refresh: flow.refresh }),
}))

describe('GoogleSignInButton', () => {
  it('renders the Google sign-in button', () => {
    render(<GoogleSignInButton />)
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument()
  })

  describe('clicking', () => {
    beforeEach(() => vi.clearAllMocks())

    it('starts the server session and goes to the dashboard', async () => {
      const firebaseUser = { uid: 'g1' }
      vi.mocked(signInWithPopup).mockResolvedValue({ user: firebaseUser } as never)
      flow.completeSignIn.mockResolvedValue(true)
      render(<GoogleSignInButton />)
      await userEvent.setup().click(screen.getByRole('button', { name: /continue with google/i }))
      await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/dashboard'))
      expect(flow.completeSignIn).toHaveBeenCalledWith(firebaseUser)
    })

    it('shows an error when the server refuses the session', async () => {
      vi.mocked(signInWithPopup).mockResolvedValue({ user: { uid: 'g1' } } as never)
      flow.completeSignIn.mockResolvedValue(false)
      render(<GoogleSignInButton />)
      await userEvent.setup().click(screen.getByRole('button', { name: /continue with google/i }))
      await vi.waitFor(() => expect(flow.toastError).toHaveBeenCalled())
      expect(flow.push).not.toHaveBeenCalled()
    })

    it('says nothing when the user closes the popup', async () => {
      vi.mocked(signInWithPopup).mockRejectedValue({ code: 'auth/popup-closed-by-user' })
      render(<GoogleSignInButton />)
      await userEvent.setup().click(screen.getByRole('button', { name: /continue with google/i }))
      await vi.waitFor(() => expect(signInWithPopup).toHaveBeenCalled())
      expect(flow.toastError).not.toHaveBeenCalled()
    })
  })

  it('goes back to where the visitor was headed', async () => {
    vi.clearAllMocks()
    flow.completeSignIn.mockResolvedValue(true)
    vi.mocked(signInWithPopup).mockResolvedValue({ user: { uid: 'g1' } } as never)
    render(<GoogleSignInButton redirectTo="/settings?tab=billing" />)
    await userEvent.setup().click(screen.getByRole('button', { name: /continue with google/i }))
    await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/settings?tab=billing'))
  })
})
