import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { CircleCheck, CircleX, Pencil, Plus, TimerReset, Trash2, TriangleAlert, X } from 'lucide-react'
import {
  upsert as upsertTransaction,
  _delete as deleteTransactionRequest,
  useToday,
  useList2,
  useMe,
  getTodayQueryKey,
  getList2QueryKey,
  getMeQueryKey,
  updateMe,
} from '~/api/generated/pet'
import type {
  Today,
  TodayCategory,
  TodayStatus,
  Transaction,
  UpsertTransactionRequest,
} from '~/api/generated/model'
import { List2Sort } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { PageShell } from '~/components/layout/page'
import {
  addOutboxEntry,
  discardOutboxEntry,
  optimisticInsert,
  optimisticRemove,
  type OutboxEntry,
} from '~/lib/outbox'
import { uuidV7 } from '~/lib/uuid-v7'
import { OfflineBadge, OfflineCacheNotice } from '~/components/cache-notice'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import TransactionForm from '~/features/transactions/transaction-form'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRupiah } from '~/lib/format'
import { greetingPart } from '~/lib/dates'
import { parseAmount } from '~/lib/parse-amount'
import { TickProgress } from '~/components/ui/tick-progress'
import { useToast } from '~/components/toast'

type TodayData = Today | undefined

const STATUS_TEXT: Record<TodayStatus, string> = {
  AMAN: 'text-success',
  WASPADA: 'text-warning',
  MELEBIHI: 'text-destructive',
}

