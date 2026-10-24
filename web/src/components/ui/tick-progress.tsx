import type { CSSProperties } from 'react'
import { cn } from '~/lib/cn'

/**
 * §9.2 TickProgress — bar garis vertikal, satu elemen DOM, clip-path (bukan scaleX),
 * tick tidak melar saat lebar berubah, aman prefers-reduced-motion.
 */
export function TickProgress({
  value,
  max = 100,
  height = 32,
  color = 'var(--primary-500)',
  label,
  className,
}: {
  value: number
  max?: number
  height?: number
  color?: string
  label: string
  className?: string
}) {
  const safeMax = max > 0 ? max : 1
  const ratio = Math.min(Math.max(value / safeMax, 0), 1)
  const style = {
    height,
    '--c': color,
    '--p': String(ratio),
  } as CSSProperties
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn('tick w-full', className)}
      style={style}
    >
      <i />
    </div>
  )
}
