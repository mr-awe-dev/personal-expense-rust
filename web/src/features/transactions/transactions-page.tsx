import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Camera, Check, ChevronDown, Pencil, Search, Trash2, X, ArrowDown, ArrowUp } from 'lucide-react'
import {
  upsert as upsertTransaction,
  _delete as deleteTransaction,
  useList2,
  getList2QueryKey,
} from '~/api/generated/pet'
import {
  List2Sort,
  type List2Params,
  type List2Type,
  type Transaction,
  type UpsertTransactionRequest,
} from '~/api/generated/model'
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
import { useThemeColor } from '~/lib/use-theme-color'
import { DateRangeSheet } from '~/components/date-range-sheet'
import { HeroClouds, HeroHeader, HeroTitle } from '~/components/layout/hero-header'
import { PageContainer } from '~/components/layout/page'
import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
import { IconButton } from '~/components/ui/icon-button'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { IconCircle } from '~/components/ui/icon-circle'
import { categoryIcon } from '~/lib/category-icon'
import { Input } from '~/components/ui/input'
import { Skeleton } from '~/components/ui/skeleton'
import TransactionForm from '~/features/transactions/transaction-form'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRangeShort, formatRupiah, formatShortDate } from '~/lib/format'
import { useToast } from '~/components/toast'

const PAGE_SIZE = 50

const SORT_KEYS: Array<(typeof List2Sort)[keyof typeof List2Sort]> = [
  List2Sort.DATE_DESC,
  List2Sort.DATE_ASC,
  List2Sort.AMOUNT_DESC,
  List2Sort.AMOUNT_ASC,
  List2Sort.CATEGORY_ASC,
  List2Sort.CATEGORY_DESC,
]

const TYPE_FILTERS = [
  { value: undefined, label: STRINGS.transactions.filterAll },
  { value: 'EXPENSE', label: STRINGS.transactions.filterExpense },
  { value: 'INCOME', label: STRINGS.transactions.filterIncome },
] as Array<{ value?: List2Type; label: string }>

type ExtraPage = { items: Transaction[]; nextCursor?: string }

function useKeyOf(values: unknown[]): string {
  return useMemo(() => JSON.stringify(values), [values])
}

function useExtraPages(
  extraState: { key: string; pages: ExtraPage[] },
  filterKey: string,
): ExtraPage[] {
  return useMemo(
    () => (extraState.key === filterKey ? extraState.pages : []),
    [extraState, filterKey],
  )
}

