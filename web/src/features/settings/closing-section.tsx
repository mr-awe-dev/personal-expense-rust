import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, Download, RotateCcw, Trash2, X } from 'lucide-react'
import {
  close,
  reopen,
  deleteData,
  useList,
  usePreview,
  getListQueryKey,
  getPreviewQueryKey,
  getList2QueryKey,
  getList3QueryKey,
  getSummaryQueryKey,
  getTableQueryKey,
} from '~/api/generated/pet'
import type { ClosingRecord } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { Input } from '~/components/ui/input'
import { DateRangeSheet } from '~/components/date-range-sheet'
import { downloadClosing } from '~/lib/download-closing'
import { formatRupiah, formatShortDate } from '~/lib/format'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { useToast } from '~/components/toast'

const C = STRINGS.settings.closing

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

function useDialogEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

function ConfirmDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  useDialogEscape(onClose)
  return (
    <div className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel-enter w-full max-w-md rounded-t-2xl bg-background p-4 shadow-lg md:rounded-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {description ? (
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'income' | 'expense' | 'net'
}) {
  return (
    <div className="rounded-xl border border-border/60 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          'text-sm font-semibold tabular-nums',
          tone === 'income' && 'text-success',
          tone === 'expense' && 'text-destructive',
          tone === 'net' && 'text-primary',
        )}
      >
        {value}
      </p>
    </div>
  )
}

