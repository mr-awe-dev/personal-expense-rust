import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { DateWheelPicker } from '~/components/ui/date-wheel-picker'
import { STRINGS } from '~/lib/strings'

/**
 * Bottom-sheet satu tanggal — wheel picker Hari/Bulan/Tahun seperti rentang tanggal di
 * Transaksi. Draft internal: perubahan baru tersimpan saat "Terapkan"; Batal/Esc/backdrop membatalkan.
 */
export function DateWheelSheet({
  value,
  title,
  onClose,
  onApply,
}: {
  value: string
  title: string
  onClose: () => void
  onApply: (iso: string) => void
}) {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="presentation"
      className="overlay-enter fixed inset-0 z-[60] flex items-end justify-center bg-black/50 md:items-center md:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel-enter w-full max-w-md rounded-t-[var(--r-xl)] bg-bg-surface px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-card md:rounded-[var(--r-xl)] md:pb-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">{title}</h2>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>

        <div className="mt-3">
          <DateWheelPicker
            value={draft}
            onChange={setDraft}
            labels={{
              day: STRINGS.transactions.dayColumn,
              month: STRINGS.transactions.monthColumn,
              year: STRINGS.transactions.yearColumn,
            }}
          />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button type="button" variant="outline" size="inline" onClick={onClose}>
            {STRINGS.common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="inline"
            className="flex-1"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
          >
            {STRINGS.transactions.apply}
          </Button>
        </div>
      </div>
    </div>
  )
}
