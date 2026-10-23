import { describe, expect, it } from 'vitest'
import { isValidAmount, parseAmount } from './parse-amount'

describe('parseAmount', () => {
  it('membaca angka polos', () => {
    expect(parseAmount('15000')).toBe(15_000)
  })

  it('membaca sufiks k dan jt', () => {
    expect(parseAmount('25k')).toBe(25_000)
    expect(parseAmount('1,5jt')).toBe(1_500_000)
    expect(parseAmount('2JT')).toBe(2_000_000)
    expect(parseAmount('1.5m')).toBe(1_500_000)
  })

  it('mengabaikan spasi dan huruf besar', () => {
    expect(parseAmount(' 25 K ')).toBe(25_000)
    expect(parseAmount('25 000')).toBe(25_000)
  })

  it('membulatkan ke rupiah bulat', () => {
    expect(parseAmount('1,5k')).toBe(1_500)
    expect(parseAmount('10,555')).toBe(11)
  })

  it('mengembalikan null untuk input tidak valid', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('25z')).toBeNull()
    expect(parseAmount('1,2,3')).toBeNull()
  })
})

describe('isValidAmount', () => {
  it('menolak nilai di bawah 1 dan di atas batas maksimum', () => {
    expect(isValidAmount('0')).toBe(false)
    expect(isValidAmount('1')).toBe(true)
    expect(isValidAmount('999999999999')).toBe(true)
    expect(isValidAmount('1jt')).toBe(true)
    expect(isValidAmount('1000000000000')).toBe(false)
  })
})