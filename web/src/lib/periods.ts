import { addDays, startOfWeekMonday, zonedISODate } from '~/lib/dates'

export type Range = { from: string; to: string }

export type PeriodKey = 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate()
}

export function resolveRange(
  period: PeriodKey,
  timezone: string,
  customFrom: string,
  customTo: string,
): Range {
  const iso = zonedISODate(timezone)
  if (period === 'TODAY') return { from: iso, to: iso }
  if (period === 'WEEK') {
    const start = startOfWeekMonday(iso)
    return { from: start, to: addDays(start, 6) }
  }
  if (period === 'CUSTOM') {
    return { from: customFrom, to: customTo }
  }
  const year = Number(iso.slice(0, 4))
  const month = Number(iso.slice(5, 7))
  return { from: `${iso.slice(0, 7)}-01`, to: `${iso.slice(0, 7)}-${pad2(daysInMonth(year, month))}` }
}

export function previousRange(range: Range): Range {
  if (!range.from || !range.to) return { from: '', to: '' }
  const from = new Date(`${range.from}T00:00:00Z`)
  const to = new Date(`${range.to}T00:00:00Z`)
  const lenDays = Math.round((to.getTime() - from.getTime()) / 86400000) + 1
  const prevTo = addDays(range.from, -1)
  const prevFrom = addDays(prevTo, -(lenDays - 1))
  return { from: prevFrom, to: prevTo }
}
