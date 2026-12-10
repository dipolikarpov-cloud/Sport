import { describe, expect, it } from 'vitest'
import { cloneProgram, emptyProgram, formatPlan, newProgramDay, newProgramExercise } from './programs'
import type { Program } from './types'

function makeProgram(): Program {
  return {
    id: 'p1',
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    source: 'custom',
    name: 'Сила',
    description: '3 дня',
    days: [
      {
        id: 'day1',
        name: 'День 1',
        exercises: [
          {
            id: 'ex1',
            exerciseId: 'builtin:bench',
            sets: 4,
            repsMin: 8,
            repsMax: 12,
            restSec: 120,
            targetWeightKg: 60,
            note: 'тяжело',
          },
        ],
      },
    ],
  }
}

describe('cloneProgram', () => {
  it('глубокая копия: новые id у программы/дня/упражнения, exerciseId сохранён', () => {
    const source = makeProgram()
    const copy = cloneProgram(source)

    expect(copy.id).not.toBe(source.id)
    expect(copy.basedOnProgramId).toBe(source.id)
    expect(copy.source).toBe('custom')
    expect(copy.name).toBe(source.name)
    expect(copy.description).toBe(source.description)

    expect(copy.days).toHaveLength(1)
    expect(copy.days[0].id).not.toBe(source.days[0].id)
    expect(copy.days[0].name).toBe(source.days[0].name)

    const copyEx = copy.days[0].exercises[0]
    const srcEx = source.days[0].exercises[0]
    expect(copyEx.id).not.toBe(srcEx.id)
    expect(copyEx.exerciseId).toBe(srcEx.exerciseId)
    expect(copyEx.sets).toBe(4)
    expect(copyEx.repsMin).toBe(8)
    expect(copyEx.repsMax).toBe(12)
    expect(copyEx.restSec).toBe(120)
    expect(copyEx.targetWeightKg).toBe(60)
    expect(copyEx.note).toBe('тяжело')
  })

  it('не мутирует исходник', () => {
    const source = makeProgram()
    const before = JSON.stringify(source)
    cloneProgram(source)
    expect(JSON.stringify(source)).toBe(before)
  })
})

describe('emptyProgram и заготовки', () => {
  it('emptyProgram — пустая своя программа', () => {
    const p = emptyProgram()
    expect(p.source).toBe('custom')
    expect(p.name).toBe('')
    expect(p.days).toEqual([])
    expect(p.id).toBeTruthy()
  })

  it('newProgramExercise — разумные значения по умолчанию', () => {
    const ex = newProgramExercise('builtin:bench')
    expect(ex.exerciseId).toBe('builtin:bench')
    expect(ex.sets).toBe(3)
    expect(ex.repsMin).toBe(8)
    expect(ex.repsMax).toBe(12)
    expect(ex.restSec).toBe(90)
  })

  it('newProgramDay — новый id и пустые упражнения', () => {
    const d = newProgramDay('Верх')
    expect(d.name).toBe('Верх')
    expect(d.id).toBeTruthy()
    expect(d.exercises).toEqual([])
  })
})

describe('formatPlan', () => {
  it('разминка + рабочие, пустые повторы не показываются', () => {
    expect(formatPlan({ warmups: [{ restSec: 60 }, { restSec: 120 }], sets: 4, repsMin: 0, repsMax: 0, restSec: 120 })).toBe(
      '2 разм. + 4 раб. · отдых 1 мин / 2 мин',
    )
    expect(formatPlan({ sets: 3, repsMin: 8, repsMax: 12, restSec: 150 })).toBe('3 подх. × 8–12 · отдых 2,5 мин')
  })
})
