import { describe, expect, it } from 'vitest'
import { addDays, greetingPart, isValidISODate, startOfWeekMonday, zonedISODate } from './dates'

describe('zonedISODate', () => {
  it('returns the profile-timezone date, not UTC', () => {
    // 2026-10-24T16:00Z = 25 Oktober dini hari di WIB (UTC+7).
    const now = new Date('2026-10-24T16:00:00Z')
    expect(zonedISODate('Asia/Jakarta', now)).toBe('2026-10-24')
    expect(zonedISODate('Pacific/Auckland', now)).toBe('2026-10-25')
  })

  it('crosses the month boundary correctly', () => {
    const now = new Date('2026-10-31T14:00:00Z')
    expect(zonedISODate('Asia/Jakarta', now)).toBe('2026-10-31')
    expect(zonedISODate('Pacific/Auckland', now)).toBe('2026-11-01')
  })
})

describe('startOfWeekMonday', () => {
  it('returns Monday of the same ISO week', () => {
    // 2026-10-26 adalah Senin (UTC).
    expect(startOfWeekMonday('2026-10-26')).toBe('2026-10-26')
    expect(startOfWeekMonday('2026-10-28')).toBe('2026-10-26')
    expect(startOfWeekMonday('2026-11-01')).toBe('2026-10-26')
  })
})

describe('addDays', () => {
  it('wraps across month and year boundaries', () => {
    expect(addDays('2026-10-30', 3)).toBe('2026-11-02')
    expect(addDays('2026-12-30', 5)).toBe('2027-01-04')
    expect(addDays('2027-01-04', -5)).toBe('2026-12-30')
  })
})

describe('isValidISODate', () => {
  it('accepts only real YYYY-MM-DD dates', () => {
    expect(isValidISODate('2026-02-28')).toBe(true)
    expect(isValidISODate('2026-02-30')).toBe(false)
    expect(isValidISODate('2026-2-3')).toBe(false)
    expect(isValidISODate('bukan tanggal')).toBe(false)
  })
})

describe('greetingPart', () => {
  it('splits the day into Indonesian time parts', () => {
    expect(greetingPart(new Date(2026, 9, 24, 5))).toBe('pagi')
    expect(greetingPart(new Date(2026, 9, 24, 10))).toBe('pagi')
    expect(greetingPart(new Date(2026, 9, 24, 11))).toBe('siang')
    expect(greetingPart(new Date(2026, 9, 24, 14))).toBe('siang')
    expect(greetingPart(new Date(2026, 9, 24, 15))).toBe('sore')
    expect(greetingPart(new Date(2026, 9, 24, 18))).toBe('sore')
    expect(greetingPart(new Date(2026, 9, 24, 19))).toBe('malam')
    expect(greetingPart(new Date(2026, 9, 24, 2))).toBe('malam')
  })
})
