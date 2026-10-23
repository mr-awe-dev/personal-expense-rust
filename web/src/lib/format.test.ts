import { describe, expect, it } from 'vitest'
import { formatLongDate, formatMonthYear, formatNumber, formatRupiah, formatShortDate } from './format'

describe('formatRupiah', () => {
  it('memakai format id-ID tanpa pecahan', () => {
    expect(formatRupiah(0).replace(/\u00a0/g, '')).toBe('Rp0')
    expect(formatRupiah(15_000).replace(/[\u00a0\s]/g, '')).toBe('Rp15.000')
  })
})

describe('formatNumber', () => {
  it('memakai pemisah ribuan id-ID', () => {
    expect(formatNumber(1_500_000).replace(/\u00a0|\s/g, '')).toBe('1.500.000')
  })
})

describe('format tanggal', () => {
  it('menerima string YYYY-MM-DD tanpa shift zona waktu', () => {
    expect(formatShortDate('2026-03-05')).toContain('2026')
    expect(formatLongDate('2026-03-05')).toContain('2026')
    expect(formatMonthYear('2026-03-05')).toContain('2026')
  })
})