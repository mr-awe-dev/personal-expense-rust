import { useState, type ReactNode } from 'react'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createCachePersister } from '~/lib/persist'
import { createQueryClient } from '~/lib/query-client'
import { OutboxSyncProvider } from '~/app/outbox-sync-provider'
import { ToastProvider } from '~/components/toast'
import { AuthProvider } from '~/features/auth/auth-provider'

const persister = createCachePersister()

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: 24 * 60 * 60 * 1000 }}
    >
      <AuthProvider>
        <ToastProvider>
          <OutboxSyncProvider>{children}</OutboxSyncProvider>
        </ToastProvider>
      </AuthProvider>
    </PersistQueryClientProvider>
  )
}