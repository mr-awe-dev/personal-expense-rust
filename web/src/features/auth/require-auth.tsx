import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '~/features/auth/auth-provider'
import { FullScreenLoader } from '~/components/ui/loader'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullScreenLoader />
  if (status === 'anonymous') {
    return <Navigate to="/masuk" replace state={{ from: location.pathname }} />
  }
  return children
}