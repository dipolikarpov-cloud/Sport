import { describe, expect, it } from 'vitest'
import { phaseByDate, phaseSegments } from './phases'
import type { NutritionGoal, NutritionMode } from './types'

function goal(
  id: string,
  effectiveFrom: string,
  mode: NutritionMode,
  deleted = false,
): NutritionGoal {
  return {
    id,
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    effectiveFrom,
    mode,
    activityLevel: 'moderate',
    targetKcal: 2000,
    proteinG: 100,
    fatG: 60,
    carbsG: 200,
    method: 'formula',
    ...(deleted ? { deletedAt: '2026-01-02T00:00:00+03:00' } : {}),
  }
}

const goals = [
  goal('c', '2026-12-05', 'cut'),
  goal('a', '2026-11-20', 'maintain'),
  goal('b', '2026-11-25', 'maintain'), // смена калорий, режим тот же
  goal('x', '2026-12-01', 'bulk', true), // удалённая не считается
]

describe('phaseSegments', () => {
  it('склеивает одинаковый режим и режет по периоду', () => {
    expect(phaseSegments(goals, '2026-11-15', '2026-12-10')).toEqual([
      { mode: 'maintain', from: '2026-11-20', to: '2026-12-04', days: 15 },
      { mode: 'cut', from: '2026-12-05', to: '2026-12-10', days: 6 },
    ])
  })
  it('период целиком внутри одной фазы', () => {
    expect(phaseSegments(goals, '2026-12-06', '2026-12-08')).toEqual([
      { mode: 'cut', from: '2026-12-06', to: '2026-12-08', days: 3 },
    ])
  })
  it('период до первой нормы — пусто', () => {
    expect(phaseSegments(goals, '2026-10-01', '2026-11-19')).toEqual([])
  })
})

describe('phaseByDate', () => {
  it('режим на каждый день', () => {
    expect(phaseByDate(goals, ['2026-11-19', '2026-11-20', '2026-12-04', '2026-12-05'])).toEqual([
      undefined,
      'maintain',
      'maintain',
      'cut',
    ])
  })
})
