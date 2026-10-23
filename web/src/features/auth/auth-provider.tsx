import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { login as loginRequest, logout as logoutRequest } from '~/api/generated/pet'
import type { Me } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { getMeQueryKey, useMe } from '~/api/generated/pet'
import { clearPersistedCache } from '~/lib/persist'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface LoginCredentials {
  email: string
  password: string
}

export interface AuthContextValue {
  status: AuthStatus
  user: Me | undefined
  error: string | null
  login: (credentials: LoginCredentials) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const meQuery = useMe({ query: { staleTime: 5 * 60_000, retry: false } })

  const user = meQuery.data
  const status: AuthStatus = meQuery.isPending
    ? 'loading'
    : meQuery.data
      ? 'authenticated'
      : 'anonymous'

  const error = useMemo(() => {
    if (!meQuery.error) return null
    if (meQuery.error instanceof ApiError) {
      if (meQuery.error.status === 401) return null
      return meQuery.error.message
    }
    if (meQuery.error instanceof NetworkError) return meQuery.error.message
    return 'Terjadi kesalahan saat memuat sesi.'
  }, [meQuery.error])

  const login = useCallback(
    async ({ email, password }: LoginCredentials) => {
      await loginRequest({ email: email.trim(), password })
      await queryClient.invalidateQueries({ queryKey: getMeQueryKey() })
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } finally {
      queryClient.clear()
      await clearPersistedCache()
    }
  }, [queryClient])

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: getMeQueryKey() })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, login, logout, refresh }),
    [status, user, error, login, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return context
}