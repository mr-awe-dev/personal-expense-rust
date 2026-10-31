import { useMemo, useState } from 'react'
import { ArchiveRestore, Archive, Coins, Pencil, Trash2, Plus } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  create as createCategory,
  update1 as updateCategory,
  delete2 as deleteCategory,
  useList1,
  useList4,
  getList1QueryKey,
  getList4QueryKey,
} from '~/api/generated/pet'
import type { Budget, Category } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { PageShell } from '~/components/layout/page'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { SkeletonCard } from '~/components/ui/skeleton'
import { Input } from '~/components/ui/input'
import BudgetDialog from '~/features/budgets/budget-dialog'
import { STRINGS } from '~/lib/strings'
import { cn } from '~/lib/cn'
import { formatRupiah } from '~/lib/format'
import { useToast } from '~/components/toast'

type TxType = 'EXPENSE' | 'INCOME'

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const categories = useList1({ includeArchived: true })
  const budgets = useList4()
  const [budgetFor, setBudgetFor] = useState<Category | null>(null)

  const budgetByCategory = useMemo(() => {
    const map = new Map<string, Budget>()
    for (const budget of budgets.data ?? []) {
      map.set(budget.categoryId as string, budget)
    }
    return map
  }, [budgets.data])

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getList1QueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList4QueryKey() })
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/today'] })
  }

  const createMutation = useMutation({
    mutationFn: (data: { type: TxType; name: string }) => createCategory(data),
    onSuccess: () => {
      show(STRINGS.categories.created, { variant: 'success' })
      invalidate()
    },
    onError: (error) => {
      show(errorText(error), { variant: 'error' })
    },
  })
  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateCategory(id, { name }),
    onSuccess: () => {
      show(STRINGS.categories.renamed, { variant: 'success' })
      invalidate()
    },
    onError: (error) => {
      show(errorText(error), { variant: 'error' })
    },
  })
  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      updateCategory(id, { archived }),
    onSuccess: (_category, { archived }) => {
      show(archived ? STRINGS.categories.archived : STRINGS.categories.unarchived, {
        variant: 'success',
      })
      invalidate()
    },
    onError: (error) => {
      show(errorText(error), { variant: 'error' })
    },
  })
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    onSuccess: () => {
      show(STRINGS.categories.deleted, { variant: 'success' })
      invalidate()
    },
    onError: (error) => {
      show(
        error instanceof ApiError && error.status === 409
          ? STRINGS.categories.deleteInUse
          : errorText(error),
        { variant: 'error' },
      )
    },
  })

  if (categories.isPending) {
    return (
      <PageShell title={STRINGS.categories.title} description={STRINGS.categories.description}>
        <div className="flex flex-col gap-4" aria-busy="true" aria-label={STRINGS.common.loading}>
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </PageShell>
    )
  }
  if (categories.isError) {
    return (
      <PageShell title={STRINGS.categories.title} description={STRINGS.categories.description}>
        <ErrorState
          message={errorText(categories.error)}
          error={categories.error}
          onRetry={() => void categories.refetch()}
        />
      </PageShell>
    )
  }

  const all = categories.data ?? []
  const expenses = all.filter((category) => category.type === 'EXPENSE')
  const incomes = all.filter((category) => category.type === 'INCOME')

  const busy =
    createMutation.isPending ||
    renameMutation.isPending ||
    archiveMutation.isPending ||
    deleteMutation.isPending

  return (
    <PageShell title={STRINGS.categories.title} description={STRINGS.categories.description}>
      <CategorySection
        title={STRINGS.categories.expenseTitle}
        type="EXPENSE"
        items={expenses}
        emptyMessage={STRINGS.categories.emptyExpense}
        busy={busy}
        budgets={budgetByCategory}
        onCreate={(name) => createMutation.mutate({ type: 'EXPENSE', name })}
        onRename={(id, name) => renameMutation.mutate({ id, name })}
        onArchive={(id, archived) => archiveMutation.mutate({ id, archived })}
        onDelete={(id) => deleteMutation.mutate(id)}
        onOpenBudget={(category) => setBudgetFor(category)}
      />
      <CategorySection
        title={STRINGS.categories.incomeTitle}
        type="INCOME"
        items={incomes}
        emptyMessage={STRINGS.categories.emptyIncome}
        busy={busy}
        onCreate={(name) => createMutation.mutate({ type: 'INCOME', name })}
        onRename={(id, name) => renameMutation.mutate({ id, name })}
        onArchive={(id, archived) => archiveMutation.mutate({ id, archived })}
        onDelete={(id) => deleteMutation.mutate(id)}
      />
      {budgetFor ? (
        <BudgetDialog
          key={budgetFor.id}
          category={budgetFor}
          existing={budgetByCategory.get(budgetFor.id as string) ?? null}
          onClose={() => setBudgetFor(null)}
        />
      ) : null}
    </PageShell>
  )
}

