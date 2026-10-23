const SUFFIX_MULTIPLIER: Record<string, number> = {
  k: 1_000,
  rb: 1_000_000,
  jt: 1_000_000,
  m: 1_000_000,
  b: 1_000_000_000,
}

/**
 * Mengubah input pengguna menjadi rupiah bulat.
 * Mendukung "25k", "1,5jt", "1.500", "25 000", dan angka desimal biasa.
 * Mengembalikan null bila tidak bisa dibaca.
 */
export function parseAmount(input: string): number | null {
  const raw = input.trim().toLowerCase().replace(/\s+/g, '')
  if (raw.length === 0) return null

  const match = /^(\d+(?:[.,]\d+)?)\s*([a-z]*)$/.exec(raw)
  if (!match) return null

  const [, digits = '', suffix = ''] = match
  const multiplier = suffix === '' ? 1 : SUFFIX_MULTIPLIER[suffix]
  if (multiplier === undefined) return null

  const normalized = digits.replace(',', '.')
  const value = Number.parseFloat(normalized)
  if (!Number.isFinite(value)) return null

  return Math.round(value * multiplier)
}

export function isValidAmount(input: string): boolean {
  const value = parseAmount(input)
  return value !== null && value >= 1 && value <= 999_999_999_999
}