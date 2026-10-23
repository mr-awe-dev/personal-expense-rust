const NUMBER_FORMAT = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const COMPACT_NUMBER_FORMAT = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })

const LONG_DATE_FORMAT = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full' })

const MONTH_YEAR_FORMAT = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' })

export function formatRupiah(value: number): string {
  return NUMBER_FORMAT.format(value)
}

export function formatNumber(value: number): string {
  return COMPACT_NUMBER_FORMAT.format(value)
}

export function formatShortDate(value: string | Date): string {
  return SHORT_DATE_FORMAT.format(toDate(value))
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