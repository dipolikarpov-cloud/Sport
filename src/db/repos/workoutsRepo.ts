import { db } from '../db'
import { workoutPath } from '../layout'
import { getDeviceId, nowIso } from '../../domain/base'
import { findLastSessionForDay, findLastSessionForExercise, sessionHasData } from '../../domain/workouts'
import type { WorkoutSession } from '../../domain/types'

export async function getActiveWorkout(): Promise<WorkoutSession | undefined> {
  const sessions = await db.workouts
    .filter((s) => !s.deletedAt && !s.finishedAt && sessionHasData(s))
    .toArray()
  return sessions[0]
}

export async function listWorkouts(): Promise<WorkoutSession[]> {
  const sessions = await db.workouts.filter((s) => !s.deletedAt && !!s.finishedAt).toArray()
  return sessions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)))
}

export async function getWorkout(id: string): Promise<WorkoutSession | undefined> {
  return db.workouts.get(id)
}

// Каждое действие сразу в IndexedDB; путь файла по месяцу — в outbox.
export async function saveWorkout(session: WorkoutSession): Promise<WorkoutSession> {
  const record: WorkoutSession = { ...session, updatedAt: nowIso(), deviceId: getDeviceId() }
  await db.transaction('rw', db.workouts, db.outbox, async () => {
    const before = await db.workouts.get(record.id)
    await db.workouts.put(record)
    await db.outbox.put({ path: workoutPath(record.date) })
    // Дату перенесли в другой месяц — прежний файл тоже надо переписать.
    if (before && workoutPath(before.date) !== workoutPath(record.date)) {
      await db.outbox.put({ path: workoutPath(before.date) })
    }
  })
  return record
}

// Последняя завершённая тренировка с этим упражнением (через мульти-индекс *exerciseIds).
export async function lastSessionForExercise(exerciseId: string): Promise<WorkoutSession | undefined> {
  const sessions = await db.workouts.where('exerciseIds').equals(exerciseId).toArray()
  return findLastSessionForExercise(sessions, exerciseId)
}

export async function lastSessionForDay(programId: string, programDayId: string): Promise<WorkoutSession | undefined> {
  const sessions = await db.workouts.toArray()
  return findLastSessionForDay(sessions, programId, programDayId)
}

// Мягкое удаление (tombstone): запись остаётся с deletedAt и уходит в синхронизацию,
// чтобы удаление дошло до репозитория данных и других устройств.
export async function softDeleteWorkout(id: string): Promise<void> {
  const existing = await db.workouts.get(id)
  if (!existing || existing.deletedAt) return
  const now = nowIso()
  const record: WorkoutSession = { ...existing, deletedAt: now, updatedAt: now, deviceId: getDeviceId() }
  await db.transaction('rw', db.workouts, db.outbox, async () => {
    await db.workouts.put(record)
    await db.outbox.put({ path: workoutPath(record.date) })
  })
}
