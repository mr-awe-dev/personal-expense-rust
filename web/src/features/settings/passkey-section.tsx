import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Plus, Trash2, X } from 'lucide-react'
import { delete3, getList3QueryKey, useList3 } from '~/api/generated/pet'
import type { Passkey } from '~/api/generated/model'
import { ApiError } from '~/api/mutator'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { EmptyState } from '~/components/ui/states'
import { useToast } from '~/components/toast'
import { formatShortDate } from '~/lib/format'
import { STRINGS } from '~/lib/strings'
import { createPasskey, isPasskeyCancelled, isWebAuthnAvailable, passkeyErrorText } from '~/lib/webauthn'

const C = STRINGS.settings.passkey

export default function PasskeySection() {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const supported = isWebAuthnAvailable()
  const listQuery = useList3({ query: { enabled: supported, retry: false } })
  const [adding, setAdding] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Passkey | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => delete3(id),
    onSuccess: async () => {
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: getList3QueryKey() })
      show(C.deleted, { variant: 'success' })
    },
    onError: (error) => show(passkeyErrorText(error), { variant: 'error' }),
  })

  // Tanpa WebAuthn (jsdom/peramban lawas) atau fitur dimatikan server (404): kartu tidak ditampilkan.
  const featureOff = listQuery.error instanceof ApiError && listQuery.error.status === 404
  if (!supported || featureOff) return null

  const records = Array.isArray(listQuery.data) ? listQuery.data : []

  const handleAdd = async () => {
    setAdding(true)
    try {
      await createPasskey()
      await queryClient.invalidateQueries({ queryKey: getList3QueryKey() })
      show(C.added, { variant: 'success' })
    } catch (error) {
      show(passkeyErrorText(error), { variant: isPasskeyCancelled(error) ? 'info' : 'error' })
    } finally {
      setAdding(false)
    }
  }

  return (
    <>
      <Card radius="lg" data-qa="passkey-card">
        <CardHeader>
          <CardTitle>{C.title}</CardTitle>
          <CardDescription>{C.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {records.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {records.map((record) => (
                <PasskeyRow key={record.id} record={record} onDelete={setDeleteTarget} />
              ))}
            </ul>
          ) : listQuery.isError ? (
            <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {passkeyErrorText(listQuery.error)}
            </p>
          ) : (
            <EmptyState message={C.empty} />
          )}
          <Button
            type="button"
            variant="outline"
            data-qa="passkey-add"
            className="w-full"
            disabled={adding}
            onClick={() => void handleAdd()}
          >
            <Plus aria-hidden strokeWidth={1.75} />
            {adding ? C.adding : C.add}
          </Button>
        </CardContent>
      </Card>

      {deleteTarget ? (
        <DeletePasskeyDialog
          pending={deleteMutation.isPending}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id as string)}
        />
      ) : null}
    </>
  )
}

function PasskeyRow({ record, onDelete }: { record: Passkey; onDelete: (record: Passkey) => void }) {
  const label = record.label ?? C.fallbackLabel
  const created = record.createdAt ? `${C.addedAtLabel} ${formatShortDate(record.createdAt)}` : ''
  const used = record.lastUsedAt ? `${C.lastUsedLabel} ${formatShortDate(record.lastUsedAt)}` : C.neverUsed
  const subtitle = [created, used].filter((part) => part.length > 0).join(' · ')

  return (
    <li className="flex items-center gap-3 rounded-[var(--r-md)] bg-bg-muted px-3.5 py-3">
      <KeyRound aria-hidden strokeWidth={1.75} className="size-5 shrink-0 text-primary-500" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-row-title font-medium text-text-strong">{label}</span>
        <span className="block truncate text-caption text-text-muted">{subtitle}</span>
      </span>
      {record.backedUp ? <Badge tone="green">{C.backedUp}</Badge> : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        data-qa="passkey-delete"
        aria-label={`${C.deleteLabel}: ${label}`}
        onClick={() => onDelete(record)}
      >
        <Trash2 aria-hidden strokeWidth={1.75} />
      </Button>
    </li>
  )
}

function DeletePasskeyDialog({
  pending,
  onClose,
  onConfirm,
}: {
  pending: boolean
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
        aria-label={C.deleteTitle}
        className="panel-enter w-full max-w-md rounded-t-2xl bg-background p-4 shadow-lg md:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{C.deleteTitle}</h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">{C.deleteDescription}</p>
        <Button
          className="w-full"
          data-qa="passkey-delete-confirm"
          disabled={pending}
          onClick={onConfirm}
        >
          {C.deleteConfirm}
        </Button>
      </div>
    </div>
  )
}
