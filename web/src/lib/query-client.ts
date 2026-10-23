import { QueryClient } from '@tanstack/react-query'
import { ApiError, NetworkError } from '~/api/mutator'

export const STALE_TIME_MS = 30_000

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        gcTime: 24 * 60 * 60 * 1000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError) {
            if (error.status >= 400 && error.status < 500) return false
          }
          if (error instanceof NetworkError) return failureCount < 1
          return failureCount < 2
        },
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  })
}