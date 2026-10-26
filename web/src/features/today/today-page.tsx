import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  Camera,
  CircleCheck,
  CircleDollarSign,
  CircleX,
  Pencil,
  Plus,
  Sparkles,
  TimerReset,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react'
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
import {
  addOutboxEntry,
  discardOutboxEntry,
  optimisticInsert,
  optimisticRemove,
  type OutboxEntry,
} from '~/lib/outbox'
import { uuidV7 } from '~/lib/uuid-v7'
import { OfflineBadge, OfflineCacheNotice } from '~/components/cache-notice'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { IconCircle } from '~/components/ui/icon-circle'
import { IconButton } from '~/components/ui/icon-button'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Skeleton, SkeletonCard } from '~/components/ui/skeleton'
import { TickProgress } from '~/components/ui/tick-progress'
import TransactionForm from '~/features/transactions/transaction-form'
import { categoryIcon, initialsOf } from '~/lib/category-icon'
import { toneForIndex, toneColor } from '~/features/summary/palette'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRupiah, formatShortDate } from '~/lib/format'
import { greetingPart } from '~/lib/dates'
import { parseAmount } from '~/lib/parse-amount'
import { useThemeColor } from '~/lib/use-theme-color'
import { useToast } from '~/components/toast'

type TodayData = Today | undefined

const STATUS_META: Record<
  TodayStatus,
  { tone: 'green' | 'orange' | 'red'; icon: LucideIcon; color: string }
> = {
  AMAN: { tone: 'green', icon: CircleCheck, color: 'var(--mint-500)' },
  WASPADA: { tone: 'orange', icon: TriangleAlert, color: 'var(--orange-500)' },
  MELEBIHI: { tone: 'red', icon: CircleX, color: 'var(--red-500)' },
}

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function TodayPage() {
  useThemeColor('#0DB1E8')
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

  const displayName = meQuery.data?.displayName?.trim() ?? ''
  const dayCategories = today?.categories ?? []

  return (
    <div className="relative min-h-dvh bg-bg-app">
      <div aria-hidden className="hero-gradient absolute inset-x-0 top-0 h-[360px]" />

      <div className="relative">
        {/* §6.1.1 header — nama kiri; Sparkles → /insights; avatar → /pengaturan */}
        <header
          data-qa="page-container"
          className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-2 px-[var(--page-x)] pt-[calc(env(safe-area-inset-top)+22px)] sm:px-6"
        >
          <h1 className="sr-only">{STRINGS.today.title}</h1>
          <p className="min-w-0 truncate text-page-title font-medium text-white">
            {displayName || STRINGS.app.name}
          </p>
          <div className="flex items-center gap-2">
            <IconButton asChild label={STRINGS.nav.insights} tone="onHero">
              <Link to="/insights">
                <Sparkles aria-hidden strokeWidth={1.75} className="size-6" />
              </Link>
            </IconButton>
            <Link
              to="/pengaturan"
              aria-label={STRINGS.nav.settings}
              className="grid size-[50px] shrink-0 place-items-center rounded-full border-2 border-white bg-primary-400 text-base font-semibold text-white shadow-card transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {initialsOf(meQuery.data?.displayName, meQuery.data?.email)}
            </Link>
          </div>
        </header>

        {/* §6.1.2 sapaan */}
        <div className="mx-auto w-full max-w-[1120px] px-[var(--page-x)] pt-7 sm:px-6">
          <p className="text-display text-white">{STRINGS.greeting[greetingPart()]},</p>
          <p className="mt-1 text-hero-sub text-white/85">{STRINGS.today.heroSubtitle}</p>
        </div>

        {todayQuery.isPending ? (
          <div className="mx-auto w-full max-w-[1120px] px-[var(--page-x)] pt-6 sm:px-6" aria-busy="true">
            <div className="flex flex-col gap-4 md:grid md:grid-cols-[1.05fr_0.95fr] md:items-start md:gap-6">
              <Skeleton className="h-[240px] rounded-[var(--r-xl)]" />
              <div className="flex flex-col gap-4">
                <SkeletonCard className="h-[180px]" />
                <SkeletonCard className="h-[240px]" />
              </div>
            </div>
          </div>
        ) : todayQuery.isError ? (
          <div className="mx-auto w-full max-w-[1120px] px-[var(--page-x)] pt-6 sm:px-6">
            <ErrorState
              message={errorText(todayQuery.error)}
              error={todayQuery.error}
              onRetry={() => void todayQuery.refetch()}
            />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[1120px] px-[var(--page-x)] pt-6 sm:px-6">
            {/* §5 md: 2 kolom — kiri kartu batas, kanan budget + transaksi */}
            <div className="flex flex-col gap-7 md:grid md:grid-cols-[1.05fr_0.95fr] md:items-start md:gap-6">
              <DailyLimitCard today={today} onChangeLimit={() => setLimitOpen(true)} />
              <div className="flex flex-col gap-7">
                <BudgetsSection rows={dayCategories} />
                <TodayTransactionsSection
                  isPending={transactionQuery.isPending}
                  isError={transactionQuery.isError}
                  error={transactionQuery.error}
                  onRetry={() => void transactionQuery.refetch()}
                  transactions={transactions}
                  busy={deleteMutation.isPending}
                  onAdd={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                  onEdit={(transaction) => {
                    setEditing(transaction)
                    setFormOpen(true)
                  }}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              </div>
            </div>
            <div className="mt-6">
              <OfflineCacheNotice updatedAt={todayQuery.dataUpdatedAt} />
            </div>
          </div>
        )}
      </div>

      {formOpen ? (
        <TransactionForm
          key={editing?.id ?? 'add'}
          editing={editing}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
          }}
          onSaved={() => invalidateRelated()}
        />
      ) : null}
      {limitOpen ? <DailyLimitDialog today={today} onClose={() => setLimitOpen(false)} /> : null}
    </div>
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
      <Card radius="xl" shadow="card" className="p-4">
        <div className="flex items-center gap-2.5">
          <IconCircle size={36} tone="neutral" icon={TimerReset} />
          <span className="text-row-title font-medium text-text-strong">
            {STRINGS.today.noLimitTitle}
          </span>
        </div>
        <p className="mt-3 text-body-muted text-text-muted">
          {STRINGS.today.noLimitSpent}{' '}
          <span className="tabular-nums text-text-strong">{formatRupiah(today?.spentToday ?? 0)}</span>
        </p>
        <Button variant="primary" size="inline" className="mt-4" onClick={onChangeLimit}>
          <Plus aria-hidden />
          {STRINGS.today.setLimit}
        </Button>
      </Card>
    )
  }

  const limit = today.dailyLimit
  const spent = today.spentToday ?? 0
  const remaining = today.remaining ?? limit - spent
  const usage = limit > 0 ? spent / limit : 1
  const effective: TodayStatus =
    today.status ?? (usage >= 1 ? 'MELEBIHI' : usage >= 0.8 ? 'WASPADA' : 'AMAN')
  const meta = STATUS_META[effective]
  const StatusIcon = meta.icon

  return (
    <Card radius="xl" shadow="card" className="p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label text-text-muted">{STRINGS.today.remainingLabel}</span>
        <Badge tone={meta.tone} className="gap-1">
          <StatusIcon aria-hidden className="size-3.5" />
          {STRINGS.today.statusLabels[effective]}
        </Badge>
      </div>
      <p
        className={cn(
          'mt-3 text-value-xl font-bold tabular-nums',
          remaining < 0 ? 'text-red-500' : 'text-text-strong',
        )}
      >
        {formatRupiah(remaining)}
      </p>
      <p className="mt-1 text-caption tabular-nums text-text-muted">
        {STRINGS.today.spentLabel} {formatRupiah(spent)} {STRINGS.today.ofLabel}{' '}
        {formatRupiah(limit)}
      </p>
      <TickProgress
        value={usage * 100}
        height={32}
        color={meta.color}
        label={`${STRINGS.today.progressLabel}: ${formatRupiah(spent)} / ${formatRupiah(limit)}`}
        className="mt-3"
      />
      <button
        type="button"
        onClick={onChangeLimit}
        className="mt-3 self-start rounded-full px-2 py-1 text-caption font-medium text-primary-500 transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {STRINGS.today.editLimit}
      </button>
    </Card>
  )
}

