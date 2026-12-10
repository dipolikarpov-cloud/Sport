import { db } from '../db'
import { NUTRITION_GOALS_PATH } from '../layout'
import { getDeviceId, newId, nowIso } from '../../domain/base'
import { goalForDate } from '../../domain/nutrition'
import { todayLocalDate } from '../../domain/date'
import type { NutritionGoal } from '../../domain/types'

export type SaveGoalInput = Omit<
  NutritionGoal,
  'id' | 'createdAt' | 'updatedAt' | 'deviceId' | 'deletedAt' | 'effectiveFrom'
>

export async function listGoals(): Promise<NutritionGoal[]> {
  const all = await db.nutritionGoals.toArray()
  return all
    .filter((g) => !g.deletedAt)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : a.effectiveFrom > b.effectiveFrom ? -1 : 0))
}

export async function currentGoal(): Promise<NutritionGoal | undefined> {
  return goalForDate(await listGoals(), todayLocalDate())
}

// Каждое сохранение — новая норма с effectiveFrom = сегодня. Если сегодняшняя уже есть — обновляем её.
// Прошлые дни не пересчитываются: у каждой записи дня своя норма через goalForDate.
export async function saveGoal(input: SaveGoalInput): Promise<NutritionGoal> {
  const today = todayLocalDate()
  const now = nowIso()
  const existing = (await listGoals()).find((g) => g.effectiveFrom === today)
  const record: NutritionGoal = existing
    ? { ...existing, ...input, updatedAt: now, deviceId: getDeviceId() }
    : {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        deviceId: getDeviceId(),
        effectiveFrom: today,
        ...input,
      }
  await db.transaction('rw', db.nutritionGoals, db.outbox, async () => {
    await db.nutritionGoals.put(record)
    await db.outbox.put({ path: NUTRITION_GOALS_PATH })
  })
  return record
}
