import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { cn } from '~/lib/cn'

const ITEM_H = 44
const VISIBLE = 5
const PAD = (ITEM_H * (VISIBLE - 1)) / 2

const MONTH_FMT = new Intl.DateTimeFormat('id-ID', { month: 'short' })

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

interface ColumnProps {
  items: { value: number; label: string }[]
  selected: number
  onSelect: (value: number) => void
  ariaLabel: string
}

function WheelColumn({ items, selected, onSelect, ariaLabel }: ColumnProps) {
  const ref = useRef<HTMLUListElement>(null)
  const internalIdx = useRef(-1)
  const rafRef = useRef(0)

  const selectedIdx = Math.max(
    0,
    items.findIndex((item) => item.value === selected),
  )

  useEffect(() => {
    const el = ref.current
    if (!el || internalIdx.current === selectedIdx) return
    internalIdx.current = selectedIdx
    el.scrollTop = selectedIdx * ITEM_H
  }, [selectedIdx])

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const handleScroll = () => {
    const el = ref.current
    if (!el) return
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const idx = Math.min(Math.max(Math.round(el.scrollTop / ITEM_H), 0), items.length - 1)
      if (idx === internalIdx.current) return
      internalIdx.current = idx
      const item = items[idx]
      if (item) onSelect(item.value)
    })
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const delta = event.key === 'ArrowUp' ? -1 : 1
    const idx = Math.min(Math.max(selectedIdx + delta, 0), items.length - 1)
    const item = items[idx]
    if (!item) return
    internalIdx.current = idx
    ref.current?.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' })
    onSelect(item.value)
  }

  return (
    <div className="relative flex-1" style={{ height: ITEM_H * VISIBLE }}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-xl bg-primary-100"
      />
      <ul
        ref={ref}
        role="listbox"
        aria-label={ariaLabel}
        tabIndex={0}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        className="relative z-10 h-full snap-y snap-center overflow-y-auto overscroll-contain outline-none"
        style={{
          paddingTop: PAD,
          paddingBottom: PAD,
          maskImage: 'linear-gradient(180deg, transparent, #000 35%, #000 65%, transparent)',
          WebkitMaskImage: 'linear-gradient(180deg, transparent, #000 35%, #000 65%, transparent)',
        }}
      >
        {items.map((item) => (
          <li
            key={item.value}
            role="option"
            aria-selected={item.value === selected}
            className={cn(
              'flex snap-center items-center justify-center text-row-title tabular-nums',
              item.value === selected
                ? 'font-semibold text-text-strong'
                : 'text-text-muted',
            )}
            style={{ height: ITEM_H }}
          >
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** §transaksi — picker roda 3 kolom (Hari/Bulan/Tahun), tanpa library. */
export function DateWheelPicker({
  value,
  onChange,
  minYear,
  maxYear,
  labels,
}: {
  value: string
  onChange: (iso: string) => void
  minYear?: number
  maxYear?: number
  labels: { day: string; month: string; year: string }
}) {
  const nowYear = new Date().getFullYear()
  const year = Number(value.slice(0, 4)) || nowYear
  const month = Number(value.slice(5, 7)) || 1
  const day = Number(value.slice(8, 10)) || 1
  const minY = minYear ?? nowYear - 10
  const maxY = maxYear ?? nowYear + 1
  const dim = daysInMonth(year, month)

  const dayItems = useMemo(
    () => Array.from({ length: dim }, (_, i) => ({ value: i + 1, label: String(i + 1) })),
    [dim],
  )
  const monthItems = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: i + 1,
        label: MONTH_FMT.format(new Date(Date.UTC(2025, i, 1))),
      })),
    [],
  )
  const yearItems = useMemo(
    () =>
      Array.from({ length: maxY - minY + 1 }, (_, i) => ({
        value: minY + i,
        label: String(minY + i),
      })),
    [minY, maxY],
  )

  useEffect(() => {
    if (day > dim) onChange(`${year}-${pad2(month)}-${pad2(dim)}`)
  }, [day, dim, year, month, onChange])

  const emit = (ny: number, nm: number, nd: number) => {
    const d = Math.min(nd, daysInMonth(ny, nm))
    onChange(`${ny}-${pad2(nm)}-${pad2(d)}`)
  }

  return (
    <div className="flex items-stretch gap-2">
      <WheelColumn
        items={dayItems}
        selected={Math.min(day, dim)}
        onSelect={(v) => emit(year, month, v)}
        ariaLabel={labels.day}
      />
      <WheelColumn
        items={monthItems}
        selected={month}
        onSelect={(v) => emit(year, v, day)}
        ariaLabel={labels.month}
      />
      <WheelColumn
        items={yearItems}
        selected={year}
        onSelect={(v) => emit(v, month, day)}
        ariaLabel={labels.year}
      />
    </div>
  )
}
