import { db } from '../db'
import { CUSTOM_EXERCISES_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import { normalizeExerciseMuscles } from '../../domain/muscleIds'
import type { Equipment, Exercise, ExerciseMetric } from '../../domain/types'

export interface CustomExerciseInput {
  name: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  metric: ExerciseMetric
  equipment?: Equipment
  description?: string
}

export async function listCustomExercises(includeArchived = false): Promise<Exercise[]> {
  const all = await db.customExercises.toArray()
  return all
    .filter((e) => !e.deletedAt && (includeArchived || !e.archived))
    .map(normalizeExerciseMuscles)
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export async function getCustomExercise(id: string): Promise<Exercise | undefined> {
  const e = await db.customExercises.get(id)
  return e && normalizeExerciseMuscles(e)
}

export async function createCustomExercise(input: CustomExerciseInput): Promise<Exercise> {
  const now = nowIso()
  const record: Exercise = {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    deviceId: getDeviceId(),
    source: 'custom',
    name: input.name.trim(),
    primaryMuscles: input.primaryMuscles,
    secondaryMuscles: input.secondaryMuscles,
    metric: input.metric,
    equipment: input.equipment || undefined,
    description: input.description || undefined,
  }
  await db.transaction('rw', db.customExercises, db.outbox, async () => {
    await db.customExercises.put(record)
    await db.outbox.put({ path: CUSTOM_EXERCISES_PATH })
  })
  return record
}

export async function updateCustomExercise(id: string, input: CustomExerciseInput): Promise<Exercise> {
  const existing = await db.customExercises.get(id)
  if (!existing) throw new Error('Упражнение не найдено')
  const record: Exercise = {
    ...existing,
    name: input.name.trim(),
    primaryMuscles: input.primaryMuscles,
    secondaryMuscles: input.secondaryMuscles,
    metric: input.metric,
    equipment: input.equipment || undefined,
    description: input.description || undefined,
    updatedAt: nowIso(),
    deviceId: getDeviceId(),
  }
  await db.transaction('rw', db.customExercises, db.outbox, async () => {
    await db.customExercises.put(record)
    await db.outbox.put({ path: CUSTOM_EXERCISES_PATH })
  })
  return record
}

// «Удаление» = архив: запись остаётся, скрывается из списков.
export async function archiveCustomExercise(id: string): Promise<void> {
  const existing = await db.customExercises.get(id)
  if (!existing) return
  const record: Exercise = {
    ...existing,
    archived: true,
    updatedAt: nowIso(),
    deviceId: getDeviceId(),
  }
  await db.transaction('rw', db.customExercises, db.outbox, async () => {
    await db.customExercises.put(record)
    await db.outbox.put({ path: CUSTOM_EXERCISES_PATH })
  })
}
