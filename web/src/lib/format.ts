const NUMBER_FORMAT = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const COMPACT_NUMBER_FORMAT = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

const COMPACT_RUPIAH_FORMAT = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const MONTH_SHORT_FORMAT = new Intl.DateTimeFormat('id-ID', { month: 'short' })

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const LONG_DATE_FORMAT = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full' })

const MONTH_YEAR_FORMAT = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' })

export function formatRupiah(value: number): string {
  return NUMBER_FORMAT.format(value)
}

/** Versi ringkas untuk kartu kecil ("Rp15 jt"). */
export function formatRupiahCompact(value: number): string {
  return COMPACT_RUPIAH_FORMAT.format(value)
}

/** Persen bertanda: 0.19 → "+19%", -0.03 → "-3%". */
export function formatSignedPercent(ratio: number): string {
  const pct = Math.round(ratio * 100)
  return `${pct > 0 ? '+' : ''}${pct}%`
}

export function formatNumber(value: number): string {
  return COMPACT_NUMBER_FORMAT.format(value)
}

export function formatShortDate(value: string | Date): string {
  return SHORT_DATE_FORMAT.format(toDate(value))
}

/** Rentang ringkas untuk trigger filter: "18–24 Okt" / "18 Okt – 24 Nov" / dengan tahun bila beda. */
export function formatRangeShort(from: string, to: string): string {
  const f = toDate(from)
  const t = toDate(to)
  const fm = MONTH_SHORT_FORMAT.format(f)
  const tm = MONTH_SHORT_FORMAT.format(t)
  if (f.getFullYear() === t.getFullYear()) {
    if (f.getMonth() === t.getMonth()) return `${f.getDate()}–${t.getDate()} ${fm}`
    return `${f.getDate()} ${fm} – ${t.getDate()} ${tm}`
  }
  return `${f.getDate()} ${fm} ${f.getFullYear()} – ${t.getDate()} ${tm} ${t.getFullYear()}`
}

export function formatLongDate(value: string | Date): string {
  return LONG_DATE_FORMAT.format(toDate(value))
}

export function formatMonthYear(value: string | Date): string {
  return MONTH_YEAR_FORMAT.format(toDate(value))
}

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value
  const isoDateTime = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
  return new Date(isoDateTime)
}