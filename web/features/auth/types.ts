/** The signed-in user as client UI sees it (features/auth/hooks/useSession). */
export interface AuthUser {
  id?: string | null
  name?: string | null
  email?: string | null
  image?: string | null
}
