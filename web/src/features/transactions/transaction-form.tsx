import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, Plus, X } from 'lucide-react'
import {
  create as createCategory,
  upsert as upsertTransaction,
  _delete as deleteTransactionRequest,
  useList1,
  getList1QueryKey,
  getList2QueryKey,
} from '~/api/generated/pet'
import type { Transaction, UpsertTransactionRequest } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import {
  addOutboxEntry,
  buildOutboxTransaction,
  discardOutboxEntry,
  optimisticInsert,
  optimisticRemove,
  optimisticReplace,
  type OutboxEntry,
} from '~/lib/outbox'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { DateWheelSheet } from '~/components/date-wheel-sheet'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRupiah, formatShortDate } from '~/lib/format'
import { parseAmount } from '~/lib/parse-amount'
import { uuidV7 } from '~/lib/uuid-v7'
import { useToast } from '~/components/toast'

const MAX_AMOUNT = 999_999_999_999
const TYPE_OPTIONS = ['EXPENSE', 'INCOME'] as const

type FormType = (typeof TYPE_OPTIONS)[number]

function todayIso(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function yesterdayIso(): string {
  const now = new Date()
  return new Date(now.getTime() - 86_400_000 - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10)
}

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

type FormState = {
  type: FormType
  amountInput: string
  categoryId: string | null
  date: string
  description: string
  inlineCategory: string
  showInlineCategory: boolean
  pendingCategoryName: string | null
  usePendingCategory: boolean
}

function formStateFor(editing: Transaction | null): FormState {
  if (editing) {
    return {
      type: editing.type ?? 'EXPENSE',
      amountInput: String(editing.amount ?? ''),
      categoryId: editing.categoryId ?? null,
      date: editing.date ?? todayIso(),
      description: editing.description ?? '',
      inlineCategory: '',
      showInlineCategory: false,
      pendingCategoryName: null,
      usePendingCategory: false,
    }
  }
  return {
    type: 'EXPENSE',
    amountInput: '',
    categoryId: null,
    date: todayIso(),
    description: '',
    inlineCategory: '',
    showInlineCategory: false,
    pendingCategoryName: null,
    usePendingCategory: false,
  }
}

export default function TransactionForm({
  editing,
  onClose,
  onSaved,
}: {
  editing: Transaction | null
  onClose: () => void
  onSaved?: (saved: Transaction) => void
}) {
  const queryClient = useQueryClient()
  const { show } = useToast()

  const [state, setState] = useState<FormState>(() => formStateFor(editing))
  const [dateSheetOpen, setDateSheetOpen] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)

  const focusAmount = () => window.setTimeout(() => amountRef.current?.focus(), 50)

  useEffect(() => {
    const focusTimer = focusAmount()
    return () => window.clearTimeout(focusTimer)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const categoryLabel =
    state.type === 'INCOME' ? STRINGS.quickAdd.incomeCategoryLabel : STRINGS.quickAdd.categoryLabel

  const createCategoryMutation = useMutation({
    mutationFn: (data: { type: FormType; name: string }) => createCategory(data),
    onSuccess: (category) => {
      show(STRINGS.categories.created, { variant: 'success' })
      setState((current) => ({
        ...current,
        categoryId: category.id ?? null,
        inlineCategory: '',
        showInlineCategory: false,
      }))
      void queryClient.invalidateQueries({ queryKey: getList1QueryKey() })
      focusAmount()
    },
    onError: (error) => {
      if (error instanceof NetworkError) {
        const name = state.inlineCategory.trim()
        const entry = {
          id: uuidV7(),
          createdAt: new Date().toISOString(),
          kind: 'category-create' as const,
          type: state.type,
          name,
        }
        void addOutboxEntry(entry).then(() => {
          setState((current) => ({
            ...current,
            pendingCategoryName: name,
            usePendingCategory: true,
            categoryId: null,
            inlineCategory: '',
            showInlineCategory: false,
          }))
          show(STRINGS.quickAdd.categoryOffline, { variant: 'success' })
        })
        return
      }
      show(errorText(error), { variant: 'error' })
    },
  })

  const upsertMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpsertTransactionRequest }) =>
      upsertTransaction(id, data),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
      onSaved?.(saved)
      if (editing) {
        show(STRINGS.quickAdd.edited, { variant: 'success' })
        onClose()
        return
      }
      show(STRINGS.quickAdd.saved, {
        variant: 'success',
        action: {
          label: STRINGS.quickAdd.undo,
          onClick: () => {
            deleteTransactionRequest(saved.id as string)
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
              })
              .catch(() => {
                show(STRINGS.transactions.failRestore, { variant: 'error' })
              })
          },
        },
      })
      // FR-QA-01: simpan → tanpa menutup form, reset amount/catatan/tanggal,
      // pertahankan kategori terakhir, fokus kembali ke amount.
      setState(formStateFor(null))
      focusAmount()
    },
    onError: (error) => {
      if (!(error instanceof NetworkError)) {
        show(errorText(error), { variant: 'error' })
        return
      }
      const id = editing?.id ?? uuidV7()
      const pendingCategory =
        state.usePendingCategory && state.pendingCategoryName
          ? state.pendingCategoryName
          : null
      const body: UpsertTransactionRequest = {
        date: state.date,
        type: state.type,
        categoryId: pendingCategory ? undefined : state.categoryId ?? undefined,
        description: state.description,
        amount: parsedAmount ?? 0,
      }
      const entry: OutboxEntry = editing
        ? {
            id: uuidV7(),
            createdAt: new Date().toISOString(),
            kind: 'tx-edit',
            transactionId: id,
            data: body,
          }
        : {
            id,
            createdAt: new Date().toISOString(),
            kind: 'tx-create',
            data: body,
            categoryName: pendingCategory ?? undefined,
          }
      void addOutboxEntry(entry).then(() => {
        if (editing) {
          optimisticReplace(
            queryClient,
            editing.id as string,
            buildOutboxTransaction(entry),
          )
          show(STRINGS.quickAdd.editedOffline, { variant: 'success' })
          onClose()
          return
        }
        optimisticInsert(
          queryClient,
          buildOutboxTransaction(entry),
        )
        show(STRINGS.quickAdd.savedOffline, {
          variant: 'success',
          action: {
            label: STRINGS.quickAdd.undo,
            onClick: () => {
              void discardOutboxEntry((candidate) => candidate.id === entry.id).then((removed) => {
                if (removed) {
                  optimisticRemove(queryClient, entry.id)
                }
              })
            },
          },
        })
        // FR-QA-02 offline: perilaku sama dengan simpan online — form tetap terbuka.
        setState((current) => ({
          ...formStateFor(null),
          pendingCategoryName: current.pendingCategoryName,
        }))
        focusAmount()
      })
    },
  })

  const parsedAmount = parseAmount(state.amountInput)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (parsedAmount === null || parsedAmount < 1) {
      show(STRINGS.quickAdd.amountMin, { variant: 'error' })
      return
    }
    if (parsedAmount > MAX_AMOUNT) {
      show(STRINGS.quickAdd.amountMax, { variant: 'error' })
      return
    }
    if (state.type === 'INCOME' && state.categoryId === null) {
      show(STRINGS.quickAdd.incomeNeedsSource, { variant: 'error' })
      return
    }
    const id = editing?.id ?? uuidV7()
    const pendingLoad =
      state.usePendingCategory && state.pendingCategoryName ? state.pendingCategoryName : null
    const body: UpsertTransactionRequest = {
      date: state.date,
      type: state.type,
      categoryId: pendingLoad ? undefined : state.categoryId ?? undefined,
      description: state.description,
      amount: parsedAmount,
    }
    upsertMutation.mutate({ id, data: body })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? STRINGS.quickAdd.editTitle : STRINGS.quickAdd.title}
        className="w-full max-w-lg rounded-t-[var(--r-xl)] bg-bg-surface p-4 shadow-card md:rounded-[var(--r-xl)]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {editing ? STRINGS.quickAdd.editTitle : STRINGS.quickAdd.title}
          </h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <Label>{STRINGS.quickAdd.typeLabel}</Label>
            <div className="grid grid-cols-2 rounded-full bg-bg-muted p-1">
              {TYPE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setState((current) => ({ ...current, type: option }))}
                  aria-pressed={state.type === option}
                  className={cn(
                    'tap-target rounded-full text-sm font-medium transition-colors',
                    state.type === option
                      ? 'bg-primary-500 text-primary-foreground'
                      : 'text-text-muted',
                  )}
                >
                  {option === 'EXPENSE'
                    ? STRINGS.transactions.filterExpense
                    : STRINGS.transactions.filterIncome}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="quick-add-amount">{STRINGS.quickAdd.amountLabel}</Label>
            <Input
              id="quick-add-amount"
              ref={amountRef}
              value={state.amountInput}
              onChange={(event) =>
                setState((current) => ({ ...current, amountInput: event.target.value }))
              }
              placeholder={STRINGS.quickAdd.amountPlaceholder}
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={state.amountInput.trim() !== '' && parsedAmount === null}
            />
            {state.amountInput.trim() !== '' && parsedAmount !== null ? (
              <p className="text-xs text-muted-foreground">= {formatRupiah(parsedAmount)}</p>
            ) : null}
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <Label>{categoryLabel}</Label>
            <div className="flex flex-wrap gap-2">
              <ChipButton
                active={state.categoryId === null && state.type === 'EXPENSE'}
                disabled={createCategoryMutation.isPending}
                onClick={() => setState((current) => ({ ...current, categoryId: null }))}
              >
                {STRINGS.quickAdd.noCategory}
              </ChipButton>
              <CategoryChips
                type={state.type}
                selectedId={state.categoryId}
                pendingName={state.pendingCategoryName}
                usePending={state.usePendingCategory}
                onSelect={(id) =>
                  setState((current) => ({
                    ...current,
                    categoryId: id,
                    usePendingCategory: false,
                  }))
                }
                onSelectPending={() =>
                  setState((current) => ({
                    ...current,
                    usePendingCategory: true,
                    categoryId: null,
                  }))
                }
                disabled={createCategoryMutation.isPending}
                onOpenInline={() =>
                  setState((current) => ({ ...current, showInlineCategory: true }))
                }
                inlineOpen={state.showInlineCategory}
              />
            </div>
            {state.showInlineCategory ? (
              <form
                className="mt-2 flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  const name = state.inlineCategory.trim()
                  if (name.length === 0 || createCategoryMutation.isPending) return
                  createCategoryMutation.mutate({ type: state.type, name })
                }}
              >
                <Input
                  value={state.inlineCategory}
                  onChange={(event) =>
                    setState((current) => ({ ...current, inlineCategory: event.target.value }))
                  }
                  placeholder={STRINGS.quickAdd.newCategoryLabel}
                  maxLength={50}
                />
                <Button type="submit" size="sm" disabled={createCategoryMutation.isPending}>
                  {STRINGS.quickAdd.newCategoryAdd}
                </Button>
              </form>
            ) : null}
          </fieldset>

          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Label id="quick-add-date-label">{STRINGS.quickAdd.dateLabel}</Label>
              <button
                type="button"
                data-qa="quick-add-date-trigger"
                aria-labelledby="quick-add-date-label"
                onClick={() => setDateSheetOpen(true)}
                className="flex h-11 w-full min-w-0 items-center gap-2 rounded-full bg-bg-muted px-4 text-sm font-medium text-text-strong transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CalendarDays aria-hidden className="size-4 shrink-0 text-primary-500" />
                <span className="min-w-0 flex-1 truncate text-left tabular-nums">
                  {formatShortDate(state.date)}
                </span>
                <ChevronDown aria-hidden className="size-4 shrink-0 text-text-muted" />
              </button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setState((current) => ({ ...current, date: todayIso() }))}
            >
              {STRINGS.quickAdd.dateToday}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setState((current) => ({ ...current, date: yesterdayIso() }))}
            >
              {STRINGS.quickAdd.dateYesterday}
            </Button>
          </div>

          {dateSheetOpen ? (
            <DateWheelSheet
              title={STRINGS.quickAdd.dateSheetTitle}
              value={state.date}
              onClose={() => setDateSheetOpen(false)}
              onApply={(iso) => setState((current) => ({ ...current, date: iso }))}
            />
          ) : null}

          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="quick-add-description">{STRINGS.quickAdd.descriptionLabel}</Label>
            <Input
              id="quick-add-description"
              value={state.description}
              onChange={(event) =>
                setState((current) => ({ ...current, description: event.target.value }))
              }
              placeholder={STRINGS.quickAdd.descriptionPlaceholder}
              maxLength={200}
            />
          </fieldset>

          <Button type="submit" fullWidth disabled={upsertMutation.isPending}>
            {upsertMutation.isPending ? STRINGS.quickAdd.saving : STRINGS.quickAdd.save}
          </Button>
        </form>
      </div>
    </div>
  )
}