export default function ClosingSection() {
  const queryClient = useQueryClient()
  const { show } = useToast()

  const [typedFrom, setTypedFrom] = useState('')
  const [typedTo, setTypedTo] = useState('')
  const [rangeOpen, setRangeOpen] = useState(false)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [reopenTarget, setReopenTarget] = useState<ClosingRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ClosingRecord | null>(null)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const params = useMemo(
    () =>
      typedFrom !== '' && typedTo !== '' ? { from: typedFrom, to: typedTo } : undefined,
    [typedFrom, typedTo],
  )

  const previewQuery = usePreview(params, { query: { retry: false } })
  const preview = previewQuery.data

  const listQuery = useList()
  // Array.isArray: data hasil restore cache persist bisa berupa non-array (pernah tercemar
  // HTML) — `?? []` saja tidak cukup karena string punya .length dan .map tidak ada.
  const records = Array.isArray(listQuery.data) ? listQuery.data : []

  const fromInput = typedFrom !== '' ? typedFrom : (preview?.from ?? '')
  const toInput = typedTo !== '' ? typedTo : (preview?.to ?? '')

  const invalidateRelated = () => {
    void queryClient.invalidateQueries({ queryKey: getListQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getPreviewQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList3QueryKey() })
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/today'] })
    void queryClient.invalidateQueries({ queryKey: getSummaryQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getTableQueryKey() })
  }

  const closeMutation = useMutation({
    mutationFn: (range: { from: string; to: string }) =>
      close({ from: range.from, to: range.to }),
    onSuccess: () => {
      show(C.saved, { variant: 'success' })
      invalidateRelated()
      setCloseDialogOpen(false)
    },
    onError: (error) => show(errorText(error) || C.closeFail, { variant: 'error' }),
  })

  const reopenMutation = useMutation({
    mutationFn: (id: string) => reopen(id),
    onSuccess: () => {
      show(C.reopen + ' berhasil.', { variant: 'success' })
      invalidateRelated()
      setReopenTarget(null)
    },
    onError: (error) => show(errorText(error) || C.reopenFail, { variant: 'error' }),
  })

  const deleteDataMutation = useMutation({
    mutationFn: (id: string) => deleteData(id, { confirm: 'HAPUS' }),
    onSuccess: () => {
      show(C.deleteData + ' berhasil.', { variant: 'success' })
      invalidateRelated()
      setDeleteTarget(null)
      setDeleteConfirmText('')
    },
    onError: (error) => show(errorText(error) || C.deleteDataFail, { variant: 'error' }),
  })

  const handleDownload = async (record: ClosingRecord) => {
    try {
      setDownloadingId(record.id as string)
      await downloadClosing(record.id as string, record.fileName as string)
    } catch (error) {
      show(errorText(error) || C.downloadFail, { variant: 'error' })
    } finally {
      setDownloadingId(null)
    }
  }

  const rangeInvalid = params != null && fromInput > toInput
  const previewError =
    previewQuery.isError && !rangeInvalid
      ? errorText(previewQuery.error)
      : rangeInvalid
        ? 'Rentang tanggal tidak valid.'
        : null
  const hasPreviewRange = preview != null && Boolean(preview.from) && Boolean(preview.to)
  const canClose = hasPreviewRange && !rangeInvalid && (preview?.txCount ?? 0) > 0
  const periodLabel =
    hasPreviewRange && !rangeInvalid
      ? `${formatShortDate(preview?.from as string)} s/d ${formatShortDate(preview?.to as string)}`
      : null

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{C.title}</CardTitle>
          <CardDescription>{C.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <button
            type="button"
            data-qa="closing-range-trigger"
            onClick={() => setRangeOpen(true)}
            aria-label={C.pickRange}
            className="flex h-11 w-full min-w-0 items-center gap-2 rounded-full bg-bg-muted px-4 text-sm font-medium text-text-strong transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CalendarDays aria-hidden className="size-4 shrink-0 text-primary-500" />
            <span className="min-w-0 flex-1 truncate text-left tabular-nums">
              {fromInput && toInput
                ? `${formatShortDate(fromInput)} – ${formatShortDate(toInput)}`
                : C.pickRange}
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-text-muted" />
          </button>

          {previewQuery.isPending && !rangeInvalid ? (
            <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
          ) : previewError ? (
            <ErrorState message={previewError} error={previewQuery.error} />
          ) : preview && preview.txCount === 0 ? (
            <EmptyState message={C.noTransactions} />
          ) : preview != null ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                {C.txCount}: <span className="font-medium text-foreground">{preview.txCount}</span>
              </p>
              <div className="grid grid-cols-3 gap-3">
                <Stat label={C.totalIncome} value={formatRupiah(preview.totalIncome ?? 0)} tone="income" />
                <Stat
                  label={C.totalExpense}
                  value={formatRupiah(preview.totalExpense ?? 0)}
                  tone="expense"
                />
                <Stat label={C.totalNet} value={formatRupiah(preview.net ?? 0)} tone="net" />
              </div>
            </div>
          ) : null}

          <Button
            onClick={() => setCloseDialogOpen(true)}
            disabled={!canClose || closeMutation.isPending}
          >
            {closeMutation.isPending ? C.closeSaving : C.closeCta}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{C.historyTitle}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {listQuery.isPending ? (
            <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
          ) : records.length === 0 ? (
            <EmptyState message={C.historyEmpty} />
          ) : (
            records.map((record) => (
              <div
                key={record.id}
                className="flex flex-col gap-2 rounded-xl border border-border/60 p-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="text-sm font-medium">
                    {formatShortDate(record.periodStart as string)} s/d{' '}
                    {formatShortDate(record.periodEnd as string)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {C.closedAtLabel} {formatShortDate(record.closedAt as string)}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {C.txCount} {record.txCount ?? 0} · {C.totalExpense}{' '}
                  {formatRupiah(record.totalExpense ?? 0)} · {C.totalNet}{' '}
                  {formatRupiah(record.net ?? 0)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownload(record)}
                    disabled={downloadingId === record.id}
                  >
                    <Download aria-hidden />
                    {downloadingId === record.id ? C.downloading : C.download}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setReopenTarget(record)}
                    disabled={reopenMutation.isPending}
                  >
                    <RotateCcw aria-hidden />
                    {C.reopen}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      setDeleteConfirmText('')
                      setDeleteTarget(record)
                    }}
                    disabled={deleteDataMutation.isPending}
                  >
                    <Trash2 aria-hidden />
                    {C.deleteData}
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {rangeOpen ? (
        <DateRangeSheet
          from={fromInput}
          to={toInput}
          onClose={() => setRangeOpen(false)}
          onApply={(from, to) => {
            setTypedFrom(from)
            setTypedTo(to)
          }}
        />
      ) : null}

      {closeDialogOpen && preview != null ? (
        <ConfirmDialog
          title={C.closeTitle}
          onClose={() => setCloseDialogOpen(false)}
        >
          <p className="mb-4 text-sm text-muted-foreground">
            {C.closeDescription(periodLabel ?? '', preview.txCount ?? 0)}
          </p>
          <Button
            onClick={() => closeMutation.mutate({ from: fromInput, to: toInput })}
            disabled={closeMutation.isPending}
            className="w-full"
          >
            {closeMutation.isPending ? C.closeSaving : C.closeConfirm}
          </Button>
        </ConfirmDialog>
      ) : null}

      {reopenTarget ? (
        <ConfirmDialog
          title={C.reopenTitle}
          description={STRINGS.settings.closing.reopenDescription}
          onClose={() => setReopenTarget(null)}
        >
          <Button
            onClick={() => reopenMutation.mutate(reopenTarget.id as string)}
            disabled={reopenMutation.isPending}
            className="w-full"
          >
            {reopenMutation.isPending ? C.reopenSaving : C.reopenConfirm}
          </Button>
        </ConfirmDialog>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title={C.deleteDataTitle}
          description={STRINGS.settings.closing.deleteDataDescription}
          onClose={() => setDeleteTarget(null)}
        >
          <Input
            value={deleteConfirmText}
            onChange={(event) => setDeleteConfirmText(event.target.value)}
            placeholder={C.deleteDataLabel}
            aria-label={C.deleteDataLabel}
            className="mb-4"
            autoComplete="off"
          />
          <Button
            variant="destructive"
            onClick={() => deleteDataMutation.mutate(deleteTarget.id as string)}
            disabled={deleteConfirmText !== 'HAPUS' || deleteDataMutation.isPending}
            className="w-full"
          >
            {deleteDataMutation.isPending ? C.deleteDataSaving : C.deleteDataConfirm}
          </Button>
        </ConfirmDialog>
      ) : null}
    </>
  )
}
