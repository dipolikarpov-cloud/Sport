import { db } from '../db'
import { foodEntriesPath } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import type { FoodEntry } from '../../domain/types'

export type EntryInput = Omit<FoodEntry, 'id' | 'createdAt' | 'updatedAt' | 'deviceId' | 'deletedAt'>

export async function listForDate(date: string): Promise<FoodEntry[]> {
  const all = await db.foodEntries.where('date').equals(date).toArray()
  return all
    .filter((e) => !e.deletedAt)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id.localeCompare(b.id)))
}

export async function addEntry(input: EntryInput): Promise<FoodEntry> {
  const now = nowIso()
  const record: FoodEntry = { id: newId(), createdAt: now, updatedAt: now, deviceId: getDeviceId(), ...input }
  await db.transaction('rw', db.foodEntries, db.outbox, async () => {
    await db.foodEntries.put(record)
    await db.outbox.put({ path: foodEntriesPath(record.date) })
  })
  return record
}

// Дата записи не меняется: правка остаётся в файле своего месяца.
export async function updateEntry(id: string, patch: Partial<EntryInput>): Promise<FoodEntry | undefined> {
  const existing = await db.foodEntries.get(id)
  if (!existing) return undefined
  const record: FoodEntry = { ...existing, ...patch, date: existing.date, updatedAt: nowIso(), deviceId: getDeviceId() }
  await db.transaction('rw', db.foodEntries, db.outbox, async () => {
    await db.foodEntries.put(record)
    await db.outbox.put({ path: foodEntriesPath(record.date) })
  })
  return record
}

// Мягкое удаление: запись остаётся с deletedAt.
export async function softDeleteEntry(id: string): Promise<void> {
  const existing = await db.foodEntries.get(id)
  if (!existing) return
  const now = nowIso()
  const record: FoodEntry = { ...existing, deletedAt: now, updatedAt: now, deviceId: getDeviceId() }
  await db.transaction('rw', db.foodEntries, db.outbox, async () => {
    await db.foodEntries.put(record)
    await db.outbox.put({ path: foodEntriesPath(record.date) })
  })
}

// Копирует записи приёма пищи из одного дня в другой. Копии получают новые id и source 'copy'.
export async function copyMeal(fromDate: string, meal: FoodEntry['meal'], toDate: string): Promise<number> {
  const source = (await listForDate(fromDate)).filter((e) => e.meal === meal)
  return copyEntries(source, toDate)
}

// «Повторить вчера»: весь день целиком.
export async function copyDay(fromDate: string, toDate: string): Promise<number> {
  const source = await listForDate(fromDate)
  return copyEntries(source, toDate)
}

async function copyEntries(source: FoodEntry[], toDate: string): Promise<number> {
  if (source.length === 0) return 0
  const now = nowIso()
  const deviceId = getDeviceId()
  const copies: FoodEntry[] = source.map((e) => {
    const { id: _id, deletedAt: _deleted, ...rest } = e
    return { ...rest, id: newId(), date: toDate, source: 'copy', createdAt: now, updatedAt: now, deviceId }
  })
  await db.transaction('rw', db.foodEntries, db.outbox, async () => {
    await db.foodEntries.bulkPut(copies)
    await db.outbox.put({ path: foodEntriesPath(toDate) })
  })
  return copies.length
}
