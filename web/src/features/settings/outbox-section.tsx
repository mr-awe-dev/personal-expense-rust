import { useEffect, useState } from 'react'
import { RefreshCw, Trash2, X } from 'lucide-react'
import { useOutboxSync } from '~/app/outbox-sync-provider'
import { useIsOffline } from '~/components/cache-notice'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { saveOutboxEntries, getOutboxEntries } from '~/lib/outbox'
import { STRINGS } from '~/lib/strings'
import { useToast } from '~/components/toast'
import { cn } from '~/lib/cn'

const C = STRINGS.outbox

export default function OutboxSection() {
  const { flush, status } = useOutboxSync()
  const offline = useIsOffline()
  const { show } = useToast()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const lastSync =
    status.lastSyncedAt == null
      ? C.lastSyncNever
      : new Date(status.lastSyncedAt).toLocaleString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: 'short',
        })

  const handleClear = async () => {
    const entries = await getOutboxEntries()
    if (entries.length === 0) {
      setConfirmOpen(false)
      return
    }
    await saveOutboxEntries([])
    show(C.cleared, { variant: 'success' })
    setConfirmOpen(false)
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span>{C.title}</span>
            <span
              className={cn(
                'flex items-center gap-1 text-xs font-medium',
                offline ? 'text-orange-500' : 'text-mint-500',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-full',
                  offline ? 'bg-orange-500' : 'bg-mint-500',
                )}
              />
              {offline ? C.statusOffline : C.statusOnline}
            </span>
          </CardTitle>
          <CardDescription>{C.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="text-sm text-muted-foreground">
              {status.count > 0 ? C.pending(status.count) : C.pendingEmpty}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {C.lastSyncLabel}: {lastSync}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              data-qa="outbox-sync"
              className="h-auto min-h-9 flex-1 py-2 leading-tight"
              disabled={status.syncing || (!offline && status.count === 0)}
              onClick={flush}
            >
              <RefreshCw aria-hidden className={status.syncing ? 'animate-spin' : undefined} />
              {status.syncing ? C.syncing : C.syncNow}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-qa="outbox-clear"
              className="h-auto min-h-9 flex-1 py-2 leading-tight"
              disabled={status.count === 0}
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2 aria-hidden />
              {C.clear}
            </Button>
          </div>
        </CardContent>
      </Card>

      {confirmOpen ? <ClearOutboxDialog onClose={() => setConfirmOpen(false)} onConfirm={() => void handleClear()} /> : null}
    </>
  )
}

function ClearOutboxDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void
  onConfirm: () => void
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={C.clearTitle}
        className="panel-enter w-full max-w-md rounded-t-2xl bg-background p-4 shadow-lg md:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{C.clearTitle}</h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">{C.clearDescription}</p>
        <Button className="w-full" onClick={onConfirm}>
          {C.clearConfirm}
        </Button>
      </div>
    </div>
  )
}
