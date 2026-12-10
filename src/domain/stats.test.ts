import { describe, expect, it } from 'vitest'
import {
  averageNutrition,
  dailyNutrition,
  eachDate,
  exerciseHistory,
  exerciseRecords,
  isWorkingSet,
  macroSplitPct,
  monthBounds,
  periodRange,
  shiftMonth,
  startOf,
  summarizeWorkout,
  weightSeries,
} from './stats'
import { addDays } from './date'
import type {
  BodyMeasurement,
  FoodEntry,
  PerformedSet,
  SessionExercise,
  WorkoutSession,
} from './types'

const base = { createdAt: '', updatedAt: '', deviceId: 'd' }

function food(date: string, kcal: number, extra: Partial<FoodEntry> = {}): FoodEntry {
  return {
    ...base,
    id: `${date}-${kcal}-${Math.random()}`,
    date,
    meal: 'lunch',
    name: 'x',
    kcal,
    proteinG: kcal / 40,
    fatG: kcal / 90,
    carbsG: kcal / 50,
    source: 'manual',
    ...extra,
  }
}

function set(over: Partial<PerformedSet> = {}): PerformedSet {
  return {
    id: Math.random().toString(36),
    index: 0,
    isExtra: false,
    completedAt: '2026-01-01T10:00:00Z',
    weightKg: 100,
    reps: 5,
    ...over,
  }
}

function session(
  date: string,
  exercises: Partial<SessionExercise>[],
  over: Partial<WorkoutSession> = {},
): WorkoutSession {
  const exs: SessionExercise[] = exercises.map((e, i) => ({
    id: `se${i}-${date}`,
    exerciseId: 'bench',
    exerciseNameSnapshot: 'Жим лёжа',
    sets: [],
    ...e,
  }))
  return {
    ...base,
    id: `w-${date}`,
    date,
    startedAt: `${date}T10:00:00Z`,
    finishedAt: `${date}T11:00:00Z`,
    exerciseIds: exs.map((e) => e.exerciseId),
    exercises: exs,
    ...over,
  }
}

