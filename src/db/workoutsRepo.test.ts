import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { workoutPath } from './layout'
import {
  getActiveWorkout,
  lastSessionForExercise,
  listWorkouts,
  saveWorkout,
  softDeleteWorkout,
} from './repos/workoutsRepo'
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

  it('восстанавливает незавершённую тренировку, только если в ней что-то вписано', async () => {
    await saveWorkout(session({ finishedAt: undefined }))
    expect(await getActiveWorkout()).toBeUndefined()

    const filled = [{ id: 'e1', exerciseId: 'bench', exerciseNameSnapshot: 'Жим', sets: [{ id: 's1', index: 0, isExtra: false, reps: 8 }] }]
    await saveWorkout(session({ finishedAt: undefined, exercises: filled }))
    const active = await getActiveWorkout()
    expect(active?.id).toBe('w1')
    expect(active?.finishedAt).toBeUndefined()

    await saveWorkout({ ...active!, finishedAt: ISO })
    expect(await getActiveWorkout()).toBeUndefined()
    expect(await listWorkouts()).toHaveLength(1)
  })

  it('удаление ставит tombstone и путь в outbox, из списков пропадает', async () => {
    await saveWorkout(session())
    await db.outbox.clear()
    await softDeleteWorkout('w1')
    const stored = await db.workouts.get('w1')
    expect(stored?.deletedAt).toBeTruthy()
    expect(stored?.updatedAt).toBe(stored?.deletedAt)
    expect(await db.outbox.get('workouts/2026/2026-12.json')).toBeTruthy()
    expect(await listWorkouts()).toHaveLength(0)
  })

  it('lastSessionForExercise находит по мульти-индексу', async () => {
    await saveWorkout(session({ id: 'old', date: '2026-12-09' }))
    await saveWorkout(session({ id: 'new', date: '2026-12-10' }))
    const last = await lastSessionForExercise('bench')
    expect(last?.id).toBe('new')
  })
})

describe('перенос тренировки в другой месяц', () => {
  it('ставит в outbox и новый, и прежний файл месяца', async () => {
    await saveWorkout(session({ date: '2026-11-30' }))
    await db.outbox.clear()
    const moved = await saveWorkout({ ...(await db.workouts.get('w1'))!, date: '2026-12-01' })
    expect(moved.date).toBe('2026-12-01')
    expect(await db.outbox.get('workouts/2026/2026-12.json')).toBeTruthy()
    expect(await db.outbox.get('workouts/2026/2026-11.json')).toBeTruthy()
  })
})

describe('синхронизация удалений и переносов', () => {
  it('удалённая тренировка уходит в файл месяца с deletedAt и не воскресает от старой копии', async () => {
    const { resolvePath } = await import('../sync/layout')
    const old = await saveWorkout(session({ updatedAt: ISO }))
    await softDeleteWorkout('w1')
    const spec = resolvePath('workouts/2026/2026-12.json')!
    const fileRecords = (await spec.read()) as WorkoutSession[]
    expect(fileRecords[0].deletedAt).toBeTruthy()
    await spec.merge([{ ...old, updatedAt: ISO }])
    expect((await db.workouts.get('w1'))?.deletedAt).toBeTruthy()
  })

  it('старая копия из прежнего месяца не перезаписывает перенесённую тренировку', async () => {
    const { resolvePath } = await import('../sync/layout')
    await saveWorkout(session({ date: '2026-11-30', updatedAt: ISO }))
    const oldCopy = (await db.workouts.get('w1'))!
    await saveWorkout({ ...oldCopy, date: '2026-12-01' })
    await resolvePath('workouts/2026/2026-11.json')!.merge([{ ...oldCopy, updatedAt: ISO }])
    expect((await db.workouts.get('w1'))?.date).toBe('2026-12-01')
    const novFile = await resolvePath('workouts/2026/2026-11.json')!.read()
    expect(novFile).toHaveLength(0)
  })
})
