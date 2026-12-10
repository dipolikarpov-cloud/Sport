import { z } from 'zod'
import { nowIso } from './base'
import {
  bodyMeasurementSchema,
  exerciseSchema,
  foodEntrySchema,
  myFoodSchema,
  nutritionGoalSchema,
  profileSchema,
  programSchema,
  workoutSessionSchema,
} from './schemas'
import type {
  BodyMeasurement,
  Exercise,
  FoodEntry,
  MyFood,
  NutritionGoal,
  Profile,
  Program,
  WorkoutSession,
} from './types'

export const SCHEMA_VERSION = 1

export interface BackupData {
  schemaVersion: number
  exportedAt: string
  profile: Profile | null
  bodyMeasurements: BodyMeasurement[]
  customExercises: Exercise[]
  programs: Program[]
  workouts: WorkoutSession[]
  nutritionGoals: NutritionGoal[]
  foodEntries: FoodEntry[]
  myFoods: MyFood[]
}

const backupSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string().min(1),
  profile: profileSchema.nullable(),
  bodyMeasurements: z.array(bodyMeasurementSchema),
  customExercises: z.array(exerciseSchema).default([]),
  programs: z.array(programSchema).default([]),
  workouts: z.array(workoutSessionSchema).default([]),
  // Поля питания появились на этапе 4: старые бэкапы без них читаются как пустые.
  nutritionGoals: z.array(nutritionGoalSchema).default([]),
  foodEntries: z.array(foodEntrySchema).default([]),
  myFoods: z.array(myFoodSchema).default([]),
})

export function buildBackup(
  profile: Profile | null,
  bodyMeasurements: BodyMeasurement[],
  customExercises: Exercise[],
  programs: Program[],
  workouts: WorkoutSession[],
  nutritionGoals: NutritionGoal[] = [],
  foodEntries: FoodEntry[] = [],
  myFoods: MyFood[] = [],
): BackupData {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    profile,
    bodyMeasurements,
    customExercises,
    programs,
    workouts,
    nutritionGoals,
    foodEntries,
    myFoods,
  }
}

export function serializeBackup(backup: BackupData): string {
  return JSON.stringify(backup, null, 2)
}

export function parseBackup(input: unknown): BackupData {
  const result = backupSchema.safeParse(input)
  if (!result.success) {
    throw new Error('Неверный формат файла резервной копии')
  }
  return result.data
}
