import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, ChevronDown, CircleDollarSign, Sparkles } from 'lucide-react'
import { useMe, useSummary, useTable } from '~/api/generated/pet'
import type {
  BudgetActualRow,
  CategoryShare,
  SummaryResponse,
  SummaryTableResponse,
} from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { IconCircle } from '~/components/ui/icon-circle'
import { IconButton } from '~/components/ui/icon-button'
import { EmptyState, ErrorState } from '~/components/ui/states'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { PillButton } from '~/components/ui/pill'
import { TickProgress } from '~/components/ui/tick-progress'
import { SpendingAreaChart } from '~/components/charts/spending-area-chart'
import { Donut, TrendChart, type Segment } from '~/features/summary/charts'
import { segmentColor, toneForIndex } from '~/features/summary/palette'
import { cn } from '~/lib/cn'
import { greetingPart } from '~/lib/dates'
import {
  formatMonthYear,
  formatRupiah,
  formatRupiahCompact,
  formatShortDate,
  formatSignedPercent,
} from '~/lib/format'
import { normalizeSeries } from '~/lib/series'
import { categoryIcon, initialsOf } from '~/lib/category-icon'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'

import type { PeriodKey } from '~/lib/periods'
import { previousRange, resolveRange } from '~/lib/periods'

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
  useThemeColor('#0DB1E8')
  const meQuery = useMe()
  const timezone = meQuery.data?.timezone ?? 'Asia/Jakarta'
  const dailyLimit = meQuery.data?.dailyLimit
  const [period, setPeriod] = useState<PeriodKey>('MONTH')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)

  const range = useMemo(
    () => resolveRange(period, timezone, customFrom, customTo),
    [period, timezone, customFrom, customTo],
  )
  const prev = useMemo(() => previousRange(range), [range])

  const summaryQuery = useSummary({ from: range.from || undefined, to: range.to || undefined })
  const prevQuery = useSummary(
    { from: prev.from || undefined, to: prev.to || undefined },
    { query: { enabled: Boolean(prev.from && prev.to) } },
  )
  const tableQuery = useTable({ from: range.from || undefined, to: range.to || undefined })

  const summary = summaryQuery.data
  const kpi = summary?.kpi
  const balance = kpi?.net ?? 0
  const prevKpi = prevQuery.data?.kpi
  const prevBalance = prevKpi?.net
  const balanceChange =
    prevBalance != null && prevBalance !== 0 ? (balance - prevBalance) / Math.abs(prevBalance) : null
  const expenseChange =
    prevKpi?.totalExpense != null && prevKpi.totalExpense !== 0
      ? ((kpi?.totalExpense ?? 0) - prevKpi.totalExpense) / Math.abs(prevKpi.totalExpense)
      : null

  const pillLabel = useMemo(() => {
    if (period === 'MONTH' && range.to) return formatMonthYear(range.to).split(' ')[0]
    const found = PERIODS.find((option) => option.key === period)
    return found?.label ?? STRINGS.summary.periodMonth
  }, [period, range.to])

  const shares = summary?.expenseByCategory ?? []
  const chartPoints = useMemo(
    () => normalizeSeries((summary?.trend ?? []).map((point) => point.expense ?? 0)),
    [summary?.trend],
  )

  const displayName = meQuery.data?.displayName ?? meQuery.data?.email ?? ''

  return (
    <div className="relative bg-bg-app">
      <div aria-hidden className="hero-gradient absolute inset-x-0 top-0 h-[360px]" />

      <div className="relative">
        {/* §6.1.1 Header — pt safe+22, tinggi 50 */}
        <header className="flex items-center justify-between gap-2 px-[var(--page-x)] pt-[calc(env(safe-area-inset-top)+22px)]">
          <h1 className="sr-only">{STRINGS.summary.title}</h1>
          <p className="min-w-0 truncate text-page-title font-medium text-white">
            {displayName || STRINGS.app.name}
          </p>
          <div className="flex items-center gap-2">
            <IconButton asChild label={STRINGS.nav.insights} tone="onHero" data-qa="header-icon">
              <Link to="/insights">
                <Sparkles aria-hidden strokeWidth={1.75} className="size-6" />
              </Link>
            </IconButton>
            <Link
              to="/pengaturan"
              data-qa="header-avatar"
              aria-label={STRINGS.nav.settings}
              className="grid size-[50px] shrink-0 place-items-center rounded-full border-2 border-white bg-primary-400 text-base font-semibold text-white shadow-card transition duration-100 active:scale-[.98] active:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {initialsOf(meQuery.data?.displayName, meQuery.data?.email)}
            </Link>
          </div>
        </header>

        {/* §6.1.2 Sapaan — header → 28 → display(38) → 4 → sub(22) → 24 → Balance */}
        <div className="px-[var(--page-x)] pt-7">
          <p className="text-display text-white">{STRINGS.greeting[greetingPart()]},</p>
          <p className="mt-1 text-hero-sub text-white/85">
            {STRINGS.dashboard.subtitle}
          </p>
        </div>

        {/* §5 md: 2 kolom — kiri balance+income/expense, kanan spending overview */}
        <div className="px-[var(--page-x)] md:grid md:grid-cols-[1.05fr_0.95fr] md:items-start md:gap-6">
          <div>
        {/* §6.1.3 Kartu Total Balance — tinggi 240, padding 16 */}
        <div className="mt-6 md:mt-0">
          <Card
            radius="xl"
            shadow="card"
            data-qa="balance-card"
            className="relative h-[240px] overflow-hidden p-4 md:h-[290px] lg:h-[330px]"
          >
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="text-label text-text-muted">{STRINGS.dashboard.balanceLabel}</span>
              <PillButton
                tone="pink"
                data-qa="period-pill"
                aria-label={STRINGS.dashboard.openPeriod}
                onClick={() => setSheetOpen(true)}
                iconRight={<ChevronDown aria-hidden className="size-3.5" />}
              >
                {pillLabel}
                {expenseChange != null ? ` ${formatSignedPercent(expenseChange)}` : null}
              </PillButton>
            </div>
            <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
              <p
                aria-label={STRINGS.dashboard.balanceAria}
                className="min-w-0 truncate text-value-xl font-bold tabular-nums text-text-strong"
              >
                {formatRupiah(balance)}
              </p>
              {balanceChange != null ? (
                <Badge tone={balanceChange < 0 ? 'red' : 'green'} data-qa="balance-badge">
                  {formatSignedPercent(balanceChange)}
                </Badge>
              ) : null}
            </div>
            {chartPoints.length >= 2 ? (
              <div className="absolute inset-x-2 bottom-4 h-[170px] md:h-[220px] lg:h-[260px]">
                <SpendingAreaChart points={chartPoints} ariaLabel={STRINGS.dashboard.chartAria} />
              </div>
            ) : null}
            <span className="absolute left-4 top-[142px] z-10 text-label text-text-muted md:top-[192px] lg:top-[232px]">
              {STRINGS.dashboard.spendingLabel}
            </span>
          </Card>
        </div>

        {/* §6.1.4 Income & Expense — grid 2 kolom gap 12, tinggi 131 */}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <MetricCard
            label={STRINGS.dashboard.incomeLabel}
            value={formatRupiahCompact(kpi?.totalIncome ?? 0)}
            fullValue={formatRupiah(kpi?.totalIncome ?? 0)}
            to="/transaksi?type=INCOME"
            ariaLabel={STRINGS.dashboard.incomeDetails}
          />
          <MetricCard
            label={STRINGS.dashboard.expenseLabel}
            value={formatRupiahCompact(kpi?.totalExpense ?? 0)}
            fullValue={formatRupiah(kpi?.totalExpense ?? 0)}
            to="/transaksi?type=EXPENSE"
            ariaLabel={STRINGS.dashboard.expenseDetails}
          />
        </div>
          </div>

        {/* §6.1.5 Spending Overview — judul(26) → 16 → baris 72 gap 8 */}
        <section className="mt-7 md:mt-0" aria-labelledby="spending-overview-title">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="spending-overview-title" className="text-section font-medium text-text-strong">
              {STRINGS.dashboard.spendingOverview}
            </h2>
            {kpi?.savingsRate != null ? (
              <span className="text-caption tabular-nums text-text-muted">
                {STRINGS.summary.kpiSavingsRate} {kpi.savingsRate}
                {STRINGS.summary.savingsRateSuffix}
              </span>
            ) : null}
          </div>
          {shares.length === 0 ? (
            <EmptyState message={STRINGS.summary.chartEmpty} className="mt-4" />
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {shares.map((share, index) => (
                <SpendingRow key={`${share.categoryId ?? 'none'}-${index}`} share={share} index={index} />
              ))}
            </ul>
          )}
        </section>
        </div>
      </div>

      {/* Sisa fitur spec v5 §5.6 — bahasa visual sama */}
      <div className="relative mx-auto flex w-full max-w-[640px] flex-col gap-4 px-[var(--page-x)] pb-6 pt-7 sm:px-6">
        <OfflineNotice summaryQuery={summaryQuery} />

        {summaryQuery.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <div className="skeleton h-[240px] rounded-[var(--r-xl)]" />
            <div className="grid grid-cols-2 gap-3">
              <div className="skeleton h-[131px] rounded-[var(--r-lg)]" />
              <div className="skeleton h-[131px] rounded-[var(--r-lg)]" />
            </div>
          </div>
        ) : summaryQuery.isError ? (
          <ErrorState
            message={errorText(summaryQuery.error)}
            error={summaryQuery.error}
            onRetry={() => void summaryQuery.refetch()}
          />
        ) : (
          <>
            <ShareCard
              title={STRINGS.summary.incomeBySourceTitle}
              shares={summary?.incomeBySource ?? []}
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
          </>
        )}
      </div>

      {sheetOpen ? (
        <PeriodSheet
          period={period}
          customFrom={customFrom}
          customTo={customTo}
          onSelect={(key) => setPeriod(key)}
          onCustom={(from, to) => {
            setCustomFrom(from)
            setCustomTo(to)
            setPeriod('CUSTOM')
          }}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}
    </div>
  )
}

