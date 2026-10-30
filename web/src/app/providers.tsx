import { useState, type ReactNode } from 'react'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createCachePersister } from '~/lib/persist'
import { createQueryClient } from '~/lib/query-client'
import { OutboxSyncProvider } from '~/app/outbox-sync-provider'
import { ToastProvider } from '~/components/toast'
import { AuthProvider } from '~/features/auth/auth-provider'

const persister = createCachePersister()

// Identitas STABIL — object inline membuat PersistQueryClientProvider mengulang hydrate
// cache IndexedDB setiap re-render, yang pasca-logout menghidupkan kembali sesi basi
// (login page ter-bounce ke "/" dan aplikasi membeku dalam status "authenticated" hantu).
// buster: paksa buang cache persist lama — jendela deploy 2026-10-30 tanpa Pages Function
// membuat response /api/* berupa HTML (SPA fallback) yang ikut ter-persist sebagai data
// sukses; entry tsb yang bikin `me.map is not a function` di /pengaturan meski API sudah sehat.
const PERSIST_OPTIONS = {
  persister,
  maxAge: 24 * 60 * 60 * 1000,
  buster: 'v2-2026-10-30',
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={PERSIST_OPTIONS}>
      <AuthProvider>
        <ToastProvider>
          <OutboxSyncProvider>{children}</OutboxSyncProvider>
        </ToastProvider>
      </AuthProvider>
    </PersistQueryClientProvider>
  )
}