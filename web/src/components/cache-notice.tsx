import { useSyncExternalStore } from 'react'
import { STRINGS } from '~/lib/strings'

function subscribeOnline(notify: () => void): () => void {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

function onlineSnapshot(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

export function useIsOffline(): boolean {
  return !useSyncExternalStore(subscribeOnline, onlineSnapshot)
}

export function OfflineCacheNotice({ updatedAt }: { updatedAt?: number }) {
  const offline = useIsOffline()
  if (!offline) return null
  const time =
    updatedAt && updatedAt > 0
      ? new Date(updatedAt).toLocaleString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: 'short',
        })
      : null
  return (
    <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">
      {time ? STRINGS.errors.cachedAt(time) : STRINGS.outbox.statusOffline}
    </p>
  )
}

export function OfflineBadge({ label }: { label: string }) {
  return (
    <span className="ml-1.5 shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
      {label}
    </span>
  )
}