function OfflineNotice({ summaryQuery }: { summaryQuery: { dataUpdatedAt: number } }) {
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  if (!offline || summaryQuery.dataUpdatedAt === 0) return null
  const time = new Date(summaryQuery.dataUpdatedAt).toLocaleString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short',
  })
  return (
    <p className="rounded-[var(--r-md)] bg-bg-muted px-3 py-2 text-caption text-text-muted" role="status">
      {STRINGS.errors.cachedAt(time)}
    </p>
  )
}

function MetricCard({
  label,
  value,
  fullValue,
  to,
  ariaLabel,
}: {
  label: string
  value: string
  fullValue: string
  to: string
  ariaLabel: string
}) {
  return (
    <Card
      radius="lg"
      shadow="soft"
      data-qa="metric-card"
      className="flex h-[131px] flex-col justify-between p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-2.5">
          <IconCircle size={36} tone="neutral" icon={CircleDollarSign} />
          <span className="text-label text-text-muted">{label}</span>
        </span>
        <Link
          to={to}
          aria-label={ariaLabel}
          className="flex size-11 items-center justify-center rounded-full text-text-muted transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowUpRight aria-hidden strokeWidth={1.75} className="size-4" />
        </Link>
      </div>
      <p
        className={cn(
          'truncate font-bold tabular-nums text-text-strong',
          value.length > 8 ? 'text-card-title' : 'text-value-xl',
        )}
        title={fullValue}
      >
        {value}
      </p>
    </Card>
  )
}

