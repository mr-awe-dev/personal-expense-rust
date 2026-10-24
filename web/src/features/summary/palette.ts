import type { IconTone } from '~/components/ui/icon-circle'

/** Palet kategori §3 — urutan contoh §6.1 (Credit ungu, Transport oranye, ...). */
export const CATEGORY_TONES: readonly IconTone[] = [
  'purple',
  'orange',
  'mint',
  'blue',
  'pink',
  'red',
] as const

const TONE_VAR: Record<IconTone, string> = {
  neutral: 'var(--icon-neutral)',
  pink: 'var(--pink-500)',
  purple: 'var(--purple-500)',
  orange: 'var(--orange-500)',
  mint: 'var(--mint-500)',
  blue: 'var(--primary-500)',
  red: 'var(--red-500)',
  primarySolid: 'var(--primary-500)',
}

export function toneForIndex(index: number): IconTone {
  return CATEGORY_TONES[index % CATEGORY_TONES.length] ?? 'blue'
}

export function toneColor(tone: IconTone): string {
  return TONE_VAR[tone]
}

/** Warna stroke untuk donut lama (kompatibel §6.1 palet). */
export function segmentColor(index: number): string {
  return toneColor(toneForIndex(index))
}
