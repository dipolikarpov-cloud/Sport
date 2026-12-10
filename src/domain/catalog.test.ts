import { describe, expect, it } from 'vitest'
import { combineExercises, exerciseName, exercisesForGroup, groupName } from './catalog'
import type { BuiltinExercise, Exercise, MuscleGroup } from './types'

function builtin(id: string, name: string, primary: string[], secondary: string[] = []): BuiltinExercise {
  return { id, source: 'builtin', name, primaryMuscles: primary, secondaryMuscles: secondary, metric: 'weight_reps' }
}

function custom(id: string, name: string, primary: string[], secondary: string[] = [], archived = false): Exercise {
  return {
    id,
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    source: 'custom',
    name,
    primaryMuscles: primary,
    secondaryMuscles: secondary,
    metric: 'weight_reps',
    archived,
  }
}

describe('combineExercises', () => {
  it('объединяет, отбрасывает архивные и сортирует по имени', () => {
    const list = combineExercises(
      [builtin('b2', 'Тяга', ['lats'])],
      [custom('c1', 'Жим', ['chest']), custom('c2', 'Старый', ['chest'], [], true)],
    )
    expect(list).toHaveLength(2)
    expect(list.some((e) => e.id === 'c2')).toBe(false)
    expect(list[0].name.localeCompare(list[1].name, 'ru')).toBeLessThanOrEqual(0)
  })
})

describe('exercisesForGroup', () => {
  it('находит по основным и вспомогательным мышцам', () => {
    const list = [builtin('b1', 'Жим', ['chest']), custom('c1', 'Тяга', ['lats'], ['chest'])]
    expect(exercisesForGroup(list, 'chest').map((e) => e.id)).toEqual(['b1', 'c1'])
    expect(exercisesForGroup(list, 'lats').map((e) => e.id)).toEqual(['c1'])
  })
})

describe('groupName и exerciseName', () => {
  const groups: MuscleGroup[] = [{ id: 'chest', name: 'Грудные', view: ['front'], svgPathIds: [] }]
  const list = [builtin('b1', 'Жим', ['chest'])]

  it('возвращает имя или сам id', () => {
    expect(groupName(groups, 'chest')).toBe('Грудные')
    expect(groupName(groups, 'nope')).toBe('nope')
    expect(exerciseName(list, 'b1')).toBe('Жим')
    expect(exerciseName(list, 'x')).toBe('x')
  })
})
