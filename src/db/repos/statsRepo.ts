// Выборки для статистики. Фильтр по дате идёт через индекс; для периода 'all' — только верхняя граница.
import { db } from '../db'
import type { BodyMeasurement, FoodEntry, WorkoutSession } from '../../domain/types'
import type { DateRange } from '../../domain/stats'

export async function workoutsInRange(range: DateRange): Promise<WorkoutSession[]> {
  const coll =
    range.from === null
      ? db.workouts.where('date').belowOrEqual(range.to)
      : db.workouts.where('date').between(range.from, range.to, true, true)
  const list = await coll.toArray()
  return list
    .filter((s) => !s.deletedAt && !!s.finishedAt)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)))
}

// Завершённые тренировки с упражнением — через мульти-индекс *exerciseIds, не полный просмотр.
export async function workoutsWithExercise(exerciseId: string): Promise<WorkoutSession[]> {
  const list = await db.workouts.where('exerciseIds').equals(exerciseId).toArray()
  return list.filter((s) => !s.deletedAt && !!s.finishedAt)
}

export async function foodEntriesInRange(range: DateRange): Promise<FoodEntry[]> {
  const coll =
    range.from === null
      ? db.foodEntries.where('date').belowOrEqual(range.to)
      : db.foodEntries.where('date').between(range.from, range.to, true, true)
  const list = await coll.toArray()
  return list.filter((e) => !e.deletedAt)
}

export async function measurementsInRange(range: DateRange): Promise<BodyMeasurement[]> {
  const coll =
    range.from === null
      ? db.bodyMeasurements.where('date').belowOrEqual(range.to)
      : db.bodyMeasurements.where('date').between(range.from, range.to, true, true)
  const list = await coll.toArray()
  return list.filter((m) => !m.deletedAt)
}

// Самая ранняя дата записей питания — начало периода «Всё время».
export async function firstFoodDate(): Promise<string | undefined> {
  const first = await db.foodEntries.orderBy('date').first()
  return first?.date
}
