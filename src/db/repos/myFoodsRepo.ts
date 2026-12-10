import { db } from '../db'
import { NUTRITION_MY_FOODS_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import type { MyFood } from '../../domain/types'

export interface MyFoodInput {
  id?: string
  name: string
  per100g: MyFood['per100g']
  defaultGrams?: number
}

// Поиск по названию без учёта регистра.
export async function listMyFoods(query = ''): Promise<MyFood[]> {
  const q = query.trim().toLowerCase()
  const all = await db.myFoods.toArray()
  return all
    .filter((f) => !f.deletedAt && (!q || f.name.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

// Создать или обновить (если передан id существующей записи).
export async function saveMyFood(input: MyFoodInput): Promise<MyFood> {
  const existing = input.id ? await db.myFoods.get(input.id) : undefined
  const now = nowIso()
  const record: MyFood = existing
    ? { ...existing, ...input, id: existing.id, updatedAt: now, deviceId: getDeviceId() }
    : {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        deviceId: getDeviceId(),
        name: input.name,
        per100g: input.per100g,
        defaultGrams: input.defaultGrams,
      }
  await db.transaction('rw', db.myFoods, db.outbox, async () => {
    await db.myFoods.put(record)
    await db.outbox.put({ path: NUTRITION_MY_FOODS_PATH })
  })
  return record
}

export async function softDeleteMyFood(id: string): Promise<void> {
  const existing = await db.myFoods.get(id)
  if (!existing) return
  const now = nowIso()
  const record: MyFood = { ...existing, deletedAt: now, updatedAt: now, deviceId: getDeviceId() }
  await db.transaction('rw', db.myFoods, db.outbox, async () => {
    await db.myFoods.put(record)
    await db.outbox.put({ path: NUTRITION_MY_FOODS_PATH })
  })
}
