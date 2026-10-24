import { describe, expect, it } from 'vitest'
import type { SummaryResponse } from '~/api/generated/model'
import {
  deriveInsight,
  deriveSuggestions,
  insightDetail,
  insightHeadline,
} from '~/features/insights/rules'

const current: SummaryResponse = {
  kpi: { totalIncome: 48_000_000, totalExpense: 10_800_000, net: 37_200_000, savingsRate: 78 },
  expenseByCategory: [
    { categoryId: 'c1', categoryName: 'Food', amount: 2_400_000, share: 40 },
    { categoryId: 'c2', categoryName: 'Credit', amount: 3_200_000, share: 32 },
  ],
  budgetVsActual: [
    {
      categoryId: 'c1',
      categoryName: 'Food',
      period: 'MONTHLY',
      budgetAmount: 2_000_000,
      spent: 2_400_000,
      remaining: -400_000,
    },
  ],
}

const previous: SummaryResponse = {
  expenseByCategory: [
    { categoryId: 'c1', categoryName: 'Food', amount: 1_200_000, share: 30 },
    { categoryId: 'c2', categoryName: 'Credit', amount: 2_800_000, share: 40 },
  ],
}

describe('deriveInsight', () => {
  it('memilih kenaikan delta terbesar (Food +100%)', () => {
    expect(deriveInsight(current, previous)).toEqual({ kind: 'rise', category: 'Food', pct: 100 })
  })
  it('mendeteksi penurunan', () => {
    const flipped: SummaryResponse = {
      expenseByCategory: [{ categoryId: 'c1', categoryName: 'Food', amount: 600_000, share: 20 }],
    }
    const prev: SummaryResponse = {
      expenseByCategory: [{ categoryId: 'c1', categoryName: 'Food', amount: 1_200_000, share: 40 }],
    }
    expect(deriveInsight(flipped, prev)).toEqual({ kind: 'fall', category: 'Food', pct: 50 })
  })
  it('tanpa data pembanding → none', () => {
    expect(deriveInsight(current, undefined)).toEqual({ kind: 'none' })
    expect(deriveInsight(undefined, undefined)).toEqual({ kind: 'none' })
  })
  it('headline rise menyebut kategori dan persen', () => {
    expect(insightHeadline({ kind: 'rise', category: 'Food', pct: 100 })).toContain('Food')
    expect(insightHeadline({ kind: 'rise', category: 'Food', pct: 100 })).toContain('100%')
  })
})

describe('insightDetail', () => {
  it('menjumlahkan overspend budget', () => {
    const detail = insightDetail(current, { kind: 'rise', category: 'Food', pct: 100 })
    expect(detail).toContain('1')
    expect(detail.toLowerCase()).toContain('hemat')
  })
})

describe('deriveSuggestions', () => {
  it('maksimal 4 baris, berisi over-budget dan kenaikan insight', () => {
    const out = deriveSuggestions(current, previous, true)
    expect(out.length).toBeLessThanOrEqual(4)
    expect(out.some((s) => s.id.startsWith('over-'))).toBe(true)
    expect(out.some((s) => s.id === 'rise')).toBe(true)
  })
  it('tanpa batas harian → saran atur batas', () => {
    const out = deriveSuggestions(undefined, undefined, false)
    expect(out.some((s) => s.id === 'limit')).toBe(true)
  })
  it('tanpa data → fallback record', () => {
    const out = deriveSuggestions(undefined, undefined, true)
    expect(out.some((s) => s.id === 'empty')).toBe(true)
  })
})
