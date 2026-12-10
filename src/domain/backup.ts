import { z } from 'zod'
import { nowIso } from './base'
import { bodyMeasurementSchema, profileSchema } from './schemas'
import type { BodyMeasurement, Profile } from './types'

export const SCHEMA_VERSION = 1

export interface BackupData {
  schemaVersion: number
  exportedAt: string
  profile: Profile | null
  bodyMeasurements: BodyMeasurement[]
}

const backupSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string().min(1),
  profile: profileSchema.nullable(),
  bodyMeasurements: z.array(bodyMeasurementSchema),
})

export function buildBackup(
  profile: Profile | null,
  bodyMeasurements: BodyMeasurement[],
): BackupData {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    profile,
    bodyMeasurements,
  }
}

export function serializeBackup(backup: BackupData): string {
  return JSON.stringify(backup, null, 2)
}

export function parseBackup(input: unknown): BackupData {
  const result = backupSchema.safeParse(input)
  if (!result.success) {
    throw new Error('Неверный формат файла резервной копии')
  }
  return result.data
}
