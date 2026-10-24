import { useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { createContext, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  flushOutbox,
  getOutboxStatusSnapshot,
  subscribeOutbox,
  type OutboxStatus,
} from '~/lib/outbox'
import { useToast } from '~/components/toast'
import { STRINGS } from '~/lib/strings'

type OutboxSyncValue = { flush: () => void; status: OutboxStatus }

const OutboxSyncContext = createContext<OutboxSyncValue | null>(null)

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

export function OutboxSyncProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const status = useSyncExternalStore(subscribeOutbox, getOutboxStatusSnapshot)

  const flush = useCallback(() => {
    if (!isBrowserOnline()) {
      return
    }
    void flushOutbox(queryClient).then((outcome) => {
      if (!outcome.paused && (outcome.sent > 0 || outcome.failed === 0) && outcome.queued > 0) {
        show(STRINGS.outbox.synced, { variant: 'success' })
      } else if (outcome.failed > 0) {
        show(STRINGS.outbox.syncFail, { variant: 'error' })
      }
    })
  }, [queryClient, show])

  useEffect(() => {
    const tryFlush = () => {
      if (isBrowserOnline()) {
        flush()
      }
    }
    const intervalId = window.setInterval(tryFlush, 60_000)
    window.addEventListener('online', tryFlush)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        tryFlush()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('online', tryFlush)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [flush])

  const value = useMemo(() => ({ flush, status }), [flush, status])
  return <OutboxSyncContext.Provider value={value}>{children}</OutboxSyncContext.Provider>
}

export function useOutboxSync(): OutboxSyncValue {
  const context = useContext(OutboxSyncContext)
  if (!context) {
    throw new Error('useOutboxSync harus dipakai di dalam OutboxSyncProvider')
  }
  return context
}
