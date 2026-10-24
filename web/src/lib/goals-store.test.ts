import { beforeEach, describe, expect, it } from 'vitest'
import { addGoal, goalPercent, loadGoals, removeGoal, updateGoal } from '~/lib/goals-store'

beforeEach(() => {
  localStorage.clear()
})

describe('goals-store', () => {
  it('add lalu load mengembalikan goal dengan id', () => {
    const goal = addGoal({ name: 'Emergency Fund', saved: 1_400_000, target: 5_000_000, tone: 'pink' })
    expect(goal.id).toBeTruthy()
    const all = loadGoals()
    expect(all).toHaveLength(1)
    expect(all[0]?.name).toBe('Emergency Fund')
  })

  it('update mengubah field', () => {
    const goal = addGoal({ name: 'A', saved: 0, target: 1_000_000, tone: 'blue' })
    updateGoal(goal.id, { saved: 500_000 })
    expect(loadGoals()[0]?.saved).toBe(500_000)
  })

  it('remove menghapus', () => {
    const goal = addGoal({ name: 'A', saved: 0, target: 1_000_000, tone: 'blue' })
    removeGoal(goal.id)
    expect(loadGoals()).toHaveLength(0)
  })

  it('goalPercent dihitung dari data §10', () => {
    expect(goalPercent({ saved: 1_400_000, target: 5_000_000 })).toBe(28)
    expect(goalPercent({ saved: 1_600_000, target: 5_000_000 })).toBe(32)
    expect(goalPercent({ saved: 0, target: 0 })).toBe(0)
    expect(goalPercent({ saved: 9_000_000, target: 5_000_000 })).toBe(100)
  })
})
