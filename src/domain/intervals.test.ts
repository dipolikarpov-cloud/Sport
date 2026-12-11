import { describe, expect, it } from 'vitest'
import {
  formatInterval,
  intervalPlannedSec,
  intervalStateAt,
  intervalTimerSec,
  PREP_SEC,
  roundsForTotal,
} from './intervals'
import { formatPlan } from './programs'
import {
  buildSession,
  completeRoundsUpTo,
  exerciseHasData,
  finalizeSession,
  markRound,
  setExerciseInterval,
  setIntervalWeight,
  sessionHasData,
} from './workouts'
import type { Program } from './types'

const plan = { workSec: 30, restSec: 30, rounds: 10 }

describe('интервалы: расчёты', () => {
  it('10 мин при 30/30 = 10 раундов', () => {
    expect(roundsForTotal(600, 30, 30)).toBe(10)
    expect(intervalPlannedSec(plan)).toBe(600)
    expect(roundsForTotal(10, 30, 30)).toBe(1)
  })

  it('таймер без отдыха после последнего раунда', () => {
    expect(intervalTimerSec(plan)).toBe(PREP_SEC + 10 * 30 + 9 * 30)
  })

  it('фазы: подготовка → работа → отдых → … → готово', () => {
    expect(intervalStateAt(plan, 0).phase).toBe('prep')
    const w = intervalStateAt(plan, PREP_SEC + 10)
    expect(w).toMatchObject({ phase: 'work', round: 0, completedRounds: 0, remainingSec: 20 })
    const r = intervalStateAt(plan, PREP_SEC + 45)
    expect(r).toMatchObject({ phase: 'rest', round: 0, completedRounds: 1, remainingSec: 15 })
    expect(intervalStateAt(plan, PREP_SEC + 60 * 3 + 5)).toMatchObject({ phase: 'work', round: 3 })
    expect(intervalStateAt(plan, PREP_SEC + 9 * 60 + 30)).toMatchObject({
      phase: 'done',
      completedRounds: 10,
    })
  })

  it('подпись плана', () => {
    expect(formatInterval(plan)).toBe('Интервалы 10 мин: 30 с работа / 30 с отдых')
    expect(formatPlan({ sets: 3, repsMin: 0, repsMax: 0, restSec: 60, interval: plan })).toContain(
      'Интервалы',
    )
  })
})

describe('интервалы: тренировка', () => {
  const program: Program = {
    id: 'p',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    deviceId: 'd',
    source: 'custom',
    name: 'Гиря',
    days: [
      {
        id: 'd1',
        name: 'День',
        exercises: [
          {
            id: 'e1',
            exerciseId: 'swing',
            sets: 0,
            repsMin: 0,
            repsMax: 0,
            restSec: 0,
            interval: { ...plan, rounds: 4 },
          },
        ],
      },
    ],
  }

  it('из программы приходят раунды, вес гири сам по себе не запись', () => {
    let s = buildSession(program, program.days[0], () => 'Махи')
    const ex = s.exercises[0]
    expect(ex.interval?.rounds).toBe(4)
    expect(ex.sets).toHaveLength(4)
    s = setIntervalWeight(s, ex.id, 16)
    expect(sessionHasData(s)).toBe(false)

    s = completeRoundsUpTo(s, ex.id, 2, () => '2026-01-01T10:00:00Z')
    expect(exerciseHasData(s.exercises[0])).toBe(true)
    s = markRound(s, ex.id, s.exercises[0].sets[1].id, false)
    s = markRound(s, ex.id, s.exercises[0].sets[3].id, true)

    const fin = finalizeSession(s)
    expect(fin.exercises[0].sets).toHaveLength(2)
    expect(fin.exercises[0].sets.every((x) => x.durationSec === 30 && x.weightKg === 16)).toBe(true)
  })

  it('смена параметров сохраняет отмеченные раунды; переключение в подходы оставляет выполненные', () => {
    let s = buildSession(program, program.days[0], () => 'Махи')
    const id = s.exercises[0].id
    s = completeRoundsUpTo(s, id, 1, () => '2026-01-01T10:00:00Z')
    s = setExerciseInterval(s, id, { workSec: 40, restSec: 20, rounds: 6 })
    expect(s.exercises[0].sets).toHaveLength(6)
    expect(s.exercises[0].sets[0].durationSec).toBe(30)
    s = setExerciseInterval(s, id, undefined)
    expect(s.exercises[0].interval).toBeUndefined()
    expect(s.exercises[0].sets).toHaveLength(1)
  })
})
