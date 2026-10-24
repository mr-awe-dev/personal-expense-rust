import { uuidV7 } from '~/lib/uuid-v7'

export type GoalTone = 'pink' | 'blue' | 'purple' | 'orange' | 'mint'

export const GOAL_TONES: readonly GoalTone[] = ['pink', 'blue', 'purple', 'orange', 'mint']

export interface Goal {
  id: string
  name: string
  saved: number
  target: number
  tone: GoalTone
}

const STORAGE_KEY = 'pet.goals.v1'

function read(): Goal[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (g): g is Goal =>
        typeof g === 'object' &&
        g !== null &&
        typeof (g as Goal).id === 'string' &&
        typeof (g as Goal).name === 'string' &&
        typeof (g as Goal).saved === 'number' &&
        typeof (g as Goal).target === 'number',
    )
  } catch {
    return []
  }
}

function write(goals: Goal[]): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
  } catch {
    /* penyimpanan penuh / private mode — abaikan */
  }
}

export function loadGoals(): Goal[] {
  return read()
}

export function addGoal(input: Omit<Goal, 'id'>): Goal {
  const goal: Goal = { ...input, id: uuidV7() }
  write([...read(), goal])
  return goal
}

export function updateGoal(id: string, patch: Partial<Omit<Goal, 'id'>>): Goal[] {
  const next = read().map((goal) => (goal.id === id ? { ...goal, ...patch } : goal))
  write(next)
  return next
}

export function removeGoal(id: string): Goal[] {
  const next = read().filter((goal) => goal.id !== id)
  write(next)
  return next
}

/** Persen goal dihitung dari data (§10): saved / target, clamp 0–100. */
export function goalPercent(goal: Pick<Goal, 'saved' | 'target'>): number {
  if (goal.target <= 0) return 0
  return Math.min(Math.max(Math.round((goal.saved / goal.target) * 100), 0), 100)
}
