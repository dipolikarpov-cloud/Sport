import type { Table } from 'dexie'
import { db } from '../db/db'
import {
  BODY_MEASUREMENTS_PATH,
  CUSTOM_EXERCISES_PATH,
  PROFILE_PATH,
  programPath,
  workoutPath,
} from '../db/layout'
import { mergeRecords, pickNewer } from '../domain/merge'
import type {
  BaseRecord,
  BodyMeasurement,
  Exercise,
  FoodEntry,
  MyFood,
  NutritionGoal,
  Profile,
  Program,
  WorkoutSession,
} from '../domain/types'

export const NUTRITION_GOALS_PATH = 'nutrition/goals.json'
export const NUTRITION_MY_FOODS_PATH = 'nutrition/my-foods.json'

// Пути файлов питания по месяцам (03, п. 3) — синк готов к ним заранее,
// даже если код питания ещё не влит. Таблицы уже есть в БД.
export function nutritionEntriesPath(period: string): string {
  const [y] = period.split('-')
  return `nutrition/entries/${y}/${period}.json`
}

// Описание одного файла репозитория данных: как прочитать локальные записи
// и как слить удалённые обратно в IndexedDB.
export interface FileSpec {
  path: string
  read: () => Promise<BaseRecord[]>
  merge: (remote: BaseRecord[]) => Promise<void>
}

async function readArray<T extends BaseRecord>(table: Table<T, string>): Promise<T[]> {
  return table.toArray()
}

async function mergeArray<T extends BaseRecord>(table: Table<T, string>, remote: BaseRecord[]): Promise<void> {
  const local = await table.toArray()
  await table.bulkPut(mergeRecords(local, remote as T[]))
}

function monthPrefix(period: string): string {
  return `${period}-`
}

const profileSpec: FileSpec = {
  path: PROFILE_PATH,
  read: async () => {
    const p = await db.profile.toCollection().first()
    return p ? [p] : []
  },
  merge: async (remote) => {
    const remoteProfile = remote[0] as Profile | undefined
    if (!remoteProfile) return
    const local = await db.profile.toCollection().first()
    const winner = local ? pickNewer(local, remoteProfile) : remoteProfile
    // Профиль — ровно одна запись.
    await db.profile.clear()
    await db.profile.put(winner)
  },
}

const measurementsSpec: FileSpec = {
  path: BODY_MEASUREMENTS_PATH,
  read: () => readArray<BodyMeasurement>(db.bodyMeasurements),
  merge: (remote) => mergeArray<BodyMeasurement>(db.bodyMeasurements, remote),
}

const customExercisesSpec: FileSpec = {
  path: CUSTOM_EXERCISES_PATH,
  read: () => readArray<Exercise>(db.customExercises),
  merge: (remote) => mergeArray<Exercise>(db.customExercises, remote),
}

const nutritionGoalsSpec: FileSpec = {
  path: NUTRITION_GOALS_PATH,
  read: () => readArray<NutritionGoal>(db.nutritionGoals),
  merge: (remote) => mergeArray<NutritionGoal>(db.nutritionGoals, remote),
}

const myFoodsSpec: FileSpec = {
  path: NUTRITION_MY_FOODS_PATH,
  read: () => readArray<MyFood>(db.myFoods),
  merge: (remote) => mergeArray<MyFood>(db.myFoods, remote),
}

function programSpec(id: string): FileSpec {
  return {
    path: programPath(id),
    read: async () => {
      const p = await db.programs.get(id)
      return p ? [p] : []
    },
    merge: async (remote) => {
      const remoteProgram = remote[0] as Program | undefined
      if (!remoteProgram) return
      const local = await db.programs.get(id)
      const winner = local ? pickNewer(local, remoteProgram) : remoteProgram
      await db.programs.put(winner)
    },
  }
}

function workoutsSpec(period: string): FileSpec {
  return {
    path: workoutPath(`${period}-01`),
    read: async () => {
      const all = await db.workouts.toArray()
      return all.filter((w) => w.date.startsWith(monthPrefix(period)))
    },
    merge: async (remote) => {
      // Сравниваем с локальной записью по id независимо от месяца: если тренировку
      // перенесли на дату в другом месяце, старая копия из прежнего файла не должна
      // перезаписать более новую.
      const all = await db.workouts.toArray()
      const byId = new Map(all.map((w) => [w.id, w]))
      const merged = (remote as WorkoutSession[]).map((r) => {
        const local = byId.get(r.id)
        return local ? pickNewer(local, r) : r
      })
      await db.workouts.bulkPut(merged)
    },
  }
}

function foodEntriesSpec(period: string): FileSpec {
  return {
    path: nutritionEntriesPath(period),
    read: async () => {
      const all = await db.foodEntries.toArray()
      return all.filter((e) => e.date.startsWith(monthPrefix(period)))
    },
    merge: async (remote) => {
      const all = await db.foodEntries.toArray()
      const local = all.filter((e) => e.date.startsWith(monthPrefix(period)))
      const merged = mergeRecords(local, remote as FoodEntry[])
      await db.foodEntries.bulkPut(merged)
    },
  }
}

const PROGRAM_RE = /^programs\/(.+)\.json$/
const WORKOUT_RE = /^workouts\/(\d{4})\/(\d{4}-\d{2})\.json$/
const ENTRIES_RE = /^nutrition\/entries\/(\d{4})\/(\d{4}-\d{2})\.json$/

// По пути файла — его обработчик. Неизвестные пути (README.md, meta.json) → undefined.
export function resolvePath(path: string): FileSpec | undefined {
  if (path === PROFILE_PATH) return profileSpec
  if (path === BODY_MEASUREMENTS_PATH) return measurementsSpec
  if (path === CUSTOM_EXERCISES_PATH) return customExercisesSpec
  if (path === NUTRITION_GOALS_PATH) return nutritionGoalsSpec
  if (path === NUTRITION_MY_FOODS_PATH) return myFoodsSpec

  let m = path.match(PROGRAM_RE)
  if (m) return programSpec(m[1])

  m = path.match(WORKOUT_RE)
  if (m) return workoutsSpec(m[2])

  m = path.match(ENTRIES_RE)
  if (m) return foodEntriesSpec(m[2])

  return undefined
}

// ---- Формат файла: { schemaVersion, records: [...] }, стабильная сериализация ----

const SYNC_SCHEMA_VERSION = 1

export function serializeFile(records: BaseRecord[]): string {
  const sorted = [...records].sort((a, b) => a.id.localeCompare(b.id))
  return JSON.stringify({ schemaVersion: SYNC_SCHEMA_VERSION, records: sorted }, null, 2)
}

export function parseFileContent(text: string): BaseRecord[] {
  const parsed = JSON.parse(text) as { records?: unknown }
  if (!parsed || !Array.isArray(parsed.records)) return []
  return parsed.records as BaseRecord[]
}
