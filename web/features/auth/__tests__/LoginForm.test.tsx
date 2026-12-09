import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginForm } from '../components/LoginForm'

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn(),
}))
import { signInWithEmailAndPassword } from 'firebase/auth'

vi.mock('@/lib/firebase', () => ({
  getFirebaseAuth: vi.fn(),
}))

const flow = vi.hoisted(() => ({ completeSignIn: vi.fn(), push: vi.fn(), refresh: vi.fn(), toastError: vi.fn() }))

vi.mock('../complete-sign-in', () => ({ completeSignIn: flow.completeSignIn }))

vi.mock('sonner', () => ({ toast: { error: flow.toastError } }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: flow.push, refresh: flow.refresh }),
}))

describe('LoginForm', () => {
  it('renders email and password fields', () => {
    render(<LoginForm />)
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows validation error for invalid email', async () => {
    render(<LoginForm />)
    const user = userEvent.setup()

    await user.type(screen.getByLabelText(/email/i), 'not-an-email')
    await user.type(screen.getByLabelText(/password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument()
  })

  it('shows validation error for empty password', async () => {
    render(<LoginForm />)
    const user = userEvent.setup()

    await user.type(screen.getByLabelText(/email/i), 'test@example.com')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText(/required/i)).toBeInTheDocument()
  })

  describe('submitting', () => {
    beforeEach(() => vi.clearAllMocks())

    const submit = async () => {
      render(<LoginForm />)
      const user = userEvent.setup()
      await user.type(screen.getByLabelText(/email/i), 'ada@example.com')
      await user.type(screen.getByLabelText(/password/i), 'correct horse')
      await user.click(screen.getByRole('button', { name: /sign in/i }))
    }

    it('starts the server session and goes to the dashboard', async () => {
      const firebaseUser = { uid: 'u1' }
      vi.mocked(signInWithEmailAndPassword).mockResolvedValue({ user: firebaseUser } as never)
      flow.completeSignIn.mockResolvedValue(true)
      await submit()
      await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/dashboard'))
      expect(flow.completeSignIn).toHaveBeenCalledWith(firebaseUser)
    })

    it('stays on the page with an error when the server refuses the session', async () => {
      vi.mocked(signInWithEmailAndPassword).mockResolvedValue({ user: { uid: 'u1' } } as never)
      flow.completeSignIn.mockResolvedValue(false)
      await submit()
      await vi.waitFor(() => expect(flow.toastError).toHaveBeenCalled())
      expect(flow.push).not.toHaveBeenCalled()
    })

    it('says the email or password is wrong when Firebase rejects them', async () => {
      vi.mocked(signInWithEmailAndPassword).mockRejectedValue(new Error('auth/wrong-password'))
      await submit()
      await vi.waitFor(() => expect(flow.toastError).toHaveBeenCalledWith('Invalid email or password'))
      expect(flow.completeSignIn).not.toHaveBeenCalled()
    })
  })

  it('goes back to where the visitor was headed', async () => {
    vi.clearAllMocks()
    flow.completeSignIn.mockResolvedValue(true)
    vi.mocked(signInWithEmailAndPassword).mockResolvedValue({ user: { uid: 'u1' } } as never)
    render(<LoginForm redirectTo="/settings?tab=billing" />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com')
    await user.type(screen.getByLabelText(/password/i), 'correct horse')
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/settings?tab=billing'))
  })
})
