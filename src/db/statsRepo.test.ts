import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  foodEntriesInRange,
  measurementsInRange,
  workoutsInRange,
  workoutsWithExercise,
  firstFoodDate,
} from './repos/statsRepo'
import type { FoodEntry, WorkoutSession, BodyMeasurement } from '../domain/types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const base = { createdAt: '', updatedAt: '', deviceId: 'd' }

describe('выборки статистики из IndexedDB', () => {
  it('фильтр по диапазону дат включает границы и отбрасывает удалённые', async () => {
    const entries: FoodEntry[] = [
      {
        ...base,
        id: 'a',
        date: '2026-02-22',
        meal: 'lunch',
        name: 'x',
        kcal: 1,
        proteinG: 0,
        fatG: 0,
        carbsG: 0,
        source: 'manual',
      },
      {
        ...base,
        id: 'b',
        date: '2026-02-23',
        meal: 'lunch',
        name: 'x',
        kcal: 2,
        proteinG: 0,
        fatG: 0,
        carbsG: 0,
        source: 'manual',
      },
      {
        ...base,
        id: 'c',
        date: '2026-03-01',
        meal: 'lunch',
        name: 'x',
        kcal: 3,
        proteinG: 0,
        fatG: 0,
        carbsG: 0,
        source: 'manual',
      },
      {
        ...base,
        id: 'd',
        date: '2026-03-01',
        meal: 'lunch',
        name: 'x',
        kcal: 4,
        proteinG: 0,
        fatG: 0,
        carbsG: 0,
        source: 'manual',
        deletedAt: 'x',
      },
      {
        ...base,
        id: 'e',
        date: '2026-03-02',
        meal: 'lunch',
        name: 'x',
        kcal: 5,
        proteinG: 0,
        fatG: 0,
        carbsG: 0,
        source: 'manual',
      },
    ]
    await db.foodEntries.bulkPut(entries)
    const inWeek = await foodEntriesInRange({ from: '2026-02-23', to: '2026-03-01' })
    expect(inWeek.map((e) => e.id).sort()).toEqual(['b', 'c'])
    const all = await foodEntriesInRange({ from: null, to: '2026-03-01' })
    expect(all.map((e) => e.id).sort()).toEqual(['a', 'b', 'c'])
    expect(await firstFoodDate()).toBe('2026-02-22')
  })

  it('тренировки: только завершённые, по убыванию даты; по упражнению — через индекс', async () => {
    const mk = (
      id: string,
      date: string,
      finishedAt?: string,
      exerciseIds: string[] = ['bench'],
    ): WorkoutSession => ({
      ...base,
      id,
      date,
      startedAt: `${date}T10:00:00Z`,
      finishedAt,
      exerciseIds,
      exercises: [],
    })
    await db.workouts.bulkPut([
      mk('w1', '2026-03-01', '2026-03-01T11:00:00Z'),
      mk('w2', '2026-03-02'),
      mk('w3', '2026-03-03', '2026-03-03T11:00:00Z', ['squat']),
    ])
    const range = await workoutsInRange({ from: '2026-03-01', to: '2026-03-03' })
    expect(range.map((s) => s.id)).toEqual(['w3', 'w1'])
    const bench = await workoutsWithExercise('bench')
    expect(bench.map((s) => s.id)).toEqual(['w1'])
  })

  it('вес тела в диапазоне', async () => {
    const m = (id: string, date: string): BodyMeasurement => ({ ...base, id, date, weightKg: 80 })
    await db.bodyMeasurements.bulkPut([
      m('1', '2026-01-01'),
      m('2', '2026-02-01'),
      m('3', '2026-03-01'),
    ])
    const got = await measurementsInRange({ from: '2026-01-15', to: '2026-03-01' })
    expect(got.map((x) => x.id).sort()).toEqual(['2', '3'])
  })
})
