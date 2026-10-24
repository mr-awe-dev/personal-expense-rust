import type { SummaryResponse } from '~/api/generated/model'
import { formatRupiah } from '~/lib/format'
import { STRINGS } from '~/lib/strings'

/** §10 — teks insight dari aturan lokal atas data nyata (bukan hardcode). */

export type Insight =
  | { kind: 'rise'; category: string; pct: number }
  | { kind: 'fall'; category: string; pct: number }
  | { kind: 'none' }

const MIN_PCT = 5

export function deriveInsight(
  current?: SummaryResponse,
  previous?: SummaryResponse,
): Insight {
  const shares = current?.expenseByCategory ?? []
  const prevAmounts = new Map(
    (previous?.expenseByCategory ?? []).map((share) => [
      share.categoryId ?? '__none__',
      share.amount ?? 0,
    ]),
  )
  let best: { name: string; delta: number; pct: number } | null = null
  for (const share of shares) {
    const prev = prevAmounts.get(share.categoryId ?? '__none__')
    const cur = share.amount ?? 0
    if (prev == null || prev <= 0 || cur <= 0) continue
    const delta = cur - prev
    const pct = Math.round((delta / prev) * 100)
    if (Math.abs(pct) < MIN_PCT) continue
    if (!best || Math.abs(delta) > Math.abs(best.delta)) {
      best = { name: share.categoryName ?? STRINGS.dashboard.noCategory, delta, pct }
    }
  }
  if (!best) return { kind: 'none' }
  return best.delta > 0
    ? { kind: 'rise', category: best.name, pct: best.pct }
    : { kind: 'fall', category: best.name, pct: Math.abs(best.pct) }
}

export function insightHeadline(insight: Insight): string {
  if (insight.kind === 'rise') return STRINGS.insights.headlineRise(insight.pct, insight.category)
  if (insight.kind === 'fall') return STRINGS.insights.headlineFall(insight.pct, insight.category)
  return STRINGS.insights.fallbackHeadline
}

export function insightDetail(
  current?: SummaryResponse,
  insight: Insight = { kind: 'none' },
): string {
  const over = (current?.budgetVsActual ?? []).filter((row) => (row.remaining ?? 0) < 0)
  if (over.length > 0) {
    const total = over.reduce((sum, row) => sum + Math.abs(row.remaining ?? 0), 0)
    return STRINGS.insights.detailSave(formatRupiah(total), over.length)
  }
  if (insight.kind !== 'none') return STRINGS.insights.detailGeneric
  return STRINGS.insights.fallbackDetail
}

export type SuggestionIcon = 'calendar' | 'bag' | 'bell' | 'receipt'

export interface Suggestion {
  id: string
  title: string
  subtitle: string
  tone: 'red' | 'purple' | 'mint' | 'blue'
  icon: SuggestionIcon
  to: string
}

export function deriveSuggestions(
  current?: SummaryResponse,
  previous?: SummaryResponse,
  hasDailyLimit = true,
): Suggestion[] {
  const out: Suggestion[] = []
  const budgets = current?.budgetVsActual ?? []

  const over = budgets
    .filter((row) => (row.remaining ?? 0) < 0)
    .sort((a, b) => (a.remaining ?? 0) - (b.remaining ?? 0))
  for (const row of over.slice(0, 2)) {
    out.push({
      id: `over-${row.categoryId ?? row.categoryName ?? 'unknown'}`,
      title: STRINGS.insights.suggestReduce(row.categoryName ?? STRINGS.summary.noCategory),
      subtitle: STRINGS.insights.savePerMonth(formatRupiah(Math.abs(row.remaining ?? 0))),
      tone: 'mint',
      icon: 'bell',
      to: '/kategori',
    })
  }

  const near = budgets.find((row) => {
    const budget = row.budgetAmount ?? 0
    const spent = row.spent ?? 0
    return budget > 0 && spent / budget >= 0.8 && (row.remaining ?? 0) >= 0
  })
  if (near) {
    out.push({
      id: `near-${near.categoryId ?? near.categoryName ?? 'unknown'}`,
      title: STRINGS.insights.suggestNearLimit(near.categoryName ?? STRINGS.summary.noCategory),
      subtitle: STRINGS.insights.budgetOf(formatRupiah(near.spent ?? 0), formatRupiah(near.budgetAmount ?? 0)),
      tone: 'purple',
      icon: 'bag',
      to: '/kategori',
    })
  }

  const insight = deriveInsight(current, previous)
  if (insight.kind === 'rise') {
    out.push({
      id: 'rise',
      title: STRINGS.insights.suggestPress(insight.category),
      subtitle: STRINGS.insights.vsPrevious(insight.pct),
      tone: 'red',
      icon: 'calendar',
      to: '/transaksi',
    })
  }

  if (!hasDailyLimit) {
    out.push({
      id: 'limit',
      title: STRINGS.insights.suggestLimit,
      subtitle: STRINGS.insights.suggestLimitSub,
      tone: 'blue',
      icon: 'receipt',
      to: '/',
    })
  }

  const top = (current?.expenseByCategory ?? [])[0]
  if (top && out.length < 4) {
    out.push({
      id: 'top',
      title: STRINGS.insights.suggestReview(top.categoryName ?? STRINGS.summary.noCategory),
      subtitle: STRINGS.insights.ofTotal(top.share ?? 0),
      tone: 'blue',
      icon: 'receipt',
      to: '/transaksi',
    })
  }

  if (out.length === 0) {
    out.push({
      id: 'empty',
      title: STRINGS.insights.suggestRecord,
      subtitle: STRINGS.insights.suggestRecordSub,
      tone: 'blue',
      icon: 'receipt',
      to: '/transaksi',
    })
  }

  return out.slice(0, 4)
}
