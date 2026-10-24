import { useMemo, useState, type ComponentType } from 'react'
import { useMe, useSummary, useTable } from '~/api/generated/pet'
import type {
  BudgetActualRow,
  CategoryShare,
  SummaryResponse,
  SummaryTableResponse,
} from '~/api/generated/model'
import { PiggyBank, Receipt, TrendingUp, Wallet } from 'lucide-react'
import { ApiError, NetworkError } from '~/api/mutator'
import { PageShell } from '~/components/layout/page'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { TickProgress } from '~/components/ui/tick-progress'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Donut, TrendChart, type Segment } from '~/features/summary/charts'
import { segmentColor } from '~/features/summary/palette'
import { cn } from '~/lib/cn'
import { addDays, startOfWeekMonday, zonedISODate } from '~/lib/dates'
import { formatRupiah, formatShortDate } from '~/lib/format'
import { STRINGS } from '~/lib/strings'

type PeriodKey = 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'TODAY', label: STRINGS.summary.periodToday },
  { key: 'WEEK', label: STRINGS.summary.periodWeek },
  { key: 'MONTH', label: STRINGS.summary.periodMonth },
  { key: 'CUSTOM', label: STRINGS.summary.periodCustom },
]

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

export default function SummaryPage() {
  const meQuery = useMe()
  const timezone = meQuery.data?.timezone ?? 'Asia/Jakarta'
  const dailyLimit = meQuery.data?.dailyLimit
  const [period, setPeriod] = useState<PeriodKey>('MONTH')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const params = useMemo<{ from?: string; to?: string }>(() => {
    const todayISO = zonedISODate(timezone)
    if (period === 'TODAY') return { from: todayISO, to: todayISO }
    if (period === 'WEEK') {
      const start = startOfWeekMonday(todayISO)
      return { from: start, to: addDays(start, 6) }
    }
    if (period === 'CUSTOM') {
      return { from: customFrom || undefined, to: customTo || undefined }
    }
    return {}
  }, [period, timezone, customFrom, customTo])

  const summaryQuery = useSummary(params)
  const tableQuery = useTable(params)
  const summary = summaryQuery.data

  return (
    <PageShell title={STRINGS.summary.title} description={STRINGS.summary.description}>
      <Card>
        <CardHeader>
          <CardTitle>{STRINGS.summary.periodLabel}</CardTitle>
          <div
            role="group"
            aria-label={STRINGS.summary.periodLabel}
            className="grid grid-cols-4 gap-1 rounded-lg border border-input p-1"
          >
            {PERIODS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setPeriod(option.key)}
                aria-pressed={period === option.key}
                className={cn(
                  'tap-target rounded-md px-1 text-sm font-medium transition-colors',
                  period === option.key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          {period === 'CUSTOM' ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-36 flex-1">
                <Label htmlFor="summary-from">{STRINGS.summary.customFrom}</Label>
                <Input
                  id="summary-from"
                  type="date"
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                />
              </div>
              <div className="min-w-36 flex-1">
                <Label htmlFor="summary-to">{STRINGS.summary.customTo}</Label>
                <Input
                  id="summary-to"
                  type="date"
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                />
              </div>
            </div>
          ) : null}
        </CardHeader>
      </Card>

      {summaryQuery.isPending ? (
        <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
      ) : summaryQuery.isError ? (
        <ErrorState
          message={errorText(summaryQuery.error)}
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiCard summary={summary} />
          <ShareCard
            title={STRINGS.summary.incomeBySourceTitle}
            shares={summary?.incomeBySource ?? []}
          />
          <ShareCard
            title={STRINGS.summary.expenseByCategoryTitle}
            shares={summary?.expenseByCategory ?? []}
          />
          <BudgetCard rows={summary?.budgetVsActual ?? []} />
          <TrendCard summary={summary} dailyLimit={dailyLimit} />
          <TableCard
            table={{
              data: tableQuery.data,
              isPending: tableQuery.isPending,
              isError: tableQuery.isError,
              error: tableQuery.error,
              refetch: () => void tableQuery.refetch(),
            }}
          />
        </div>
      )}
    </PageShell>
  )
}

type KpiCellProps = {
  icon: ComponentType<{ className?: string }>
  iconTint: string
  iconClass: string
  label: string
  value: string
  valueClass?: string
}

function KpiCard({ summary }: { summary: SummaryResponse | undefined }) {
  const kpi = summary?.kpi
  if (!kpi) return null
  const cells: KpiCellProps[] = [
    {
      icon: Wallet,
      iconTint: 'bg-success/10',
      iconClass: 'text-success',
      label: STRINGS.summary.kpiIncome,
      value: formatRupiah(kpi.totalIncome ?? 0),
    },
    {
      icon: Receipt,
      iconTint: 'bg-destructive/10',
      iconClass: 'text-destructive',
      label: STRINGS.summary.kpiExpense,
      value: formatRupiah(kpi.totalExpense ?? 0),
    },
    {
      icon: TrendingUp,
      iconTint: 'bg-primary/10',
      iconClass: 'text-primary',
      label: STRINGS.summary.kpiNet,
      value: formatRupiah(kpi.net ?? 0),
      valueClass: (kpi.net ?? 0) < 0 ? 'text-destructive' : 'text-success',
    },
    {
      icon: PiggyBank,
      iconTint: 'bg-accent',
      iconClass: 'text-accent-foreground',
      label: STRINGS.summary.kpiSavingsRate,
      value:
        kpi.savingsRate != null
          ? `${kpi.savingsRate}${STRINGS.summary.savingsRateSuffix}`
          : STRINGS.summary.noValue,
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {cells.map((cell) => (
        <KpiCell key={cell.label} {...cell} />
      ))}
    </div>
  )
}

function KpiCell({
  icon: Icon,
  iconTint,
  iconClass,
  label,
  value,
  valueClass,
}: KpiCellProps) {
  return (
    <Card className="shadow-card">
      <CardContent className="flex h-full min-h-28 flex-col justify-between gap-4 py-4">
        <div className="flex items-start justify-between gap-2">
          <span
            aria-hidden
            className={cn('grid size-10 shrink-0 place-items-center rounded-full', iconTint)}
          >
            <Icon className={cn('size-5', iconClass)} />
          </span>
          <span className="text-xs text-muted-foreground">{label}</span>
        </div>
        <p className={cn('min-h-8 text-2xl font-semibold tabular-nums', valueClass)}>{value}</p>
      </CardContent>
    </Card>
  )
}

function chartSegments(shares: CategoryShare[]): Segment[] {
  return shares.map((share) => ({
    label: share.categoryName ?? STRINGS.summary.noCategory,
    value: share.amount ?? 0,
  }))
}

function ShareCard({ title, shares }: { title: string; shares: CategoryShare[] }) {
  const total = shares.reduce((sum, share) => sum + (share.amount ?? 0), 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <Donut
          segments={chartSegments(shares)}
          emptyLabel={STRINGS.summary.chartEmpty}
          centerLabel={formatRupiah(total)}
          ariaLabel={title}
        />
        {shares.length === 0 ? (
          <EmptyState message={STRINGS.summary.chartEmpty} />
        ) : (
          <ul className="flex-1 self-stretch text-sm">
            {shares.map((share, index) => (
              <li
                key={`${share.categoryId ?? 'none'}-${index}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: segmentColor(index) }}
                  />
                  <span className="min-w-0 truncate">
                    {share.categoryName ?? STRINGS.summary.noCategory}
                    {share.categoryArchived ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {STRINGS.categories.archivedBadge}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {formatRupiah(share.amount ?? 0)}
                  <span className="text-muted-foreground">
                    {share.share ?? 0}
                    {STRINGS.summary.shareSuffix}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function BudgetCard({ rows }: { rows: BudgetActualRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{STRINGS.summary.budgetTitle}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {rows.length === 0 ? (
          <EmptyState message={STRINGS.summary.budgetEmpty} />
        ) : (
          rows.map((row) => (
            <BudgetActualItem
              key={row.categoryId ?? row.categoryName ?? 'unknown'}
              row={row}
            />
          ))
        )}
      </CardContent>
    </Card>
  )
}

function BudgetActualItem({ row }: { row: BudgetActualRow }) {
  const budget = row.budgetAmount ?? 0
  const spent = row.spent ?? 0
  const remaining = row.remaining ?? budget - spent
  const ratio = budget > 0 ? spent / budget : spent > 0 ? 1 : 0
  return (
    <div className="flex flex-col gap-1 rounded-lg px-2 py-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">
          {row.categoryName ?? STRINGS.summary.noCategory}
          <span className="ml-2 text-xs text-muted-foreground">
            {row.period === 'MONTHLY'
              ? STRINGS.summary.budgetMonthly
              : STRINGS.summary.budgetDaily}
          </span>
        </span>
        <span
          className={cn(
            'shrink-0 tabular-nums',
            remaining < 0 ? 'text-destructive' : 'text-success',
          )}
        >
          {formatRupiah(remaining)}
        </span>
      </div>
      <TickProgress
        value={ratio * 100}
        height={14}
        color={remaining < 0 ? 'var(--destructive)' : 'var(--primary)'}
        label={`${row.categoryName ?? STRINGS.summary.noCategory}: ${formatRupiah(spent)} / ${formatRupiah(budget)}`}
      />
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatRupiah(spent)} / {formatRupiah(budget)}
      </p>
    </div>
  )
}

function TrendCard({
  summary,
  dailyLimit,
}: {
  summary: SummaryResponse | undefined
  dailyLimit: number | null | undefined
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{STRINGS.summary.trendTitle}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <TrendChart
          points={(summary?.trend ?? []).map((point) => ({
            date: point.date ?? '',
            expense: point.expense ?? 0,
          }))}
          limit={dailyLimit ?? null}
          emptyLabel={STRINGS.summary.chartEmpty}
          ariaLabel={STRINGS.summary.trendChartAria}
        />
        {dailyLimit != null ? (
          <p className="text-xs text-muted-foreground">{STRINGS.summary.trendLimitHint}</p>
        ) : null}
      </CardContent>
    </Card>
  )
}

type TableQuery = {
  data: SummaryTableResponse | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => void
}

function TableCard({ table }: { table: TableQuery }) {
  const groups = table.data?.groups ?? []
  const totals = table.data?.totals
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{STRINGS.summary.tableTitle}</span>
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {table.data?.from ? `${formatShortDate(table.data.from)}` : ''} –{' '}
            {table.data?.to ? formatShortDate(table.data.to) : ''}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {table.isPending ? (
          <p className="text-sm text-muted-foreground">{STRINGS.common.loading}</p>
        ) : table.isError ? (
          <ErrorState message={errorText(table.error)} onRetry={table.refetch} />
        ) : groups.length === 0 ? (
          <EmptyState message={STRINGS.summary.chartEmpty} />
        ) : (
          <>
            {groups.map((group, index) => (
              <details
                key={`${group.categoryId ?? 'none'}-${index}`}
                className="rounded-lg border border-input px-3 py-2"
              >
                <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate font-medium">
                    {group.categoryName ?? STRINGS.summary.noCategory}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {group.type === 'INCOME'
                        ? STRINGS.transactions.income
                        : STRINGS.transactions.expense}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                    {group.budgetAmount != null ? (
                      <span className="rounded-full border border-border px-1.5 py-0.5 text-muted-foreground">
                        {STRINGS.summary.groupBudgetChip(formatRupiah(group.budgetAmount))}
                      </span>
                    ) : null}
                    {group.difference != null ? (
                      <span
                        className={cn(
                          'rounded-full border px-1.5 py-0.5',
                          group.difference < 0
                            ? 'border-destructive/40 text-destructive'
                            : 'border-success/40 text-success',
                        )}
                      >
                        {STRINGS.summary.groupDifferenceChip(formatRupiah(group.difference))}
                      </span>
                    ) : null}
                    <span className="font-medium">{formatRupiah(group.subtotal ?? 0)}</span>
                  </span>
                </summary>
                <ul className="mt-2 flex flex-col text-xs">
                  {(group.rows ?? []).length === 0 ? (
                    <li className="px-1 py-1 text-muted-foreground">
                      {STRINGS.summary.chartEmpty}
                    </li>
                  ) : (
                    (group.rows ?? []).map((row) => (
                      <li
                        key={row.id ?? `${row.date}-${row.description ?? ''}`}
                        className="flex items-center justify-between gap-2 border-t border-border/50 px-1 py-1.5"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {row.date ? formatShortDate(row.date) : STRINGS.summary.noValue}
                          {row.description ? ` · ${row.description}` : ''}
                        </span>
                        <span
                          className={cn(
                            'shrink-0 font-medium tabular-nums',
                            row.type === 'INCOME' ? 'text-success' : null,
                          )}
                        >
                          {formatRupiah(row.amount ?? 0)}
                        </span>
                      </li>
                    ))
                  )}
                </ul>
              </details>
            ))}
            {table.data?.truncated ? (
              <p className="text-xs text-muted-foreground">{STRINGS.summary.tableTruncated}</p>
            ) : null}
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-accent/40 px-3 py-2 text-sm">
              <span className="font-semibold">{STRINGS.summary.totalsLabel}</span>
              <span className="tabular-nums">
                {STRINGS.transactions.totalIncome}: {formatRupiah(totals?.income ?? 0)}
              </span>
              <span className="tabular-nums">
                {STRINGS.transactions.totalExpense}: {formatRupiah(totals?.expense ?? 0)}
              </span>
              <span
                className={cn(
                  'tabular-nums',
                  (totals?.net ?? 0) < 0 ? 'text-destructive' : 'text-success',
                )}
              >
                {STRINGS.transactions.totalNet}: {formatRupiah(totals?.net ?? 0)}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
