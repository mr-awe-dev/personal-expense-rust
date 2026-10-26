import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { DateWheelPicker } from '~/components/ui/date-wheel-picker'
import { cn } from '~/lib/cn'
import { addDays } from '~/lib/dates'
import { formatShortDate } from '~/lib/format'
import { STRINGS } from '~/lib/strings'

function localTodayISO(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

type PresetKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'month'

const PRESETS: { key: PresetKey; label: string }[] = [
  { key: 'today', label: STRINGS.transactions.presetToday },
  { key: 'yesterday', label: STRINGS.transactions.presetYesterday },
  { key: 'last7', label: STRINGS.transactions.presetLast7 },
  { key: 'last30', label: STRINGS.transactions.presetLast30 },
  { key: 'month', label: STRINGS.transactions.presetMonth },
]

function presetRange(key: PresetKey): [string, string] {
  const today = localTodayISO()
  switch (key) {
    case 'today':
      return [today, today]
    case 'yesterday': {
      const y = addDays(today, -1)
      return [y, y]
    }
    case 'last7':
      return [addDays(today, -6), today]
    case 'last30':
      return [addDays(today, -29), today]
    case 'month':
      return [`${today.slice(0, 7)}-01`, today]
  }
}

/** Bottom-sheet rentang tanggal — preset + wheel picker Hari/Bulan/Tahun. */
export function DateRangeSheet({
  from,
  to,
  onClose,
  onApply,
}: {
  from: string
  to: string
  onClose: () => void
  onApply: (from: string, to: string) => void
}) {
  const today = localTodayISO()
  const [tab, setTab] = useState<'from' | 'to'>('from')
  const [draftFrom, setDraftFrom] = useState(from || today)
  const [draftTo, setDraftTo] = useState(to || today)
  const [activePreset, setActivePreset] = useState<PresetKey | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const applyPreset = (key: PresetKey) => {
    const [pFrom, pTo] = presetRange(key)
    setDraftFrom(pFrom)
    setDraftTo(pTo)
    setActivePreset(key)
  }

  const handleApply = () => {
    const swapped = draftFrom > draftTo
    onApply(swapped ? draftTo : draftFrom, swapped ? draftFrom : draftTo)
    onClose()
  }

  const value = tab === 'from' ? draftFrom : draftTo
  const setValue = tab === 'from' ? setDraftFrom : setDraftTo

  return (
    <div
      role="presentation"
      className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={STRINGS.transactions.rangeSheetTitle}
        className="panel-enter w-full max-w-md rounded-t-[var(--r-xl)] bg-bg-surface px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-card md:rounded-[var(--r-xl)] md:pb-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">
            {STRINGS.transactions.rangeSheetTitle}
          </h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={STRINGS.transactions.rangeSheetTitle}>
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              data-qa={`preset-${preset.key}`}
              aria-pressed={activePreset === preset.key}
              onClick={() => applyPreset(preset.key)}
              className={cn(
                'tap-target shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors',
                activePreset === preset.key
                  ? 'bg-primary-500 text-primary-foreground'
                  : 'bg-bg-muted text-text-muted',
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-bg-muted p-1">
          {(['from', 'to'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className={cn(
                'tap-target rounded-full text-sm font-medium transition-colors',
                tab === key ? 'bg-primary-500 text-primary-foreground' : 'text-text-muted',
              )}
            >
              {key === 'from' ? STRINGS.transactions.fromLabel : STRINGS.transactions.toLabel}
              <span className="ml-1.5 text-xs font-normal tabular-nums opacity-80">
                {formatShortDate(key === 'from' ? draftFrom : draftTo)}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-3">
          <DateWheelPicker
            value={value}
            onChange={(iso) => {
              setActivePreset(null)
              setValue(iso)
            }}
            labels={{
              day: STRINGS.transactions.dayColumn,
              month: STRINGS.transactions.monthColumn,
              year: STRINGS.transactions.yearColumn,
            }}
          />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="inline"
            data-qa="range-clear"
            onClick={() => {
              onApply('', '')
              onClose()
            }}
          >
            {STRINGS.transactions.clearRange}
          </Button>
          <Button type="button" variant="primary" size="inline" data-qa="range-apply" className="flex-1" onClick={handleApply}>
            {STRINGS.transactions.apply}
          </Button>
        </div>
      </div>
    </div>
  )
}