function BudgetsSection({ rows }: { rows: TodayCategory[] }) {
  return (
    <section aria-labelledby="today-budgets-title">
      <h2 id="today-budgets-title" className="text-section font-medium text-text-strong">
        {STRINGS.today.budgetsTitle}
      </h2>
      {rows.length === 0 ? (
        <div className="mt-4 flex flex-col gap-2">
          <EmptyState message={STRINGS.today.budgetsEmpty} />
          <Button asChild variant="link" size="sm" className="self-start">
            <Link to="/kategori">{STRINGS.today.budgetsCta}</Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {rows.map((row, index) => (
            <BudgetRow
              key={row.categoryId ?? row.categoryName ?? `row-${index}`}
              row={row}
              index={index}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function BudgetRow({ row, index }: { row: TodayCategory; index: number }) {
  const limit = row.limitAmount ?? 0
  const spent = row.spent ?? 0
  const remaining = row.remaining ?? limit - spent
  const usage = limit > 0 ? spent / limit : 1
  const tone = toneForIndex(index)
  const color =
    remaining < 0 ? 'var(--red-500)' : usage >= 0.8 ? 'var(--orange-500)' : toneColor(tone)
  const Icon = categoryIcon(row.categoryName)
  return (
    <li className="rounded-[var(--r-md)] bg-bg-surface px-3.5 py-3 shadow-soft">
      <div className="flex items-center gap-2.5">
        <IconCircle size={36} tone={remaining < 0 ? 'red' : tone} icon={Icon} />
        <span className="min-w-0 flex-1 truncate text-row-title font-medium text-text-strong">
          {row.categoryName ?? '—'}
          {row.categoryArchived ? (
            <span className="ml-2 text-caption font-normal text-text-muted">
              {STRINGS.categories.archivedBadge}
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            'shrink-0 text-percent font-medium tabular-nums',
            remaining < 0 ? 'text-red-500' : 'text-text-strong',
          )}
        >
          {formatRupiah(remaining)}
        </span>
      </div>
      <TickProgress
        value={usage * 100}
        height={30}
        color={color}
        label={`${row.categoryName ?? '—'}: ${formatRupiah(spent)} / ${formatRupiah(limit)}`}
        className="mt-2"
      />
      <span className="mt-1 block text-caption tabular-nums text-text-muted">
        {formatRupiah(spent)} / {formatRupiah(limit)}
      </span>
    </li>
  )
}

function TodayTransactionsSection({
  isPending,
  isError,
  error,
  onRetry,
  transactions,
  busy,
  onAdd,
  onEdit,
  onDelete,
}: {
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  transactions: Transaction[]
  busy: boolean
  onAdd: () => void
  onEdit: (transaction: Transaction) => void
  onDelete: (id: string) => void
}) {
  return (
    <section aria-labelledby="today-tx-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="today-tx-title" className="text-section font-medium text-text-strong">
          {STRINGS.today.transactionsTitle}
        </h2>
        <div className="flex items-center gap-2">
          <IconButton
            asChild
            label={STRINGS.receipt.openScan}
            size={40}
            iconSize={20}
          >
            <Link to="/scan">
              <Camera aria-hidden strokeWidth={1.75} className="size-5" />
            </Link>
          </IconButton>
          <IconButton icon={Plus} label={STRINGS.today.addTransaction} size={40} iconSize={20} onClick={onAdd} />
        </div>
      </div>
      {isPending ? (
        <div className="mt-4 flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-[72px] rounded-[var(--r-md)]" />
          <Skeleton className="h-[72px] rounded-[var(--r-md)]" />
        </div>
      ) : isError ? (
        <div className="mt-4">
          <ErrorState message={errorText(error)} error={error} onRetry={onRetry} />
        </div>
      ) : transactions.length === 0 ? (
        <div className="mt-4">
          <EmptyState message={STRINGS.today.transactionsEmpty} />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {transactions.map((transaction) => (
            <TxRow
              key={transaction.id}
              transaction={transaction}
              busy={busy}
              onEdit={() => onEdit(transaction)}
              onDelete={() => {
                if (transaction.id) onDelete(transaction.id)
              }}
            />
          ))}
        </ul>
      )}
      <Button asChild variant="link" size="sm" className="mt-3 self-start">
        <Link to="/transaksi">{STRINGS.today.viewAll}</Link>
      </Button>
    </section>
  )
}

function TxRow({
  transaction,
  busy,
  onEdit,
  onDelete,
}: {
  transaction: Transaction
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const income = transaction.type === 'INCOME'
  const Icon = income ? CircleDollarSign : categoryIcon(transaction.categoryName)
  return (
    <li className="flex items-center gap-2 rounded-[var(--r-md)] bg-bg-surface px-3.5 py-3 shadow-soft">
      <IconCircle size={36} tone={income ? 'mint' : 'neutral'} icon={Icon} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 truncate text-row-title font-medium text-text-strong">
            {transaction.description || transaction.categoryName || '—'}
          </span>
          {(transaction as unknown as { pendingSync?: boolean }).pendingSync === true ? (
            <OfflineBadge label={STRINGS.outbox.pendingBadge} />
          ) : null}
        </span>
        <span className="block truncate text-caption text-text-muted">
          {formatShortDate(transaction.date ?? '')} ·{' '}
          {transaction.categoryName ??
            (income ? STRINGS.transactions.income : STRINGS.transactions.noCategory)}
        </span>
      </span>
      <span
        className={cn(
          'shrink-0 text-sm font-medium tabular-nums',
          income ? 'text-mint-500' : 'text-text-strong',
        )}
      >
        {income ? '+' : '-'} {formatRupiah(transaction.amount ?? 0)}
      </span>
      <span className="flex shrink-0 items-center">
        <Button
          variant="ghost"
          size="icon"
          aria-label={STRINGS.quickAdd.editTitle}
          disabled={busy}
          onClick={onEdit}
          className="text-text-muted"
        >
          <Pencil aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={STRINGS.categories.delete}
          disabled={busy}
          onClick={onDelete}
          className="text-text-muted"
        >
          <Trash2 aria-hidden />
        </Button>
      </span>
    </li>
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
    <div
      role="presentation"
      className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={STRINGS.today.limitLabel}
        className="panel-enter w-full max-w-lg rounded-t-[var(--r-xl)] bg-bg-surface p-4 shadow-card md:rounded-[var(--r-xl)]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">{STRINGS.today.editLimit}</h2>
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
              <p className="text-xs text-text-muted">= {formatRupiah(parsed)}</p>
            ) : null}
          </fieldset>
          <Button type="submit" fullWidth disabled={saveMutation.isPending}>
            {saveMutation.isPending ? STRINGS.today.limitSaving : STRINGS.today.limitSave}
          </Button>
        </form>
      </div>
    </div>
  )
}
