import Dexie, { type Table } from 'dexie'
import { normalizeExerciseMuscles } from '../domain/muscleIds'
import type {
  BodyMeasurement,
  Exercise,
  FoodEntry,
  MyFood,
  NutritionGoal,
  Profile,
  Program,
  Settings,
  WorkoutSession,
} from '../domain/types'

export interface DailyNutritionSummary {
  date: string
}

export interface SyncFile {
  path: string
  sha?: string
  syncedAt?: string
}

export interface OutboxItem {
  path: string
  queuedAt?: string
}

export interface Secret {
  key: string
  value: string
}

export class SportDB extends Dexie {
  profile!: Table<Profile, string>
  bodyMeasurements!: Table<BodyMeasurement, string>
  customExercises!: Table<Exercise, string>
  programs!: Table<Program, string>
  workouts!: Table<WorkoutSession, string>
  nutritionGoals!: Table<NutritionGoal, string>
  foodEntries!: Table<FoodEntry, string>
  myFoods!: Table<MyFood, string>
  dailyNutritionSummary!: Table<DailyNutritionSummary, string>
  settings!: Table<Settings, string>
  syncFiles!: Table<SyncFile, string>
  outbox!: Table<OutboxItem, string>
  secrets!: Table<Secret, string>

  constructor(name = 'sport') {
    super(name)
    // Схема всех таблиц из 03, п. 4. Версия 1 — единая на весь проект.
    this.version(1).stores({
      profile: 'id',
      bodyMeasurements: 'id, date',
      customExercises: 'id, *primaryMuscles',
      programs: 'id',
      workouts: 'id, date, *exerciseIds, finishedAt',
      nutritionGoals: 'id, effectiveFrom',
      foodEntries: 'id, date, [date+meal]',
      myFoods: 'id, name',
      dailyNutritionSummary: 'date',
      settings: 'key',
      syncFiles: 'path',
      outbox: 'path',
      secrets: 'key',
    })
    // v2: «Середина спины» (upper_back) объединена с «Широчайшими» (lats).
    this.version(2).upgrade((tx) =>
      tx
        .table('customExercises')
        .toCollection()
        .modify((e: Exercise) => {
          const n = normalizeExerciseMuscles(e)
          e.primaryMuscles = n.primaryMuscles
          e.secondaryMuscles = n.secondaryMuscles
        }),
    )
  }
}

export const db = new SportDB()
