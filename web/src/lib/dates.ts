const ISO_RE = /^\d{4}-\d{2}-\d{2}$/

/** Tanggal (YYYY-MM-DD) pada zona waktu tertentu, mengikuti aturan §10.9. */
export function zonedISODate(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const lookup = (type: string) => parts.find((part) => part.type === type)?.value ?? '01'
  return `${lookup('year')}-${lookup('month')}-${lookup('day')}`
}

function toUtcDate(iso: string): Date {
  const year = Number(iso.slice(0, 4))
  const month = Number(iso.slice(5, 7))
  const day = Number(iso.slice(8, 10))
  return new Date(Date.UTC(year, month - 1, day))
}

function fromUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function isValidISODate(value: string): boolean {
  if (!ISO_RE.test(value)) return false
  const date = toUtcDate(value)
  return !Number.isNaN(date.getTime()) && fromUtcDate(date) === value
}

export function addDays(iso: string, days: number): string {
  const date = toUtcDate(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return fromUtcDate(date)
}

/** Awal minggu (Senin) dari tanggal ISO. */
export function startOfWeekMonday(iso: string): string {
  const date = toUtcDate(iso)
  const weekday = date.getUTCDay() // 0 Minggu … 6 Sabtu
  const offset = weekday === 0 ? -6 : 1 - weekday
  return addDays(iso, offset)
}
