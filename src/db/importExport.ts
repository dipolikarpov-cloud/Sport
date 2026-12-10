import { db } from './db'
import {
  BODY_MEASUREMENTS_PATH,
  CUSTOM_EXERCISES_PATH,
  NUTRITION_GOALS_PATH,
  NUTRITION_MY_FOODS_PATH,
  PROFILE_PATH,
  foodEntriesPath,
  programPath,
  workoutPath,
} from './layout'
import { buildBackup } from '../domain/backup'
import type { BackupData } from '../domain/backup'
import { mergeRecords, pickNewer } from '../domain/merge'

export async function exportAll(): Promise<BackupData> {
  const profile = (await db.profile.toCollection().first()) ?? null
  const bodyMeasurements = await db.bodyMeasurements.toArray()
  const customExercises = await db.customExercises.toArray()
  const programs = await db.programs.toArray()
  const workouts = await db.workouts.toArray()
  const nutritionGoals = await db.nutritionGoals.toArray()
  const foodEntries = await db.foodEntries.toArray()
  const myFoods = await db.myFoods.toArray()
  return buildBackup(
    profile,
    bodyMeasurements,
    customExercises,
    programs,
    workouts,
    nutritionGoals,
    foodEntries,
    myFoods,
  )
}

export async function importAll(backup: BackupData): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profile,
      db.bodyMeasurements,
      db.customExercises,
      db.programs,
      db.workouts,
      db.nutritionGoals,
      db.foodEntries,
      db.myFoods,
      db.outbox,
    ],
    async () => {
      if (backup.profile) {
        const local = await db.profile.toCollection().first()
        const merged = local ? pickNewer(local, backup.profile) : backup.profile
        // Профиль — ровно одна запись: убираем всё и кладём победителя.
        await db.profile.clear()
        await db.profile.put(merged)
        await db.outbox.put({ path: PROFILE_PATH })
      }

      const localMeasurements = await db.bodyMeasurements.toArray()
      const mergedMeasurements = mergeRecords(localMeasurements, backup.bodyMeasurements)
      await db.bodyMeasurements.clear()
      await db.bodyMeasurements.bulkPut(mergedMeasurements)
      await db.outbox.put({ path: BODY_MEASUREMENTS_PATH })

      const localExercises = await db.customExercises.toArray()
      const mergedExercises = mergeRecords(localExercises, backup.customExercises)
      await db.customExercises.clear()
      await db.customExercises.bulkPut(mergedExercises)
      await db.outbox.put({ path: CUSTOM_EXERCISES_PATH })

      const localPrograms = await db.programs.toArray()
      const mergedPrograms = mergeRecords(localPrograms, backup.programs)
      await db.programs.clear()
      await db.programs.bulkPut(mergedPrograms)
      for (const program of mergedPrograms) {
        await db.outbox.put({ path: programPath(program.id) })
      }

      const localWorkouts = await db.workouts.toArray()
      const mergedWorkouts = mergeRecords(localWorkouts, backup.workouts)
      await db.workouts.clear()
      await db.workouts.bulkPut(mergedWorkouts)
      for (const workout of mergedWorkouts) {
        await db.outbox.put({ path: workoutPath(workout.date) })
      }

      const localGoals = await db.nutritionGoals.toArray()
      const mergedGoals = mergeRecords(localGoals, backup.nutritionGoals)
      await db.nutritionGoals.clear()
      await db.nutritionGoals.bulkPut(mergedGoals)
      await db.outbox.put({ path: NUTRITION_GOALS_PATH })

      const localFoods = await db.myFoods.toArray()
      const mergedFoods = mergeRecords(localFoods, backup.myFoods)
      await db.myFoods.clear()
      await db.myFoods.bulkPut(mergedFoods)
      await db.outbox.put({ path: NUTRITION_MY_FOODS_PATH })

      const localEntries = await db.foodEntries.toArray()
      const mergedEntries = mergeRecords(localEntries, backup.foodEntries)
      await db.foodEntries.clear()
      await db.foodEntries.bulkPut(mergedEntries)
      for (const entry of mergedEntries) {
        await db.outbox.put({ path: foodEntriesPath(entry.date) })
      }
    },
  )
}
