import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { cn } from '~/lib/cn'
import { toneColor } from '~/features/summary/palette'
import { parseAmount } from '~/lib/parse-amount'
import { GOAL_TONES, type Goal, type GoalTone } from '~/lib/goals-store'
import { STRINGS } from '~/lib/strings'

export interface GoalDraft {
  name: string
  saved: number
  target: number
  tone: GoalTone
}

export function GoalDialog({
  editing,
  onClose,
  onSave,
  onDelete,
}: {
  editing: Goal | null
  onClose: () => void
  onSave: (draft: GoalDraft) => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(editing?.name ?? '')
  const [target, setTarget] = useState(editing ? String(editing.target) : '')
  const [saved, setSaved] = useState(editing ? String(editing.saved) : '0')
  const [tone, setTone] = useState<GoalTone>(editing?.tone ?? 'pink')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const targetParsed = parseAmount(target)
    const savedParsed = parseAmount(saved.trim() === '' ? '0' : saved)
    if (
      name.trim().length === 0 ||
      targetParsed == null ||
      targetParsed < 1 ||
      targetParsed > 999_999_999_999 ||
      savedParsed == null ||
      savedParsed < 0 ||
      savedParsed > 999_999_999_999
    ) {
      setError(STRINGS.goals.invalid)
      return
    }
    onSave({ name: name.trim(), saved: savedParsed, target: targetParsed, tone })
    onClose()
  }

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
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={editing ? STRINGS.goals.dialogEditTitle : STRINGS.goals.dialogAddTitle}
        className="panel-enter w-full max-w-md rounded-t-[var(--r-xl)] bg-bg-surface p-4 shadow-card md:rounded-[var(--r-xl)]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-section font-medium text-text-strong">
            {editing ? STRINGS.goals.dialogEditTitle : STRINGS.goals.dialogAddTitle}
          </h2>
          <Button type="button" variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="goal-name">{STRINGS.goals.nameLabel}</Label>
            <Input
              id="goal-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={STRINGS.goals.namePlaceholder}
              maxLength={50}
              autoComplete="off"
            />
          </fieldset>
          <div className="flex gap-3">
            <fieldset className="flex-1 flex flex-col gap-1">
              <Label htmlFor="goal-target">{STRINGS.goals.targetLabel}</Label>
              <Input
                id="goal-target"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="5.000.000"
                inputMode="numeric"
                autoComplete="off"
              />
            </fieldset>
            <fieldset className="flex-1 flex flex-col gap-1">
              <Label htmlFor="goal-saved">{STRINGS.goals.savedLabel}</Label>
              <Input
                id="goal-saved"
                value={saved}
                onChange={(event) => setSaved(event.target.value)}
                placeholder="0"
                inputMode="numeric"
                autoComplete="off"
              />
            </fieldset>
          </div>
          <div role="group" aria-label={STRINGS.goals.toneLabel} className="flex items-center gap-2">
            {GOAL_TONES.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={option}
                aria-pressed={tone === option}
                onClick={() => setTone(option)}
                className={cn(
                  'size-8 rounded-full transition duration-100 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  tone === option && 'ring-2 ring-offset-2 ring-text-strong',
                )}
                style={{ backgroundColor: toneColor(option) }}
              />
            ))}
          </div>

          {error ? (
            <p role="alert" className="text-caption text-red-500">
              {error}
            </p>
          ) : null}

          <div className="flex items-center gap-3">
            {onDelete ? (
              <Button
                type="button"
                variant="outline"
                size="inline"
                className="text-red-500"
                onClick={() => {
                  onDelete()
                  onClose()
                }}
              >
                {STRINGS.goals.remove}
              </Button>
            ) : null}
            <Button type="submit" variant="primary" size="inline" className="flex-1">
              {STRINGS.goals.save}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
