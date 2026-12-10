import { db } from '../db'
import { BODY_MEASUREMENTS_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import { todayLocalDate } from '../../domain/date'
import type { BodyMeasurement } from '../../domain/types'

export interface AddMeasurementInput {
  weightKg: number
  date?: string
}

export async function listMeasurements(): Promise<BodyMeasurement[]> {
  const all = await db.bodyMeasurements.toArray()
  return all
    .filter((m) => !m.deletedAt)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)))
}

export async function latestMeasurement(): Promise<BodyMeasurement | undefined> {
  const list = await listMeasurements()
  return list[0]
}

export async function addMeasurement(input: AddMeasurementInput): Promise<BodyMeasurement> {
  const now = nowIso()
  const record: BodyMeasurement = {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    deviceId: getDeviceId(),
    date: input.date ?? todayLocalDate(),
    weightKg: input.weightKg,
  }
  await db.transaction('rw', db.bodyMeasurements, db.outbox, async () => {
    await db.bodyMeasurements.put(record)
    await db.outbox.put({ path: BODY_MEASUREMENTS_PATH })
  })
  return record
}

// Мягкое удаление: запись остаётся, ставится deletedAt.
export async function softDeleteMeasurement(id: string): Promise<void> {
  const existing = await db.bodyMeasurements.get(id)
  if (!existing) return
  const record: BodyMeasurement = {
    ...existing,
    deletedAt: nowIso(),
    updatedAt: nowIso(),
    deviceId: getDeviceId(),
  }
  await db.transaction('rw', db.bodyMeasurements, db.outbox, async () => {
    await db.bodyMeasurements.put(record)
    await db.outbox.put({ path: BODY_MEASUREMENTS_PATH })
  })
}