const STATUS_COLOR: Record<TodayStatus, string> = {
  AMAN: 'var(--success)',
  WASPADA: 'var(--warning)',
  MELEBIHI: 'var(--destructive)',
}

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function TodayPage() {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const meQuery = useMe()
  const todayQuery = useToday()
  const today = todayQuery.data

  const date = today?.date
  const transactionQuery = useList2(
    { from: date, to: date, sort: List2Sort.DATE_DESC, limit: 50 },
    { query: { enabled: date != null } },
  )
  const transactions = useMemo(() => transactionQuery.data?.items ?? [], [transactionQuery.data])

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [limitOpen, setLimitOpen] = useState(false)

  const invalidateRelated = () => {
    void queryClient.invalidateQueries({ queryKey: getTodayQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
  }

  const restoreMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpsertTransactionRequest }) =>
      upsertTransaction(id, data),
    onSuccess: invalidateRelated,
    onError: (error) => show(errorText(error) || STRINGS.transactions.failRestore, { variant: 'error' }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTransactionRequest(id),
    onSuccess: (_result, id) => {
      const removed = transactions.find((transaction) => transaction.id === id)
      show(STRINGS.transactions.deleted, {
        variant: 'success',
        action:
          removed && removed.id
            ? {
                label: STRINGS.quickAdd.undo,
                onClick: () => {
                  const body: UpsertTransactionRequest = {
                    date: removed.date ?? '',
                    type: removed.type ?? 'EXPENSE',
                    categoryId: removed.categoryId,
                    description: removed.description ?? '',
                    amount: removed.amount ?? 0,
                  }
                  restoreMutation.mutate({ id: removed.id as string, data: body })
                },
              }
            : undefined,
      })
      invalidateRelated()
    },
    onError: (error) => {
      if (!(error instanceof NetworkError)) {
        show(errorText(error) || STRINGS.transactions.failDelete, { variant: 'error' })
        return
      }
      const removed = transactions.find(
        (transaction) => transaction.id === deleteMutation.variables,
      )
      if (!removed || !removed.id) {
        return
      }
      const offlineId = removed.id
      const isPendingRow = (removed as unknown as { pendingSync?: boolean }).pendingSync === true
      const entry: OutboxEntry = {
        id: uuidV7(),
        createdAt: new Date().toISOString(),
        kind: 'tx-delete',
        transactionId: offlineId,
      }
      void addOutboxEntry(entry).then(() => {
        optimisticRemove(queryClient, offlineId)
        show(STRINGS.transactions.deletedOffline, {
          variant: 'success',
          action: {
            label: STRINGS.quickAdd.undo,
            onClick: () => {
              void discardOutboxEntry((candidate) => candidate.id === entry.id).then(
                (discarded) => {
                  if (discarded) {
                    optimisticInsert(
                      queryClient,
                      isPendingRow
                        ? (removed as unknown as Parameters<typeof optimisticInsert>[1])
                        : { ...removed, pendingSync: undefined },
                    )
                  }
                },
              )
            },
          },
        })
      })
    },
  })

  const dayCategories = today?.categories ?? []

  return (
    <PageShell
      tone="hero"
      title={`${STRINGS.greeting[greetingPart()]}, ${
        meQuery.data?.displayName ?? STRINGS.today.title
      }`}
      description={STRINGS.today.heroSubtitle}
    >
      {todayQuery.isPending ? (
        <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
      ) : todayQuery.isError ? (
        <ErrorState
          message={errorText(todayQuery.error)}
          onRetry={() => void todayQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <DailyLimitCard today={today} onChangeLimit={() => setLimitOpen(true)} />

          <OfflineCacheNotice updatedAt={todayQuery.dataUpdatedAt} />

          <Card>
            <CardHeader>
              <CardTitle>{STRINGS.today.budgetsTitle}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
              {dayCategories.length === 0 ? (
                <>
                  <EmptyState message={STRINGS.today.budgetsEmpty} />
                  <Button asChild variant="link" size="sm" className="self-start">
                    <Link to="/kategori">{STRINGS.today.budgetsCta}</Link>
                  </Button>
                </>
              ) : (
                dayCategories.map((row) => (
                  <BudgetRow
                    key={row.categoryId ?? row.categoryName ?? 'unknown'}
                    row={row}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>{STRINGS.today.transactionsTitle}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={STRINGS.today.addTransaction}
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  <Plus aria-hidden />
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1">
              {transactionQuery.isPending ? (
                <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
              ) : transactionQuery.isError ? (
                <ErrorState
                  message={errorText(transactionQuery.error)}
                  onRetry={() => void transactionQuery.refetch()}
                />
              ) : transactions.length === 0 ? (
                <EmptyState message={STRINGS.today.transactionsEmpty} />
              ) : (
                transactions.map((transaction) => (
                  <div
                    key={transaction.id}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2"
                  >
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {transaction.description || transaction.categoryName || '—'}
                      {(transaction as unknown as { pendingSync?: boolean }).pendingSync ===
                      true ? (
                        <OfflineBadge label={STRINGS.outbox.pendingBadge} />
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span
                        className={cn(
                          'tabular-nums',
                          transaction.type === 'INCOME' ? 'text-success' : null,
                        )}
                      >
                        {formatRupiah(transaction.amount ?? 0)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.quickAdd.editTitle}
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          setEditing(transaction)
                          setFormOpen(true)
                        }}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.categories.delete}
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          if (transaction.id) deleteMutation.mutate(transaction.id)
                        }}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </span>
                  </div>
                ))
              )}
              <Button asChild variant="link" size="sm" className="self-start">
                <Link to="/transaksi">{STRINGS.today.viewAll}</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {formOpen ? (
        <TransactionForm
          key={editing?.id ?? 'add'}
          editing={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => invalidateRelated()}
        />
      ) : null}
      {limitOpen ? <DailyLimitDialog today={today} onClose={() => setLimitOpen(false)} /> : null}
    </PageShell>
  )
}

function DailyLimitCard({
  today,
  onChangeLimit,
}: {
  today: TodayData
  onChangeLimit: () => void
}) {
  if (today?.dailyLimit == null) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TimerReset aria-hidden className="size-5" />
            {STRINGS.today.noLimitTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {STRINGS.today.noLimitSpent} {formatRupiah(today?.spentToday ?? 0)}
          </p>
          <Button onClick={onChangeLimit} className="self-start">
            <Plus aria-hidden />
            {STRINGS.today.setLimit}
          </Button>
        </CardContent>
      </Card>
    )
  }

  const limit = today.dailyLimit
  const spent = today.spentToday ?? 0
  const remaining = today.remaining ?? limit - spent
  const usage = limit > 0 ? spent / limit : 1
  const status = today.status ?? null
  const statusLabel =
    status != null ? STRINGS.today.statusLabels[status] : null
  const statusTextClass =
    status != null ? STATUS_TEXT[status] : usage >= 1 ? STATUS_TEXT.MELEBIHI : STATUS_TEXT.AMAN
  const tickColor =
    status != null
      ? STATUS_COLOR[status]
      : usage >= 1
        ? STATUS_COLOR.MELEBIHI
        : usage >= 0.8
          ? STATUS_COLOR.WASPADA
          : STATUS_COLOR.AMAN

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{STRINGS.today.remainingLabel}</span>
          {statusLabel ? (
            <span className={cn('flex items-center gap-1 text-sm font-medium', statusTextClass)}>
              {status === 'AMAN' ? (
                <CircleCheck aria-hidden className="size-4" />
              ) : status === 'WASPADA' ? (
                <TriangleAlert aria-hidden className="size-4" />
              ) : (
                <CircleX aria-hidden className="size-4" />
              )}
              {statusLabel}
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p
          className={cn(
            'text-3xl font-semibold tabular-nums',
            remaining < 0 ? 'text-destructive' : null,
          )}
        >
          {formatRupiah(remaining)}
        </p>
        <p className="text-sm text-muted-foreground">
          {STRINGS.today.spentLabel} {formatRupiah(spent)} {STRINGS.today.ofLabel}{' '}
          {formatRupiah(limit)}
        </p>
        <TickProgress
          value={usage * 100}
          height={28}
          color={tickColor}
          label={`${STRINGS.today.progressLabel}: ${formatRupiah(spent)} / ${formatRupiah(limit)}`}
        />
        <Button variant="ghost" size="sm" className="self-start" onClick={onChangeLimit}>
          {STRINGS.today.editLimit}
        </Button>
      </CardContent>
    </Card>
  )
}

function BudgetRow({ row }: { row: TodayCategory }) {
  const limit = row.limitAmount ?? 0
  const spent = row.spent ?? 0
  const remaining = row.remaining ?? limit - spent
  const usage = limit > 0 ? spent / limit : 1
  const tickColor =
    usage >= 1
      ? STATUS_COLOR.MELEBIHI
      : usage >= 0.8
        ? STATUS_COLOR.WASPADA
        : STATUS_COLOR.AMAN
  return (
    <div className="rounded-lg px-2 py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1 truncate text-sm">
          {row.categoryName ?? '—'}
          {row.categoryArchived ? (
            <span className="ml-2 rounded-full border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
              {STRINGS.categories.archivedBadge}
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            'shrink-0 text-sm font-medium tabular-nums',
            remaining < 0 ? 'text-destructive' : 'text-success',
          )}
        >
          {formatRupiah(remaining)}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <TickProgress
          value={usage * 100}
          height={14}
          color={tickColor}
          label={`${row.categoryName ?? '—'}: ${formatRupiah(spent)} / ${formatRupiah(limit)}`}
          className="min-w-16 flex-1"
        />
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {formatRupiah(spent)} / {formatRupiah(limit)}
        </span>
      </div>
    </div>
  )
}

function DailyLimitDialog({
  today,
  onClose,
}: {
  today: TodayData
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const [input, setInput] = useState(today?.dailyLimit != null ? String(today.dailyLimit) : '')
  const parsed = parseAmount(input)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const saveMutation = useMutation({
    mutationFn: (data: { dailyLimit: number }) => updateMe({ dailyLimit: data.dailyLimit }),
    onSuccess: () => {
      show(STRINGS.today.limitSaved, { variant: 'success' })
      void queryClient.invalidateQueries({ queryKey: getTodayQueryKey() })
      void queryClient.invalidateQueries({ queryKey: getMeQueryKey() })
      onClose()
    },
    onError: (error) =>
      show(errorText(error) || STRINGS.today.limitFail, { variant: 'error' }),
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (parsed == null || parsed < 1 || parsed > 999_999_999_999) {
      show(STRINGS.today.limitInvalid, { variant: 'error' })
      return
    }
    saveMutation.mutate({ dailyLimit: parsed })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={STRINGS.today.limitLabel}
        className="w-full max-w-lg rounded-t-2xl bg-background p-4 shadow-lg md:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{STRINGS.today.editLimit}</h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="daily-limit">{STRINGS.today.limitLabel}</Label>
            <Input
              id="daily-limit"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={STRINGS.today.limitPlaceholder}
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={input.trim() !== '' && parsed == null}
            />
            {input.trim() !== '' && parsed != null ? (
              <p className="text-xs text-muted-foreground">= {formatRupiah(parsed)}</p>
            ) : null}
          </fieldset>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? STRINGS.today.limitSaving : STRINGS.today.limitSave}
          </Button>
        </form>
      </div>
    </div>
  )
}