describe('периоды и даты', () => {
  it('неделя — 7 дней включая сегодня, месяц — 30, год — 365', () => {
    expect(periodRange('week', '2026-03-01')).toEqual({ from: '2026-02-23', to: '2026-03-01' })
    expect(periodRange('month', '2026-03-01')).toEqual({ from: '2026-01-31', to: '2026-03-01' })
    expect(periodRange('year', '2026-03-01')).toEqual({ from: '2025-03-02', to: '2026-03-01' })
    expect(periodRange('all', '2026-03-01')).toEqual({ from: null, to: '2026-03-01' })
  })

  it('граница високосного февраля и смены года', () => {
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(monthBounds('2027-02')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })

  it('даты через переход на летнее время идут подряд без дубликатов', () => {
    const dates = eachDate('2026-03-28', '2026-03-31')
    expect(dates).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31'])
    expect(addDays('2026-03-31', -3)).toBe('2026-03-28')
  })

  it('начало «Всё время» — самая ранняя дата данных', () => {
    expect(startOf({ from: null, to: '2026-03-01' }, ['2025-05-02', '2026-01-01'])).toBe(
      '2025-05-02',
    )
    expect(startOf({ from: null, to: '2026-03-01' }, [])).toBe('2026-03-01')
    expect(startOf({ from: '2026-02-23', to: '2026-03-01' }, ['2020-01-01'])).toBe('2026-02-23')
  })
})

describe('питание', () => {
  it('пустые дни не входят в среднее и не делят на ноль', () => {
    const dates = eachDate('2026-03-01', '2026-03-05')
    const days = dailyNutrition(
      [food('2026-03-01', 2000), food('2026-03-03', 3000), food('2026-03-03', 1000)],
      dates,
    )
    expect(days.map((d) => d.hasData)).toEqual([true, false, true, false, false])
    const avg = averageNutrition(days)
    expect(avg.daysWithData).toBe(2)
    expect(avg.kcal).toBe(3000) // (2000 + 4000) / 2
  })

  it('без записей среднее — нули', () => {
    const days = dailyNutrition([], eachDate('2026-03-01', '2026-03-03'))
    expect(averageNutrition(days)).toEqual({
      daysWithData: 0,
      kcal: 0,
      proteinG: 0,
      fatG: 0,
      carbsG: 0,
    })
  })

  it('удалённые записи не учитываются', () => {
    const days = dailyNutrition(
      [food('2026-03-01', 500, { deletedAt: '2026-03-02' })],
      ['2026-03-01'],
    )
    expect(days[0].hasData).toBe(false)
    expect(days[0].kcal).toBe(0)
  })

  it('соотношение БЖУ в процентах калорий', () => {
    expect(macroSplitPct(0, 0, 0)).toEqual({ protein: 0, fat: 0, carbs: 0 })
    const s = macroSplitPct(150, 80, 400)
    expect(s.protein + s.fat + s.carbs).toBe(100)
    expect(s.protein).toBe(Math.round((600 / 2920) * 100)) // 600 ккал белка из 2920
  })
})

describe('тренировки', () => {
  it('разминочные подходы не попадают в рекорды, тоннаж и 1ПМ', () => {
    const s = session('2026-03-01', [
      {
        sets: [set({ weightKg: 200, reps: 1, isWarmup: true }), set({ weightKg: 100, reps: 10 })],
      },
    ])
    const [p] = exerciseHistory([s], 'bench')
    expect(p.maxWeightKg).toBe(100)
    expect(p.tonnageKg).toBe(1000)
    expect(p.e1rmKg).toBeCloseTo(100 * (1 + 10 / 30), 5)
    expect(p.sets).toHaveLength(2)
    expect(isWorkingSet(set({ isWarmup: true }))).toBe(false)
  })

  it('невыполненные, пропущенные и удалённые тренировки не учитываются, порядок по дате', () => {
    const sessions = [
      session('2026-03-05', [{ sets: [set({ weightKg: 120, reps: 3 })] }]),
      session('2026-03-01', [{ sets: [set({ weightKg: 90, reps: 5 })] }]),
      session('2026-03-02', [{ skipped: true, sets: [set()] }]),
      session('2026-03-03', [{ sets: [set({ completedAt: undefined })] }]),
      session('2026-03-04', [{ sets: [set()] }], { deletedAt: '2026-03-06' }),
    ]
    const points = exerciseHistory(sessions, 'bench')
    expect(points.map((p) => p.date)).toEqual(['2026-03-01', '2026-03-05'])
    expect(exerciseRecords(points).maxWeightKg).toBe(120)
  })

  it('сводка тренировки считает подходы и тоннаж без разминки', () => {
    const s = session('2026-03-01', [
      { sets: [set({ isWarmup: true }), set({ weightKg: 50, reps: 10 })] },
    ])
    const sum = summarizeWorkout(s)
    expect(sum.setCount).toBe(1)
    expect(sum.tonnageKg).toBe(500)
    expect(sum.durationSec).toBe(3600)
  })
})

describe('вес тела', () => {
  it('только замеры с весом, по возрастанию даты, без удалённых', () => {
    const m = (date: string, weightKg?: number, deletedAt?: string): BodyMeasurement => ({
      ...base,
      id: date,
      date,
      weightKg,
      deletedAt,
    })
    const series = weightSeries([
      m('2026-03-03', 80),
      m('2026-03-01', 82),
      m('2026-03-02'),
      m('2026-03-04', 79, 'x'),
    ])
    expect(series).toEqual([
      { date: '2026-03-01', weightKg: 82 },
      { date: '2026-03-03', weightKg: 80 },
    ])
  })
})

describe('производительность на 5 годах данных', () => {
  it('агрегаты за 5 лет укладываются в 300 мс', () => {
    const dates = eachDate('2021-12-10', '2026-12-10') // ≈1 826 дней
    const entries: FoodEntry[] = []
    for (const d of dates) {
      for (let i = 0; i < 4; i++) entries.push(food(d, 300 + i * 100))
    }
    const sessions: WorkoutSession[] = []
    for (let i = 0; i < dates.length; i += 2) {
      const exs = Array.from({ length: 6 }, (_, k) => ({
        exerciseId: k === 0 ? 'bench' : `ex${k}`,
        exerciseNameSnapshot: `Упр ${k}`,
        sets: Array.from({ length: 4 }, (_, j) => set({ weightKg: 60 + j, reps: 8 })),
      }))
      sessions.push(session(dates[i], exs))
    }
    const started = performance.now()
    const days = dailyNutrition(entries, dates)
    const avg = averageNutrition(days)
    const points = exerciseHistory(sessions, 'bench')
    const records = exerciseRecords(points)
    const elapsed = performance.now() - started
    expect(avg.daysWithData).toBe(dates.length)
    expect(points.length).toBeGreaterThan(800)
    expect(records.maxWeightKg).toBe(63)
    // Порог из ТЗ — 300 мс. Здесь проверяем только чистые агрегаты, без IndexedDB.
    expect(elapsed).toBeLessThan(300)
  })
})
