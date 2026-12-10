import { db } from '../db'
import { PROFILE_PATH, programPath } from '../layout'
import { getDeviceId, nowIso } from '../../domain/base'
import type { Program } from '../../domain/types'

export async function listPrograms(includeArchived = false): Promise<Program[]> {
  const all = await db.programs.toArray()
  return all
    .filter((p) => !p.deletedAt && (includeArchived || !p.archived))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export async function getProgram(id: string): Promise<Program | undefined> {
  return db.programs.get(id)
}

// Upsert программы целиком: обновляет updatedAt/deviceId, путь файла в outbox.
export async function saveProgram(program: Program): Promise<Program> {
  const record: Program = { ...program, updatedAt: nowIso(), deviceId: getDeviceId() }
  await db.transaction('rw', db.programs, db.outbox, async () => {
    await db.programs.put(record)
    await db.outbox.put({ path: programPath(record.id) })
  })
  return record
}

// «Удаление» = архив. Если программа была активной — сбросить активную.
export async function archiveProgram(id: string): Promise<void> {
  const program = await db.programs.get(id)
  if (!program) return
  const archived: Program = {
    ...program,
    archived: true,
    updatedAt: nowIso(),
    deviceId: getDeviceId(),
  }
  await db.transaction('rw', db.programs, db.profile, db.outbox, async () => {
    await db.programs.put(archived)
    await db.outbox.put({ path: programPath(id) })
    const profile = await db.profile.toCollection().first()
    if (profile && profile.activeProgramId === id) {
      const cleared = { ...profile, activeProgramId: undefined, updatedAt: nowIso(), deviceId: getDeviceId() }
      await db.profile.put(cleared)
      await db.outbox.put({ path: PROFILE_PATH })
    }
  })
}
