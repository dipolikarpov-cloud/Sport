import { db } from '../db'
import { PROFILE_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import type { Level, MealSlot, Profile, Sex } from '../../domain/types'

export interface ProfileInput {
  name: string
  sex: Sex
  birthDate: string
  heightCm: number
  level: Level
  activeProgramId?: string
}

export async function getProfile(): Promise<Profile | undefined> {
  return db.profile.toCollection().first()
}

export async function upsertProfile(input: ProfileInput): Promise<Profile> {
  const existing = await db.profile.toCollection().first()
  const now = nowIso()
  const record: Profile = existing
    ? { ...existing, ...input, updatedAt: now, deviceId: getDeviceId() }
    : { id: newId(), createdAt: now, updatedAt: now, deviceId: getDeviceId(), ...input }

  await db.transaction('rw', db.profile, db.outbox, async () => {
    await db.profile.put(record)
    await db.outbox.put({ path: PROFILE_PATH })
  })
  return record
}

// Ставит (или сбрасывает, если undefined) активную программу в профиле.
export async function setActiveProgram(activeProgramId?: string): Promise<Profile> {
  const existing = await db.profile.toCollection().first()
  if (!existing) throw new Error('Профиль не найден')
  const record: Profile = {
    ...existing,
    activeProgramId,
    updatedAt: nowIso(),
    deviceId: getDeviceId(),
  }
  await db.transaction('rw', db.profile, db.outbox, async () => {
    await db.profile.put(record)
    await db.outbox.put({ path: PROFILE_PATH })
  })
  return record
}

// Список приёмов пищи. Хранится в профиле, поэтому синхронизируется вместе с ним.
export async function saveMeals(meals: MealSlot[]): Promise<Profile> {
  const existing = await db.profile.toCollection().first()
  if (!existing) throw new Error('Профиль не найден')
  const record: Profile = { ...existing, meals, updatedAt: nowIso(), deviceId: getDeviceId() }
  await db.transaction('rw', db.profile, db.outbox, async () => {
    await db.profile.put(record)
    await db.outbox.put({ path: PROFILE_PATH })
  })
  return record
}