function CategoryChips({
  type,
  selectedId,
  pendingName,
  usePending,
  onSelect,
  onSelectPending,
  disabled,
  onOpenInline,
  inlineOpen,
}: {
  type: FormType
  selectedId: string | null
  pendingName: string | null
  usePending: boolean
  onSelect: (id: string | null) => void
  onSelectPending: () => void
  disabled?: boolean
  onOpenInline: () => void
  inlineOpen: boolean
}) {
  const categories = useList1(useMemo(() => ({ type }), [type]))
  const categoryItems = useMemo(
    () => (categories.data ?? []).filter((category) => category.archived !== true),
    [categories.data],
  )

  return (
    <>
      {categoryItems.map((category) => {
        const id = category.id as string
        return (
          <ChipButton
            key={id}
            active={selectedId === id}
            disabled={disabled}
            onClick={() => onSelect(id)}
          >
            {category.name}
          </ChipButton>
        )
      })}
      {pendingName ? (
        <ChipButton
          active={usePending}
          disabled={disabled}
          onClick={onSelectPending}
          pending
        >
          {pendingName}
        </ChipButton>
      ) : null}
      <ChipButton active={inlineOpen} disabled={disabled} onClick={onOpenInline}>
        <Plus aria-hidden className="size-3.5" /> {STRINGS.quickAdd.newCategoryAdd}
      </ChipButton>
    </>
  )
}

function ChipButton({
  active,
  disabled,
  pending,
  onClick,
  children,
}: {
  active: boolean
  disabled?: boolean
  pending?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
      title={pending ? STRINGS.outbox.pendingBadge : undefined}
      className={cn(
        'tap-target inline-flex items-center gap-1 rounded-full px-3 text-sm font-medium transition-colors disabled:opacity-50',
        active
          ? 'bg-primary-500 text-primary-foreground'
          : 'bg-bg-muted text-text-strong hover:bg-accent',
      )}
    >
      {children}
      {pending ? (
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full bg-orange-500"
        />
      ) : null}
    </button>
  )
}
