import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RegisterForm } from '../components/RegisterForm'

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
}))
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth'

vi.mock('@/lib/firebase', () => ({
  getFirebaseAuth: vi.fn(),
}))

const flow = vi.hoisted(() => ({ completeSignIn: vi.fn(), push: vi.fn(), refresh: vi.fn(), toastError: vi.fn() }))

vi.mock('../complete-sign-in', () => ({ completeSignIn: flow.completeSignIn }))

vi.mock('sonner', () => ({ toast: { error: flow.toastError } }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: flow.push, refresh: flow.refresh }),
}))

describe('RegisterForm', () => {
  it('renders all registration fields', () => {
    render(<RegisterForm />)
    expect(screen.getByLabelText(/^name$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument()
  })

  it('shows validation error when passwords do not match', async () => {
    render(<RegisterForm />)
    const user = userEvent.setup()

    await user.type(screen.getByLabelText(/^name$/i), 'Grace Noble')
    await user.type(screen.getByLabelText(/^email$/i), 'grace@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/confirm password/i), 'differentpassword')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/passwords don't match/i)).toBeInTheDocument()
  })

  it('shows validation error for short password', async () => {
    render(<RegisterForm />)
    const user = userEvent.setup()

    await user.type(screen.getByLabelText(/^name$/i), 'Grace Noble')
    await user.type(screen.getByLabelText(/^email$/i), 'grace@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'short')
    await user.type(screen.getByLabelText(/confirm password/i), 'short')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument()
  })

  describe('submitting', () => {
    beforeEach(() => vi.clearAllMocks())

    const submit = async () => {
      render(<RegisterForm />)
      const user = userEvent.setup()
      await user.type(screen.getByLabelText(/^name$/i), 'Ada Lovelace')
      await user.type(screen.getByLabelText(/^email$/i), 'ada@example.com')
      await user.type(screen.getByLabelText(/^password$/i), 'password123')
      await user.type(screen.getByLabelText(/confirm password/i), 'password123')
      await user.click(screen.getByRole('button', { name: /create account|sign up|register/i }))
    }

    it('sets the name, then starts the session with a refreshed token that carries it', async () => {
      const firebaseUser = { uid: 'n1' }
      vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: firebaseUser } as never)
      flow.completeSignIn.mockResolvedValue(true)
      await submit()
      await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/dashboard'))
      expect(updateProfile).toHaveBeenCalledWith(firebaseUser, { displayName: 'Ada Lovelace' })
      expect(flow.completeSignIn).toHaveBeenCalledWith(firebaseUser, { refreshToken: true })
    })

    it('sends the new account to sign in when the session cannot start', async () => {
      vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: { uid: 'n1' } } as never)
      flow.completeSignIn.mockResolvedValue(false)
      await submit()
      await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/login'))
      expect(flow.toastError).toHaveBeenCalled()
    })
  })

  it('goes back to where the visitor was headed', async () => {
    vi.clearAllMocks()
    flow.completeSignIn.mockResolvedValue(true)
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: { uid: 'n1' } } as never)
    render(<RegisterForm redirectTo="/settings?tab=billing" />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/^name$/i), 'Ada Lovelace')
    await user.type(screen.getByLabelText(/^email$/i), 'ada@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'password123')
    await user.type(screen.getByLabelText(/confirm password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    await vi.waitFor(() => expect(flow.push).toHaveBeenCalledWith('/settings?tab=billing'))
  })
})
