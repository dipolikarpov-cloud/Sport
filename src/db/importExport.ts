import { db } from './db'
import { BODY_MEASUREMENTS_PATH, PROFILE_PATH } from './layout'
import { buildBackup } from '../domain/backup'
import type { BackupData } from '../domain/backup'
import { mergeRecords, pickNewer } from '../domain/merge'

export async function exportAll(): Promise<BackupData> {
  const profile = (await db.profile.toCollection().first()) ?? null
  const bodyMeasurements = await db.bodyMeasurements.toArray()
  return buildBackup(profile, bodyMeasurements)
}

export async function importAll(backup: BackupData): Promise<void> {
  await db.transaction('rw', db.profile, db.bodyMeasurements, db.outbox, async () => {
    if (backup.profile) {
      const local = await db.profile.toCollection().first()
      const merged = local ? pickNewer(local, backup.profile) : backup.profile
      // Профиль — ровно одна запись: убираем всё и кладём победителя.
      await db.profile.clear()
      await db.profile.put(merged)
    }
    const localMeasurements = await db.bodyMeasurements.toArray()
    const mergedMeasurements = mergeRecords(localMeasurements, backup.bodyMeasurements)
    await db.bodyMeasurements.clear()
    await db.bodyMeasurements.bulkPut(mergedMeasurements)
    await db.outbox.put({ path: PROFILE_PATH })
    await db.outbox.put({ path: BODY_MEASUREMENTS_PATH })
  })
}
