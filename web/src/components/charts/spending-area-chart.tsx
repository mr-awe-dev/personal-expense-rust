import { useId, useMemo } from 'react'
import { downsample } from '~/lib/series'
import { cn } from '~/lib/cn'

/**
 * §9.1 Chart "Spending" — area sparkline bertekstur.
 * Layer area: div + CSS grid tekstur, dipotong clip-path SVG ternormalisasi
 * (tekstur tidak melar saat lebar berubah). Layer garis: SVG viewBox 0 0 1 1
 * dengan stroke 1.75px non-scaling.
 */
export function SpendingAreaChart({
  points,
  ariaLabel,
  className,
}: {
  points: number[]
  ariaLabel: string
  className?: string
}) {
  const rawId = useId()
  const clipId = `area-clip-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`

  const { linePath, areaPath } = useMemo(() => {
    const pts = downsample(points, 120)
    if (pts.length < 2) return { linePath: '', areaPath: '' }
    const n = pts.length - 1
    let line = ''
    pts.forEach((value, i) => {
      const x = (i / n).toFixed(5)
      const y = (1 - Math.min(Math.max(value, 0), 1)).toFixed(5)
      line += `${i === 0 ? 'M' : 'L'}${x} ${y}`
    })
    return { linePath: line, areaPath: `${line}L1 1L0 1Z` }
  }, [points])

  if (!linePath) return null

  return (
    <div role="img" aria-label={ariaLabel} className={cn('pointer-events-none', className)}>
      <svg aria-hidden className="absolute h-0 w-0">
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path d={areaPath} />
          </clipPath>
        </defs>
      </svg>
      <div className="chart-area" style={{ clipPath: `url(#${clipId})` }} />
      <svg
        aria-hidden
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <path
          d={linePath}
          fill="none"
          stroke="var(--chart-line)"
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
