import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { workoutPath } from './layout'
import { getActiveWorkout, lastSessionForExercise, listWorkouts, saveWorkout } from './repos/workoutsRepo'
import type { WorkoutSession } from '../domain/types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const ISO = '2026-12-10T10:00:00+03:00'

function session(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: 'w1',
    createdAt: ISO,
    updatedAt: ISO,
    deviceId: 'd',
    date: '2026-12-10',
    startedAt: ISO,
    finishedAt: '2026-12-10T11:00:00+03:00',
    exerciseIds: ['bench'],
    exercises: [{ id: 'e1', exerciseId: 'bench', exerciseNameSnapshot: 'Жим', sets: [] }],
    ...overrides,
  }
}

describe('workoutPath', () => {
  it('путь файла по локальному месяцу', () => {
    expect(workoutPath('2026-12-10')).toBe('workouts/2026/2026-12.json')
    expect(workoutPath('2026-01-05')).toBe('workouts/2026/2026-01.json')
  })
})

describe('workoutsRepo', () => {
  it('сохраняет тренировку и ставит путь по месяцу в outbox', async () => {
    const s = await saveWorkout(session())
    expect((await db.workouts.get(s.id))?.id).toBe('w1')
    expect(await db.outbox.get('workouts/2026/2026-12.json')).toBeTruthy()
  })

  it('восстанавливает незавершённую тренировку', async () => {
    await saveWorkout(session({ finishedAt: undefined }))
    const active = await getActiveWorkout()
    expect(active?.id).toBe('w1')
    expect(active?.finishedAt).toBeUndefined()

    await saveWorkout({ ...active!, finishedAt: ISO })
    expect(await getActiveWorkout()).toBeUndefined()
    expect(await listWorkouts()).toHaveLength(1)
  })

  it('lastSessionForExercise находит по мульти-индексу', async () => {
    await saveWorkout(session({ id: 'old', date: '2026-12-09' }))
    await saveWorkout(session({ id: 'new', date: '2026-12-10' }))
    const last = await lastSessionForExercise('bench')
    expect(last?.id).toBe('new')
  })
})
