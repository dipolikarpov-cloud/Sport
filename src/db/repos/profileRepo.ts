import { db } from '../db'
import { PROFILE_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import type { Level, Profile, Sex } from '../../domain/types'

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
