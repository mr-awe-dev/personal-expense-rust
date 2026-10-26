import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import {
  upsert1 as upsertBudget,
  delete1 as deleteBudgetRequest,
  getList3QueryKey,
  getList1QueryKey,
  getList2QueryKey,
} from '~/api/generated/pet'
import type { Budget, BudgetPeriod, Category } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRupiah } from '~/lib/format'
import { parseAmount } from '~/lib/parse-amount'
import { useToast } from '~/components/toast'

const PERIOD_OPTIONS: BudgetPeriod[] = ['DAILY', 'MONTHLY']

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function BudgetDialog({
  category,
  existing,
  onClose,
}: {
  category: Category
  existing: Budget | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const [period, setPeriod] = useState<BudgetPeriod>(existing?.period ?? 'DAILY')
  const [amountInput, setAmountInput] = useState(existing?.amount != null ? String(existing.amount) : '')
  const [description, setDescription] = useState(existing?.description ?? '')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const parsedAmount = parseAmount(amountInput)

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: getList3QueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList1QueryKey() })
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/today'] })
  }

  const saveMutation = useMutation({
    mutationFn: (data: { categoryId: string; period: BudgetPeriod; amount: number }) =>
      upsertBudget(data.categoryId, {
        period: data.period,
        amount: data.amount,
        description: description || undefined,
      }),
    onSuccess: () => {
      show(STRINGS.budgets.saved, { variant: 'success' })
      invalidateAll()
      void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
      onClose()
    },
    onError: (error) => show(errorText(error), { variant: 'error' }),
  })

  const deleteMutation = useMutation({
    mutationFn: (categoryId: string) => deleteBudgetRequest(categoryId),
    onSuccess: (_result, categoryId) => {
      const previous = existing
      show(STRINGS.budgets.removed, {
        variant: 'success',
        action:
          previous != null
            ? {
                label: STRINGS.quickAdd.undo,
                onClick: () => {
                  if (previous.period == null || previous.amount == null) return
                  void upsertBudget(categoryId, {
                    period: previous.period,
                    amount: previous.amount,
                    description: previous.description ?? undefined,
                  })
                    .then(() => invalidateAll())
                    .catch(() =>
                      show(STRINGS.budgets.restoreFail, { variant: 'error' }),
                    )
                },
              }
            : undefined,
      })
      invalidateAll()
      onClose()
    },
    onError: (error) => show(errorText(error), { variant: 'error' }),
  })

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (parsedAmount == null || parsedAmount < 1 || parsedAmount > 999_999_999_999) {
      show(STRINGS.budgets.invalidAmount, { variant: 'error' })
      return
    }
    saveMutation.mutate({ categoryId: category.id as string, period, amount: parsedAmount })
  }

  return (
    <div className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={STRINGS.budgets.title}
        className="panel-enter w-full max-w-lg rounded-t-[var(--r-xl)] bg-bg-surface p-4 shadow-card md:rounded-[var(--r-xl)]"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">{STRINGS.budgets.title}</h2>
            <p className="text-xs text-muted-foreground">
              {category.name} · {STRINGS.budgets.description}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <Label>{STRINGS.budgets.periodLabel}</Label>
            <div className="grid grid-cols-2 rounded-full bg-bg-muted p-1">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPeriod(option)}
                  aria-pressed={period === option}
                  className={cn(
                    'tap-target rounded-full text-sm font-medium transition-colors',
                    period === option
                      ? 'bg-primary-500 text-primary-foreground'
                      : 'text-text-muted',
                  )}
                >
                  {option === 'DAILY' ? STRINGS.budgets.periodDaily : STRINGS.budgets.periodMonthly}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="budget-amount">{STRINGS.budgets.amountLabel}</Label>
            <Input
              id="budget-amount"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              placeholder={STRINGS.budgets.amountPlaceholder}
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={amountInput.trim() !== '' && parsedAmount == null}
            />
            {amountInput.trim() !== '' && parsedAmount != null ? (
              <p className="text-xs text-muted-foreground">= {formatRupiah(parsedAmount)}</p>
            ) : null}
          </fieldset>

          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="budget-description">{STRINGS.budgets.descriptionLabel}</Label>
            <Input
              id="budget-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={STRINGS.budgets.descriptionPlaceholder}
              maxLength={200}
            />
          </fieldset>

          <Button type="submit" fullWidth disabled={saveMutation.isPending}>
            {saveMutation.isPending ? STRINGS.budgets.saving : STRINGS.budgets.save}
          </Button>

          {existing ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => deleteMutation.mutate(category.id as string)}
              disabled={deleteMutation.isPending}
            >
              {STRINGS.budgets.remove}
            </Button>
          ) : null}
        </form>
      </div>
    </div>
  )
}
