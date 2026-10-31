import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { login1 as loginRequest, logout as logoutRequest } from '~/api/generated/pet'
import type { Me } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { getMeQueryKey, useMe } from '~/api/generated/pet'
import { clearPersistedCache } from '~/lib/persist'
import { performPasskeyLogin } from '~/lib/webauthn'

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
  /** Ceromoni WebAuthn sekali-tap — sesi baru dikonfirmasi lewat /me seperti login biasa. */
  loginWithPasskey: () => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const meQuery = useMe({ query: { staleTime: 5 * 60_000, retry: false } })

  const user = meQuery.data
  /** 401 dari refetch adalah sinyal sesi berakhir — data lama sengaja disimpan react-query saat error. */
  const sessionGone = meQuery.error instanceof ApiError && meQuery.error.status === 401
  const status: AuthStatus = meQuery.isPending
    ? 'loading'
    : sessionGone || !meQuery.data
      ? 'anonymous'
      : 'authenticated'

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

  const loginWithPasskey = useCallback(async () => {
    await performPasskeyLogin()
    await queryClient.invalidateQueries({ queryKey: getMeQueryKey() })
  }, [queryClient])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } finally {
      // resetQueries (bukan clear()): clear() menghancurkan query yang sedang di-subscribe observer
      // aktif tanpa notifikasi — observer AuthProvider membeku dengan data basi dan status tetap
      // "authenticated" (bug logout 2026-10-27: LoginPage ter-bounce ke "/" dan UI membeku).
      // reset membuat observer refetch → /me 401 → sessionGone → anonymous, deterministik
      // karena Promise-nya menunggu refetch aktif selesai.
      await queryClient.resetQueries().catch(() => undefined)
      await clearPersistedCache()
    }
  }, [queryClient])

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: getMeQueryKey() })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, login, loginWithPasskey, logout, refresh }),
    [status, user, error, login, loginWithPasskey, logout, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return context
}