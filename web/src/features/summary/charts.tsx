import type { ReactNode } from 'react'
import { cn } from '~/lib/cn'
import { segmentColor } from '~/features/summary/palette'

export type Segment = {
  label: string
  value: number
  share?: number
}

/** Donut SVG ringan (tanpa dependensi); data teks di sampingnya jadi alternatif a11y. */
export function Donut({
  segments,
  emptyLabel,
  centerLabel,
  ariaLabel,
  className,
}: {
  segments: Segment[]
  emptyLabel: string
  centerLabel: string
  ariaLabel: string
  className?: string
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const radius = 56
  const circumference = 2 * Math.PI * radius

  let offset = 0
  const arcs: ReactNode[] = []
  if (total > 0) {
    segments.forEach((segment, index) => {
      if (segment.value <= 0) return
      const fraction = segment.value / total
      const length = fraction * circumference
      arcs.push(
        <circle
          key={`${segment.label}-${index}`}
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke={segmentColor(index)}
          strokeWidth="14"
          strokeDasharray={`${length} ${circumference - length}`}
          strokeDashoffset={-offset}
          strokeLinecap="butt"
          transform="rotate(-90 70 70)"
        />,
      )
      offset += length
    })
  }

  return (
    <svg
      role="img"
      aria-label={`${ariaLabel}: ${centerLabel}`}
      viewBox="0 0 140 140"
      className={cn('h-36 w-36', className)}
    >
      <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--muted)" strokeWidth="14" />
      {arcs}
      <text
        x="70"
        y="66"
        textAnchor="middle"
        className="fill-foreground text-sm font-semibold"
      >
        {centerLabel}
      </text>
      <text x="70" y="86" textAnchor="middle" className="fill-muted-foreground text-[11px]">
        {total > 0 ? undefined : emptyLabel}
      </text>
    </svg>
  )
}

/** Tren pengeluaran harian (bar) + garis batas harian opsional. */
export function TrendChart({
  points,
  limit,
  emptyLabel,
  ariaLabel,
}: {
  points: { date: string; expense: number }[]
  limit?: number | null
  emptyLabel: string
  ariaLabel: string
}) {
  if (points.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>
  }
  const width = 340
  const height = 120
  const padding = 4
  const maxExpense = Math.max(
    ...points.map((point) => point.expense),
    limit ?? 0,
    1,
  )
  const slot = (width - padding * 2) / points.length
  const barWidth = Math.max(Math.min(slot - 2, 18), 2)
  const limitY =
    limit != null && limit > 0 ? height - (limit / maxExpense) * (height - padding * 2) : null

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
    >
      {points.map((point, index) => {
        const barHeight =
          point.expense > 0 ? (point.expense / maxExpense) * (height - padding * 2) : 0
        const x = padding + index * slot + (slot - barWidth) / 2
        return (
          <rect
            key={point.date}
            x={x}
            y={height - padding - barHeight}
            width={barWidth}
            height={barHeight}
            rx={2}
            fill="var(--primary)"
            opacity={point.expense > 0 ? 1 : 0.15}
          />
        )
      })}
      {limitY != null ? (
        <line
          x1={0}
          x2={width}
          y1={limitY}
          y2={limitY}
          stroke="var(--destructive)"
          strokeDasharray="6 4"
          strokeWidth="1.5"
        />
      ) : null}
    </svg>
  )
}