type SectionProps = {
  title: string
  type: TxType
  items: Category[]
  emptyMessage: string
  busy: boolean
  budgets?: Map<string, Budget>
  onCreate: (name: string) => void
  onRename: (id: string, name: string) => void
  onArchive: (id: string, archived: boolean) => void
  onDelete: (id: string) => void
  onOpenBudget?: (category: Category) => void
}

function CategorySection(props: SectionProps) {
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  const submitCreate = () => {
    const trimmed = name.trim()
    if (trimmed.length === 0) return
    props.onCreate(trimmed)
    setName('')
  }

  const submitRename = (id: string) => {
    const trimmed = editingName.trim()
    if (trimmed.length === 0) return
    props.onRename(id, trimmed)
    setEditingId(null)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{props.title}</CardTitle>
        <InlineCreate
          value={name}
          onChange={setName}
          onAdd={submitCreate}
          label={
            props.type === 'INCOME'
              ? STRINGS.categories.incomePlaceholder
              : STRINGS.categories.expensePlaceholder
          }
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {props.items.length === 0 ? <EmptyState message={props.emptyMessage} /> : null}
        {props.items.map((category) => {
          if (category.archived !== true) {
            return (
              <div
                key={category.id}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-2"
              >
                {editingId === category.id ? (
                  <form
                    className="flex flex-1 items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      submitRename(category.id as string)
                    }}
                  >
                    <Input
                      value={editingName}
                      onChange={(event) => setEditingName(event.target.value)}
                      maxLength={50}
                    />
                    <Button size="sm" type="submit">
                      {STRINGS.categories.save}
                    </Button>
                    <Button
                      size="sm"
                      type="button"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                    >
                      {STRINGS.categories.cancel}
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{category.name}</span>
                      {props.type === 'EXPENSE' ? (
                        <button
                          type="button"
                          onClick={() => props.onOpenBudget?.(category)}
                          aria-label={
                            props.budgets?.has(category.id as string)
                              ? STRINGS.budgets.edit
                              : STRINGS.budgets.set
                          }
                          className={cn(
                            'tap-target mt-1 flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                            props.budgets?.has(category.id as string)
                              ? 'bg-primary-100 text-primary-500'
                              : 'bg-bg-muted text-text-muted',
                          )}
                        >
                          <Coins aria-hidden className="size-3 shrink-0" />
                          {props.budgets?.has(category.id as string) ? (
                            <span className="truncate">
                              <BudgetChipLabel budget={props.budgets.get(category.id as string) as Budget} />
                            </span>
                          ) : (
                            STRINGS.budgets.chip
                          )}
                        </button>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.categories.rename}
                        onClick={() => {
                          setEditingId(category.id as string)
                          setEditingName(category.name ?? '')
                        }}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.categories.archive}
                        disabled={props.busy}
                        onClick={() => props.onArchive(category.id as string, true)}
                      >
                        <Archive aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.categories.delete}
                        disabled={props.busy}
                        onClick={() => props.onDelete(category.id as string)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </span>
                  </>
                )}
              </div>
            )
          }
          return (
            <div
              key={category.id}
              className="flex items-center justify-between gap-3 rounded-[var(--r-md)] bg-bg-muted px-2 py-2"
            >
              <span className="truncate text-sm text-text-muted line-through">
                {category.name}
              </span>
              <span className="flex items-center gap-1">
                <span className="whitespace-nowrap text-xs text-text-muted">
                  {STRINGS.categories.archivedBadge}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={STRINGS.categories.unarchive}
                  disabled={props.busy}
                  onClick={() => props.onArchive(category.id as string, false)}
                >
                  <ArchiveRestore aria-hidden />
                </Button>
              </span>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

function BudgetChipLabel({ budget }: { budget: Budget }) {
  const period =
    budget.period === 'MONTHLY' ? STRINGS.budgets.periodMonthly : STRINGS.budgets.periodDaily
  return (
    <span>
      {formatRupiah(budget.amount ?? 0)} · {period}
    </span>
  )
}

function InlineCreate({
  value,
  onChange,
  onAdd,
  label,
}: {
  value: string
  onChange: (value: string) => void
  onAdd: () => void
  label: string
}) {
  return (
    <form
      className="mt-2 flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        onAdd()
      }}
    >
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        maxLength={50}
      />
      <Button type="submit" disabled={value.trim().length === 0}>
        <Plus aria-hidden />
        {STRINGS.categories.add}
      </Button>
    </form>
  )
}