function useCombinedItems(head: Transaction[], extras: ExtraPage[]): Transaction[] {
  return useMemo(() => [...head, ...extras.flatMap((page) => page.items)], [head, extras])
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function TransactionsPage() {
  useThemeColor('#0DB1E8')
  const queryClient = useQueryClient()
  const { show } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [type, setType] = useState<List2Type | undefined>(undefined)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [sort, setSort] = useState<List2Sort>(List2Sort.DATE_DESC)
  // Halaman tambahan dimuat via tombol Muat lagi; halaman pertama live dari react-query.
  // extras disimpan bersama kunci filter aktif sehingga perubahan filter otomatis diabaikan.
  const filterKey = useKeyOf([type, from, to, debouncedQ, sort])
  const [extraState, setExtraState] = useState<{ key: string; pages: ExtraPage[] }>({
    key: '',
    pages: [],
  })
  const extraPages = useExtraPages(extraState, filterKey)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [rangeOpen, setRangeOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(searchInput.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const baseParams = useMemo<List2Params>(
    () => ({
      type,
      from: from || undefined,
      to: to || undefined,
      q: debouncedQ || undefined,
      sort,
      limit: PAGE_SIZE,
    }),
    [type, from, to, debouncedQ, sort],
  )

  const headQuery = useList2(baseParams)

  const openAdd = searchParams.get('add') === '1'

  const invalidateList = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
  }, [queryClient])

  const loadMore = useCallback(async () => {
    const appended = extraPages[extraPages.length - 1]?.nextCursor ?? headQuery.data?.nextCursor
    if (!appended) return
    const params: List2Params = { ...baseParams, cursor: appended }
    try {
      const page = await fetchListPage(params)
      setExtraState((current) => ({
        key: filterKey,
        pages: [
          ...(current.key === filterKey ? current.pages : []),
          { items: page.items ?? [], nextCursor: page.nextCursor },
        ],
      }))
    } catch (error) {
      show(errorText(error), { variant: 'error' })
    }
  }, [extraPages, headQuery.data, baseParams, filterKey, show])

  // Undo delete = PUT ulang (upsert idempotent) dengan ID dan data yang sama.
  const restoreMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpsertTransactionRequest }) =>
      upsertTransaction(id, data),
    onSuccess: invalidateList,
    onError: (error) => {
      show(errorText(error), { variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: (_result, id) => {
      const allRows = [...(headQuery.data?.items ?? []), ...extraPages.flatMap((page) => page.items)]
      const removed = allRows.find((transaction) => transaction.id === id)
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
      setExtraState({ key: filterKey, pages: [] })
      invalidateList()
    },
    onError: (error) => {
      if (!(error instanceof NetworkError)) {
        show(errorText(error), { variant: 'error' })
        return
      }
      const allRows = [...(headQuery.data?.items ?? []), ...extraPages.flatMap((page) => page.items)]
      const removed = allRows.find((transaction) => transaction.id === deleteMutation.variables)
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
                    if (isPendingRow) {
                      optimisticInsert(
                        queryClient,
                        removed as unknown as Parameters<typeof optimisticInsert>[1],
                      )
                    } else {
                      optimisticInsert(queryClient, { ...removed, pendingSync: undefined })
                    }
                  }
                },
              )
            },
          },
        })
      })
    },
  })

  const totals = headQuery.data?.totals
  const headItems = headQuery.data?.items ?? []
  const currentCursor =
    extraPages.length > 0
      ? extraPages[extraPages.length - 1]?.nextCursor
      : headQuery.data?.nextCursor
  const items = useCombinedItems(headItems, extraPages)
  const hasFilter = Boolean(type || from || to || debouncedQ)
  const rangeLabel =
    from && to
      ? formatRangeShort(from, to)
      : from || to
        ? `${from ? formatShortDate(from) : '…'} – ${to ? formatShortDate(to) : '…'}`
        : STRINGS.transactions.rangeAll

  return (
    <div className="min-h-dvh bg-bg-app">
      <div className="sky-gradient relative overflow-hidden pb-8">
        <HeroClouds />
        <div className="relative">
          <HeroHeader
            actions={
              <IconButton asChild label={STRINGS.receipt.openScan} tone="onHero">
                <Link to="/scan">
                  <Camera aria-hidden strokeWidth={1.75} className="size-6" />
                </Link>
              </IconButton>
            }
          />
          <HeroTitle
            title={STRINGS.transactions.title}
            subtitle={STRINGS.transactions.description}
          />
        </div>
      </div>
      <PageContainer className="-mt-8 flex flex-col gap-3 pb-6">
        <div className="relative mt-3">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-faint"
          />
          <Input
            id="tx-q"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={STRINGS.transactions.searchPlaceholder}
            aria-label={STRINGS.transactions.searchLabel}
            className="h-12 bg-bg-muted pl-11 text-text-strong"
          />
        </div>

        <div
          role="group"
          aria-label={STRINGS.transactions.filterAll}
          className="grid grid-cols-3 gap-1 rounded-full bg-bg-muted p-1"
        >
          {TYPE_FILTERS.map(({ value, label }) => (
            <button
              key={label}
              type="button"
              onClick={() => setType(value)}
              aria-pressed={type === value}
              className={cn(
                'tap-target rounded-full text-sm font-medium transition-colors',
                type === value ? 'bg-primary-500 text-primary-foreground' : 'text-text-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-qa="range-trigger"
            onClick={() => setRangeOpen(true)}
            aria-label={STRINGS.transactions.rangeSheetTitle}
            className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-bg-muted px-4 text-sm font-medium text-text-strong transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CalendarDays aria-hidden className="size-4 shrink-0 text-primary-500" />
            <span className="min-w-0 flex-1 truncate text-left tabular-nums">{rangeLabel}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-text-muted" />
          </button>
          {from || to ? (
            <button
              type="button"
              aria-label={STRINGS.transactions.clearRangeShort}
              onClick={() => {
                setFrom('')
                setTo('')
              }}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-bg-muted text-text-muted transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
          <button
            type="button"
            data-qa="sort-trigger"
            onClick={() => setSortOpen(true)}
            aria-label={STRINGS.transactions.sortLabel}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-bg-muted px-4 text-sm font-medium text-text-strong transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="max-w-32 truncate">{STRINGS.transactions.sortOptions[sort]}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-text-muted" />
          </button>
        </div>

        {totals ? (
          <Card radius="xl" shadow="card" data-qa="filter-summary">
            <CardContent className="px-4 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-insight-label font-medium text-text-muted">
                  {STRINGS.transactions.summaryFilter}
                </h2>
                <span className="truncate text-caption text-text-faint">{rangeLabel}</span>
              </div>
              <div className="mt-3 grid grid-cols-[1fr_1.1fr_1.25fr] items-start gap-2">
                <div className="flex flex-col gap-1 border-r border-border/60 pr-2">
                  <span className="flex items-center gap-1 text-caption text-text-muted">
                    <ArrowUp aria-hidden strokeWidth={2} className="size-3.5 text-mint-500" />
                    {STRINGS.transactions.totalIncome}
                  </span>
                  <span className="truncate text-row-title font-semibold text-mint-500 tabular-nums">
                    {formatRupiah(totals.income ?? 0)}
                  </span>
                </div>
                <div className="flex flex-col gap-1 border-r border-border/60 px-2">
                  <span className="flex items-center gap-1 text-caption text-text-muted">
                    <ArrowDown aria-hidden strokeWidth={2} className="size-3.5 text-red-500" />
                    {STRINGS.transactions.totalExpense}
                  </span>
                  <span className="truncate text-row-title font-semibold text-text-strong tabular-nums">
                    {formatRupiah(totals.expense ?? 0)}
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1 pl-2">
                  <span className="text-caption text-text-muted">{STRINGS.transactions.totalNet}</span>
                  <span
                    className={cn(
                      'max-w-full truncate rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums',
                      (totals.net ?? 0) < 0
                        ? 'bg-red-100 text-red-500'
                        : 'bg-mint-100 text-mint-500',
                    )}
                  >
                    {formatRupiah(totals.net ?? 0)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <OfflineCacheNotice updatedAt={headQuery.dataUpdatedAt} />

      {headQuery.isError ? (
        <ErrorState
          message={errorText(headQuery.error)}
          error={headQuery.error}
          onRetry={() => void headQuery.refetch()}
        />
      ) : null}

      {headQuery.isPending ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label={STRINGS.common.loading}>
          <Skeleton className="h-[68px] rounded-[var(--r-md)]" />
          <Skeleton className="h-[68px] rounded-[var(--r-md)]" />
          <Skeleton className="h-[68px] rounded-[var(--r-md)]" />
        </div>
      ) : null}

      {items.length === 0 && !headQuery.isPending && !headQuery.isError ? (
        <EmptyState
          message={hasFilter ? STRINGS.transactions.emptyFiltered : STRINGS.transactions.empty}
        />
      ) : null}

      <ul className="flex flex-col gap-4">
        {items.map((transaction) => (
          <li
            key={transaction.id}
            className="flex items-center gap-2.5 rounded-[var(--r-md)] bg-bg-surface px-3.5 py-3.5 shadow-soft"
          >
            <IconCircle size={40} icon={categoryIcon(transaction.categoryName)} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="min-w-0 truncate text-row-title font-semibold text-text-strong">
                  {transaction.description && transaction.description.length > 0
                    ? transaction.description
                    : (transaction.categoryName ??
                      (transaction.type === 'INCOME'
                        ? STRINGS.transactions.income
                        : STRINGS.transactions.noCategory))}
                </span>
                {(transaction as unknown as { pendingSync?: boolean }).pendingSync === true ? (
                  <OfflineBadge label={STRINGS.outbox.pendingBadge} />
                ) : null}
              </span>
              <span className="block truncate text-caption text-text-muted">
                {formatShortDate(transaction.date ?? '')} ·{' '}
                {transaction.categoryName ??
                  (transaction.type === 'INCOME'
                    ? STRINGS.transactions.income
                    : STRINGS.transactions.noCategory)}
              </span>
            </span>
            <span
              className={cn(
                'shrink-0 text-row-title font-semibold tabular-nums',
                transaction.type === 'INCOME' ? 'text-mint-500' : 'text-text-strong',
              )}
            >
              {transaction.type === 'INCOME' ? '+' : '-'} {formatRupiah(transaction.amount ?? 0)}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label={STRINGS.quickAdd.editTitle}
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
                onClick={() => deleteMutation.mutate(transaction.id as string)}
              >
                <Trash2 aria-hidden />
              </Button>
            </span>
          </li>
        ))}
      </ul>

      {currentCursor && !headQuery.isPending ? (
        <Button variant="outline" onClick={() => void loadMore()}>
          {STRINGS.transactions.loadMore}
        </Button>
      ) : null}

      {sortOpen ? (
        <SortSheet
          sort={sort}
          onSelect={setSort}
          onClose={() => setSortOpen(false)}
        />
      ) : null}

      {rangeOpen ? (
        <DateRangeSheet
          from={from}
          to={to}
          onClose={() => setRangeOpen(false)}
          onApply={(nextFrom, nextTo) => {
            setFrom(nextFrom)
            setTo(nextTo)
          }}
        />
      ) : null}

      {formOpen || openAdd ? (
        <TransactionForm
          key={editing?.id ?? 'add'}
          editing={editing}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
            if (openAdd) {
              const params = new URLSearchParams(searchParams)
              params.delete('add')
              setSearchParams(params, { replace: true })
            }
          }}
        />
      ) : null}
      </PageContainer>
    </div>
  )
}

/** Bottom-sheet "Urutkan" — pengganti select native (lebar terkontrol). */
function SortSheet({
  sort,
  onSelect,
  onClose,
}: {
  sort: List2Sort
  onSelect: (sort: List2Sort) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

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
        aria-label={STRINGS.transactions.sortLabel}
        className="panel-enter w-full max-w-md rounded-t-[var(--r-xl)] bg-bg-surface px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-card md:rounded-[var(--r-xl)] md:pb-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">
            {STRINGS.transactions.sortLabel}
          </h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        <ul className="mt-3 flex flex-col gap-1">
          {SORT_KEYS.map((key) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={sort === key}
                onClick={() => {
                  onSelect(key)
                  onClose()
                }}
                className={cn(
                  'flex h-12 w-full items-center justify-between rounded-[var(--r-md)] px-4 text-row-title font-medium transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  sort === key
                    ? 'bg-primary-500 text-primary-foreground'
                    : 'bg-bg-muted text-text-strong',
                )}
              >
                {STRINGS.transactions.sortOptions[key]}
                {sort === key ? <Check aria-hidden className="size-4" /> : null}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

async function fetchListPage(params: List2Params): Promise<{
  items?: Transaction[]
  nextCursor?: string
}> {
  const search = new URLSearchParams()
  if (params.type) search.set('type', params.type)
  if (params.from) search.set('from', params.from)
  if (params.to) search.set('to', params.to)
  if (params.q) search.set('q', params.q)
  if (params.categoryId) search.set('categoryId', params.categoryId)
  if (params.sort) search.set('sort', params.sort)
  if (params.cursor) search.set('cursor', params.cursor)
  if (params.limit !== undefined) search.set('limit', String(params.limit))
  const query = search.toString()
  const response = await fetch(`/api/v1/transactions${query ? `?${query}` : ''}`, {
    credentials: 'include',
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      code?: string
      message?: string
    } | null
    throw new ApiError(response.status, {
      code: body?.code ?? 'UNKNOWN',
      message: body?.message ? body.message : 'Terjadi kesalahan pada server.',
    })
  }
  return (await response.json()) as {
    items?: Transaction[]
    nextCursor?: string
  }
}
