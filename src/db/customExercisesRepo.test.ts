import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { CUSTOM_EXERCISES_PATH } from './layout'
import {
  archiveCustomExercise,
  createCustomExercise,
  listCustomExercises,
  updateCustomExercise,
} from './repos/customExercisesRepo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('customExercisesRepo', () => {
  it('создаёт упражнение и ставит путь в outbox', async () => {
    const e = await createCustomExercise({
      name: 'Жим',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      metric: 'weight_reps',
    })
    expect(e.id).toBeTruthy()
    expect(e.source).toBe('custom')
    expect(await db.outbox.get(CUSTOM_EXERCISES_PATH)).toBeTruthy()
    expect((await listCustomExercises()).map((x) => x.id)).toContain(e.id)
  })

  it('обновление сохраняет id и createdAt', async () => {
    const e = await createCustomExercise({
      name: 'Жим',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      metric: 'weight_reps',
    })
    const u = await updateCustomExercise(e.id, {
      name: 'Жим лёжа',
      primaryMuscles: ['chest'],
      secondaryMuscles: ['triceps'],
      metric: 'weight_reps',
    })
    expect(u.id).toBe(e.id)
    expect(u.createdAt).toBe(e.createdAt)
    expect(u.name).toBe('Жим лёжа')
    expect(u.secondaryMuscles).toEqual(['triceps'])
  })

  it('архив скрывает из списка, но не удаляет запись', async () => {
    const e = await createCustomExercise({
      name: 'Жим',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      metric: 'weight_reps',
    })
    await archiveCustomExercise(e.id)
    expect(await listCustomExercises()).toHaveLength(0)
    expect((await db.customExercises.get(e.id))?.archived).toBe(true)
    expect(await listCustomExercises(true)).toHaveLength(1)
  })
})
