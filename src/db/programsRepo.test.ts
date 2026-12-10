import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { PROFILE_PATH, programPath } from './layout'
import { archiveProgram, listPrograms, saveProgram } from './repos/programsRepo'
import { setActiveProgram, upsertProfile } from './repos/profileRepo'
import { cloneProgram } from '../domain/programs'
import type { Program } from '../domain/types'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'p1',
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    source: 'custom',
    name: 'Сила',
    days: [
      {
        id: 'day1',
        name: 'День 1',
        exercises: [{ id: 'ex1', exerciseId: 'builtin:bench', sets: 3, repsMin: 8, repsMax: 12, restSec: 90 }],
      },
    ],
    ...overrides,
  }
}

describe('programsRepo', () => {
  it('saveProgram сохраняет и ставит путь в outbox', async () => {
    const p = await saveProgram(makeProgram())
    expect((await db.programs.get(p.id))?.name).toBe('Сила')
    expect(await db.outbox.get(programPath(p.id))).toBeTruthy()
  })

  it('saveProgram обновляет updatedAt, сохраняя id и createdAt', async () => {
    const p = makeProgram()
    const s1 = await saveProgram(p)
    const s2 = await saveProgram({ ...s1, name: 'Сила 2' })
    expect(s2.id).toBe(p.id)
    expect(s2.createdAt).toBe(p.createdAt)
    expect(s2.name).toBe('Сила 2')
  })

  it('архив скрывает программу и сбрасывает активную', async () => {
    await upsertProfile({ name: 'Иван', sex: 'male', birthDate: '1990-01-01', heightCm: 180, level: 'beginner' })
    const p = await saveProgram(makeProgram())
    await setActiveProgram(p.id)
    await archiveProgram(p.id)
    expect(await listPrograms()).toHaveLength(0)
    expect((await db.programs.get(p.id))?.archived).toBe(true)
    expect((await db.profile.toCollection().first())?.activeProgramId).toBeUndefined()
    expect(await db.outbox.get(PROFILE_PATH)).toBeTruthy()
  })

  it('создание на основе даёт отдельную программу с новыми id', async () => {
    const source = await saveProgram(makeProgram())
    const copy = cloneProgram(source)
    await saveProgram(copy)
    const list = await listPrograms()
    expect(list).toHaveLength(2)
    expect(copy.id).not.toBe(source.id)
    expect(copy.basedOnProgramId).toBe(source.id)
    expect(list.map((p) => p.id)).toEqual(expect.arrayContaining([source.id, copy.id]))
  })
})
