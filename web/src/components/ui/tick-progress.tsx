import type { CSSProperties } from 'react'
import { cn } from '~/lib/cn'

/**
 * Progress bar "tick" (barcode) ala SKILL-UI-UX §8.2 — satu elemen DOM,
 * clip-path (bukan scaleX) agar tick tidak melar, aman reduced-motion.
 */
export function TickProgress({
  value,
  max = 100,
  height = 32,
  color = 'var(--primary)',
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
    '--tick-color': color,
    '--tick-p': String(ratio),
  } as CSSProperties
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={cn('tick-progress', className)}
      style={style}
    >
      <i />
    </div>
  )
}
