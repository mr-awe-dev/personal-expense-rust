import { useState } from 'react'
import { Link } from 'react-router'
import { ClipboardPen, Plus } from 'lucide-react'
import goalsHero from '~/assets/goals-hero.svg'
import { Button } from '~/components/ui/button'
import { HexagonIcon } from '~/components/ui/hexagon-icon'
import { IconCircle } from '~/components/ui/icon-circle'
import { IconButton } from '~/components/ui/icon-button'
import { EmptyState } from '~/components/ui/states'
import { TickProgress } from '~/components/ui/tick-progress'
import { useToast } from '~/components/toast'
import { toneColor } from '~/features/summary/palette'
import { formatRupiah } from '~/lib/format'
import {
  addGoal,
  goalPercent,
  loadGoals,
  removeGoal,
  updateGoal,
  type Goal,
} from '~/lib/goals-store'
import { STRINGS } from '~/lib/strings'
import { useThemeColor } from '~/lib/use-theme-color'
import { GoalDialog } from '~/features/goals/goal-dialog'

export default function GoalsPage() {
  useThemeColor('#0DB1E8')
  const { show } = useToast()
  const [goals, setGoals] = useState<Goal[]>(() => loadGoals())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Goal | null>(null)

  const refresh = () => setGoals(loadGoals())

  const handleDelete = (goal: Goal) => {
    removeGoal(goal.id)
    refresh()
    show(STRINGS.goals.deleted, { variant: 'success' })
  }

  return (
    <div className="min-h-dvh bg-bg-app pb-[calc(24px+env(safe-area-inset-bottom))]">
      {/* §6.3.1 Hero — tinggi safe+276, sky gradient + awan + ilustrasi */}
      <section
        aria-label={STRINGS.goals.title}
        data-qa="goals-hero"
        className="sky-gradient relative h-[calc(env(safe-area-inset-top)+276px)] overflow-hidden"
      >
        <svg aria-hidden className="absolute inset-x-0 bottom-0 h-24 w-full" preserveAspectRatio="none" viewBox="0 0 390 96">
          <ellipse cx="40" cy="96" rx="120" ry="46" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".28" />
          <ellipse cx="352" cy="100" rx="130" ry="52" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".22" />
          <ellipse cx="196" cy="112" rx="180" ry="56" style={{ fill: 'var(--bg-surface)' }} fillOpacity=".16" />
        </svg>

        <header className="relative mx-auto flex w-full max-w-[1120px] items-center justify-between gap-2 px-[var(--page-x)] pt-[calc(env(safe-area-inset-top)+22px)] sm:px-6">
          <h1 className="text-page-title font-medium text-white">{STRINGS.goals.title}</h1>
          <IconButton asChild label={STRINGS.goals.openSettings} tone="onHero" data-qa="header-icon">
            <Link to="/pengaturan">
              <HexagonIcon size={24} />
            </Link>
          </IconButton>
        </header>

        <img
          src={goalsHero}
          alt=""
          width={190}
          height={190}
          fetchPriority="high"
          className="absolute bottom-0 left-1/2 h-[190px] w-[190px] -translate-x-1/2"
        />
      </section>

      {/* §6.3.2 Container — menumpuk hero −28 */}
      <div data-qa="page-container" className="relative mx-auto w-full max-w-[1120px] px-4 sm:px-6">
      <div
        data-qa="goals-container"
        className="-mt-7 rounded-[var(--r-xl)] bg-bg-surface px-4 pt-5 pb-4 shadow-card"
      >
        <h2 className="text-card-title font-bold text-text-strong">{STRINGS.goals.containerTitle}</h2>

        {goals.length === 0 ? (
          <div className="mt-8">
            <EmptyState message={STRINGS.goals.empty} />
          </div>
        ) : (
          <ul className="mt-8 flex flex-col gap-4 md:grid md:grid-cols-2">
            {goals.map((goal) => (
              <GoalItem
                key={goal.id}
                goal={goal}
                onOpen={() => {
                  setEditing(goal)
                  setDialogOpen(true)
                }}
              />
            ))}
          </ul>
        )}

        {/* §6.3.3 Tombol + Add Goal — tinggi 60, penuh, mt 28 */}
        <Button
          variant="primary"
          size="full"
          data-qa="add-goal"
          className="mt-7"
          onClick={() => {
            setEditing(null)
            setDialogOpen(true)
          }}
        >
          <Plus aria-hidden strokeWidth={1.75} className="size-5" />
          {STRINGS.goals.addGoal}
        </Button>
      </div>
      </div>

      {dialogOpen ? (
        <GoalDialog
          key={editing?.id ?? 'add'}
          editing={editing}
          onClose={() => {
            setDialogOpen(false)
            setEditing(null)
          }}
          onSave={(input) => {
            if (editing) {
              updateGoal(editing.id, input)
            } else {
              addGoal(input)
            }
            refresh()
            show(STRINGS.goals.saved, { variant: 'success' })
          }}
          onDelete={editing ? () => handleDelete(editing) : undefined}
        />
      ) : null}
    </div>
  )
}

function GoalItem({ goal, onOpen }: { goal: Goal; onOpen: () => void }) {
  const pct = goalPercent(goal)
  const color = toneColor(goal.tone)
  return (
    <li
      data-qa="goal-item"
      className="relative h-[134px] rounded-[var(--r-lg)] bg-bg-muted px-4 pt-3.5 pb-3.5"
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${goal.name} — ${STRINGS.goals.dialogEditTitle}`}
        className="absolute inset-0 rounded-[var(--r-lg)] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="pointer-events-none relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2.5">
            <IconCircle size={36} tone={goal.tone} icon={ClipboardPen} />
            <span className="min-w-0">
              <span className="block truncate text-row-title font-medium text-text-strong">
                {goal.name}
              </span>
              <span className="block text-caption tabular-nums text-text-muted">
                {formatRupiah(goal.saved)} / {formatRupiah(goal.target)}
              </span>
            </span>
          </span>
          <span className="shrink-0 text-percent font-medium tabular-nums" style={{ color }}>
            {pct}%
          </span>
        </div>
        <TickProgress
          value={pct}
          height={32}
          color={color}
          label={STRINGS.goals.progressAria(goal.name, pct)}
        />
      </div>
    </li>
  )
}
