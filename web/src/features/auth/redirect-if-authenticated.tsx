import { Outlet } from 'react-router'
import { useAuth } from '~/features/auth/auth-provider'
import { FullScreenLoader } from '~/components/ui/loader'

export function RedirectIfAuthenticated() {
  const { status } = useAuth()
  if (status === 'loading') return <FullScreenLoader />
  return <Outlet />
}