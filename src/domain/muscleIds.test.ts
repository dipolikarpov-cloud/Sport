import { describe, expect, it } from 'vitest'
import { normalizeExerciseMuscles, normalizeMuscleIds } from './muscleIds'
import { muscleGroups } from '../content'

describe('normalizeMuscleIds', () => {
  it('переводит upper_back в lats без дублей', () => {
    expect(normalizeMuscleIds(['upper_back', 'lats', 'chest'])).toEqual(['lats', 'chest'])
  })

  it('убирает из второстепенных то, что стало основным', () => {
    const e = normalizeExerciseMuscles({
      primaryMuscles: ['lats'],
      secondaryMuscles: ['upper_back', 'biceps'],
    })
    expect(e).toEqual({ primaryMuscles: ['lats'], secondaryMuscles: ['biceps'] })
  })

  it('не трогает актуальные данные', () => {
    const e = { primaryMuscles: ['chest'], secondaryMuscles: ['triceps'] }
    expect(normalizeExerciseMuscles(e)).toBe(e)
  })

  it('в справочнике нет устаревших id', () => {
    const ids = muscleGroups.map((g) => g.id)
    expect(ids).not.toContain('upper_back')
    expect(ids).toContain('lats')
  })
})