function SpendingRow({ share, index }: { share: CategoryShare; index: number }) {
  const tone = toneForIndex(index)
  const Icon = categoryIcon(share.categoryName)
  const pct = share.share ?? 0
  return (
    <li
      data-qa="spending-row"
      className="grid h-[72px] grid-cols-[36px_84px_1fr_40px] items-center gap-2 rounded-[var(--r-md)] bg-bg-surface px-3.5 py-3 shadow-soft"
    >
      <IconCircle size={36} tone={tone} icon={Icon} />
      <span className="min-w-0 truncate text-row-title font-medium text-text-strong">
        {share.categoryName ?? STRINGS.dashboard.noCategory}
      </span>
      <TickProgress
        value={pct}
        height={30}
        color={`var(--${tone === 'blue' ? 'primary-500' : `${tone}-500`})`}
        label={`${share.categoryName ?? STRINGS.dashboard.noCategory}: ${pct}%`}
      />
      <span className="text-right text-percent font-medium tabular-nums text-text-strong">
        {pct}%
      </span>
    </li>
  )
}

function PeriodSheet({
  period,
  customFrom,
  customTo,
  onSelect,
  onCustom,
  onClose,
}: {
  period: PeriodKey
  customFrom: string
  customTo: string
  onSelect: (key: PeriodKey) => void
  onCustom: (from: string, to: string) => void
  onClose: () => void
}) {
  const [from, setFrom] = useState(customFrom)
  const [to, setTo] = useState(customTo)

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6"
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
        aria-label={STRINGS.dashboard.periodSheetTitle}
        className="w-full max-w-md rounded-t-[var(--r-xl)] bg-bg-surface p-4 shadow-card md:rounded-[var(--r-xl)]"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">
            {STRINGS.dashboard.periodSheetTitle}
          </h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <ChevronDown aria-hidden className="size-5 rotate-180" />
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          {PERIODS.map((option) =>
            option.key === 'CUSTOM' ? (
              <div key={option.key} className="flex flex-col gap-2 rounded-[var(--r-md)] bg-bg-muted p-3">
                <span className="text-row-title font-medium text-text-strong">{option.label}</span>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label htmlFor="dash-from">{STRINGS.summary.customFrom}</Label>
                    <Input
                      id="dash-from"
                      type="date"
                      value={from}
                      onChange={(event) => setFrom(event.target.value)}
                    />
                  </div>
                  <div className="flex-1">
                    <Label htmlFor="dash-to">{STRINGS.summary.customTo}</Label>
                    <Input
                      id="dash-to"
                      type="date"
                      value={to}
                      onChange={(event) => setTo(event.target.value)}
                    />
                  </div>
                </div>
                <Button
                  size="inline"
                  disabled={!from || !to}
                  onClick={() => {
                    onCustom(from, to)
                    onClose()
                  }}
                >
                  {STRINGS.dashboard.periodDone}
                </Button>
              </div>
            ) : (
              <button
                key={option.key}
                type="button"
                aria-pressed={period === option.key}
                onClick={() => {
                  onSelect(option.key)
                  onClose()
                }}
                className={cn(
                  'tap-target flex items-center justify-between rounded-[var(--r-md)] px-4 text-row-title font-medium transition-colors',
                  period === option.key
                    ? 'bg-primary-500 text-primary-foreground'
                    : 'bg-bg-muted text-text-strong',
                )}
              >
                {option.label}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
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
    <Card radius="lg">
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
                      <span className="ml-2 text-xs text-text-muted">
                        {STRINGS.categories.archivedBadge}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {formatRupiah(share.amount ?? 0)}
                  <span className="text-text-muted">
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
    <Card radius="lg">
      <CardHeader>
        <CardTitle>{STRINGS.summary.budgetTitle}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {rows.length === 0 ? (
          <EmptyState message={STRINGS.summary.budgetEmpty} />
        ) : (
          rows.map((row) => <BudgetActualItem key={row.categoryId ?? row.categoryName ?? 'unknown'} row={row} />)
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
    <div className="flex flex-col gap-1 rounded-[var(--r-md)] px-2 py-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">
          {row.categoryName ?? STRINGS.summary.noCategory}
          <span className="ml-2 text-xs text-text-muted">
            {row.period === 'MONTHLY' ? STRINGS.summary.budgetMonthly : STRINGS.summary.budgetDaily}
          </span>
        </span>
        <span
          className={cn('shrink-0 tabular-nums', remaining < 0 ? 'text-red-500' : 'text-mint-500')}
        >
          {formatRupiah(remaining)}
        </span>
      </div>
      <TickProgress
        value={ratio * 100}
        height={14}
        color={remaining < 0 ? 'var(--red-500)' : 'var(--primary-500)'}
        label={`${row.categoryName ?? STRINGS.summary.noCategory}: ${formatRupiah(spent)} / ${formatRupiah(budget)}`}
      />
      <p className="text-xs text-text-muted tabular-nums">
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
    <Card radius="lg">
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
          <p className="text-xs text-text-muted">{STRINGS.summary.trendLimitHint}</p>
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
    <Card radius="lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>{STRINGS.summary.tableTitle}</span>
          <span className="text-xs font-normal text-text-muted tabular-nums">
            {table.data?.from ? `${formatShortDate(table.data.from)}` : ''} –{' '}
            {table.data?.to ? formatShortDate(table.data.to) : ''}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {table.isPending ? (
          <p className="text-sm text-text-muted">{STRINGS.common.loading}</p>
        ) : table.isError ? (
          <ErrorState
            message={errorText(table.error)}
            error={table.error}
            onRetry={table.refetch}
          />
        ) : groups.length === 0 ? (
          <EmptyState message={STRINGS.summary.chartEmpty} />
        ) : (
          <>
            {groups.map((group, index) => (
              <details
                key={`${group.categoryId ?? 'none'}-${index}`}
                className="rounded-[var(--r-md)] bg-bg-muted px-3 py-2"
              >
                <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate font-medium">
                    {group.categoryName ?? STRINGS.summary.noCategory}
                    <span className="ml-2 text-xs font-normal text-text-muted">
                      {group.type === 'INCOME' ? STRINGS.transactions.income : STRINGS.transactions.expense}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                    {group.budgetAmount != null ? (
                      <span className="rounded-full bg-bg-surface px-1.5 py-0.5 text-text-muted">
                        {STRINGS.summary.groupBudgetChip(formatRupiah(group.budgetAmount))}
                      </span>
                    ) : null}
                    {group.difference != null ? (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5',
                          group.difference < 0 ? 'bg-red-100 text-red-500' : 'bg-mint-100 text-mint-500',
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
                    <li className="px-1 py-1 text-text-muted">{STRINGS.summary.chartEmpty}</li>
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
                            row.type === 'INCOME' ? 'text-mint-500' : null,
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
              <p className="text-xs text-text-muted">{STRINGS.summary.tableTruncated}</p>
            ) : null}
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-[var(--r-md)] bg-bg-muted px-3 py-2 text-sm">
              <span className="font-semibold">{STRINGS.summary.totalsLabel}</span>
              <span className="tabular-nums">
                {STRINGS.transactions.totalIncome}: {formatRupiah(totals?.income ?? 0)}
              </span>
              <span className="tabular-nums">
                {STRINGS.transactions.totalExpense}: {formatRupiah(totals?.expense ?? 0)}
              </span>
              <span
                className={cn('tabular-nums', (totals?.net ?? 0) < 0 ? 'text-red-500' : 'text-mint-500')}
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
