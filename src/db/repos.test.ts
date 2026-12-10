import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { getProfile, upsertProfile } from './repos/profileRepo'
import {
  addMeasurement,
  latestMeasurement,
  listMeasurements,
  softDeleteMeasurement,
} from './repos/bodyMeasurementsRepo'
import { createCustomExercise, listCustomExercises } from './repos/customExercisesRepo'
import { listPrograms, saveProgram } from './repos/programsRepo'
import { listWorkouts, saveWorkout } from './repos/workoutsRepo'
import { exportAll, importAll } from './importExport'
import { BODY_MEASUREMENTS_PATH, PROFILE_PATH } from './layout'
import type { Profile, Program, WorkoutSession } from '../domain/types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('profileRepo', () => {
  it('создаёт профиль и ставит путь в outbox', async () => {
    const p = await upsertProfile({
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    expect(p.id).toBeTruthy()
    expect(await db.outbox.get(PROFILE_PATH)).toBeTruthy()
    expect(await getProfile()).toEqual(p)
  })

  it('обновление сохраняет id и createdAt', async () => {
    const p1 = await upsertProfile({
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    const p2 = await upsertProfile({
      name: 'Иван Петров',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 181,
      level: 'advanced',
    })
    expect(p2.id).toBe(p1.id)
    expect(p2.createdAt).toBe(p1.createdAt)
    expect(p2.name).toBe('Иван Петров')
  })
})

describe('bodyMeasurementsRepo', () => {
  it('возвращает последний вес и сортирует по дате убыванию', async () => {
    await addMeasurement({ weightKg: 80, date: '2026-01-01' })
    await addMeasurement({ weightKg: 82, date: '2026-02-01' })
    expect((await latestMeasurement())?.weightKg).toBe(82)
    const list = await listMeasurements()
    expect(list[0].date).toBe('2026-02-01')
    expect(list).toHaveLength(2)
    expect(await db.outbox.get(BODY_MEASUREMENTS_PATH)).toBeTruthy()
  })

  it('мягкое удаление ставит deletedAt и скрывает из списка', async () => {
    const m = await addMeasurement({ weightKg: 80, date: '2026-01-01' })
    await softDeleteMeasurement(m.id)
    expect(await listMeasurements()).toHaveLength(0)
    expect((await db.bodyMeasurements.get(m.id))?.deletedAt).toBeTruthy()
  })
})

describe('importExport', () => {
  it('экспорт → очистка → импорт возвращает данные', async () => {
    await upsertProfile({
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    await addMeasurement({ weightKg: 80, date: '2026-01-01' })
    const backup = await exportAll()

    await db.profile.clear()
    await db.bodyMeasurements.clear()

    await importAll(backup)
    expect(await getProfile()).toBeTruthy()
    expect(await listMeasurements()).toHaveLength(1)
  })

  it('профиль — одна запись: при разных id остаётся победитель по pickNewer', async () => {
    await upsertProfile({
      name: 'Локальный',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    const backupProfile: Profile = {
      id: 'backup-id',
      createdAt: '2026-01-01T00:00:00+03:00',
      updatedAt: '2099-01-01T00:00:00+03:00',
      deviceId: 'd',
      name: 'Из бэкапа',
      sex: 'male',
      birthDate: '1991-02-02',
      heightCm: 185,
      level: 'advanced',
    }
    await importAll({
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00+03:00',
      profile: backupProfile,
      bodyMeasurements: [],
      customExercises: [],
      programs: [],
      workouts: [],
      nutritionGoals: [],
      foodEntries: [],
      myFoods: [],
    })
    const all = await db.profile.toArray()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe('backup-id')
    expect(all[0].name).toBe('Из бэкапа')
  })

  it('экспорт → очистка → импорт возвращает программы и свои упражнения', async () => {
    await upsertProfile({
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    const exercise = await createCustomExercise({
      name: 'Жим',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      metric: 'weight_reps',
    })
    const program: Program = {
      id: 'prog-1',
      createdAt: '2026-01-01T00:00:00+03:00',
      updatedAt: '2026-01-01T00:00:00+03:00',
      deviceId: 'd',
      source: 'custom',
      name: 'Сила',
      days: [
        {
          id: 'day-1',
          name: 'День 1',
          exercises: [{ id: 'pe-1', exerciseId: exercise.id, sets: 3, repsMin: 8, repsMax: 12, restSec: 90 }],
        },
      ],
    }
    await saveProgram(program)
    const backup = await exportAll()
    expect(backup.customExercises).toHaveLength(1)
    expect(backup.programs).toHaveLength(1)

    await db.profile.clear()
    await db.bodyMeasurements.clear()
    await db.customExercises.clear()
    await db.programs.clear()

    await importAll(backup)
    expect(await listCustomExercises()).toHaveLength(1)
    const programs = await listPrograms()
    expect(programs).toHaveLength(1)
    expect(programs[0].days[0].exercises[0].exerciseId).toBe(exercise.id)
  })

  it('экспорт → очистка → импорт возвращает тренировки', async () => {
    await upsertProfile({
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    const workout: WorkoutSession = {
      id: 'w-1',
      createdAt: '2026-12-10T10:00:00+03:00',
      updatedAt: '2026-12-10T10:00:00+03:00',
      deviceId: 'd',
      date: '2026-12-10',
      startedAt: '2026-12-10T10:00:00+03:00',
      finishedAt: '2026-12-10T11:00:00+03:00',
      exerciseIds: ['e-1'],
      exercises: [
        {
          id: 'se-1',
          exerciseId: 'e-1',
          exerciseNameSnapshot: 'Жим',
          sets: [
            { id: 'ps-1', index: 0, isExtra: false, weightKg: 60, reps: 10, completedAt: '2026-12-10T10:05:00+03:00' },
          ],
        },
      ],
    }
    await saveWorkout(workout)
    const backup = await exportAll()
    expect(backup.workouts).toHaveLength(1)

    await db.workouts.clear()
    await importAll(backup)
    const workouts = await listWorkouts()
    expect(workouts).toHaveLength(1)
    expect(workouts[0].id).toBe('w-1')
  })
})
