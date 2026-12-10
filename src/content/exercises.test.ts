import { describe, expect, it } from 'vitest'
import exercises from './exercises.json'
import programs from './programs.json'
import groups from './muscle-groups.json'
import { exerciseCategory } from '../domain/catalog'
import { programSchema } from '../domain/schemas'

const groupIds = new Set(groups.muscleGroups.map((g) => g.id))
const exIds = new Set(exercises.exercises.map((e) => e.id))

describe('exercises.json', () => {
  it('id и названия уникальны, группы мышц существуют', () => {
    expect(exIds.size).toBe(exercises.exercises.length)
    expect(new Set(exercises.exercises.map((e) => e.name)).size).toBe(exercises.exercises.length)
    for (const e of exercises.exercises) {
      expect(e.id.startsWith('builtin:')).toBe(true)
      expect(e.primaryMuscles.length).toBeGreaterThan(0)
      for (const m of e.primaryMuscles) expect(groupIds.has(m)).toBe(true)
      expect(e.description).toBeTruthy()
      expect(exerciseCategory(e)).not.toBe('other')
    }
  })

  it('многогрупповые упражнения — одна запись (махи гирей)', () => {
    const swing = exercises.exercises.filter((e) => e.name === 'Махи гирей')
    expect(swing).toHaveLength(1)
    expect(swing[0].primaryMuscles).toEqual(expect.arrayContaining(['lower_back', 'hamstrings', 'glutes']))
  })
})

describe('programs.json', () => {
  it('ссылается только на упражнения каталога, повторы и веса пустые', () => {
    expect(programs.programs.length).toBe(5)
    for (const p of programs.programs) {
      const parsed = programSchema.omit({ id: true, createdAt: true, updatedAt: true, deviceId: true }).safeParse(p)
      expect(parsed.success).toBe(true)
      for (const d of p.days)
        for (const ex of d.exercises) {
          expect(exIds.has(ex.exerciseId)).toBe(true)
          expect(ex.repsMin).toBe(0)
          expect(ex.repsMax).toBe(0)
          expect('targetWeightKg' in ex).toBe(false)
        }
    }
  })

  it('Карп 2026: жим гантелей на наклонной — 2 разминки (1 и 2 мин) + 4 рабочих', () => {
    const karp = programs.programs.find((p) => p.id === 'builtin:karp-2026')!
    const first = karp.days[0].exercises[0]
    expect(first.warmups).toEqual([{ restSec: 60 }, { restSec: 120 }])
    expect(first.sets).toBe(4)
    expect(first.restSec).toBe(120)
  })
})
