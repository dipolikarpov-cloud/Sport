import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { NUTRITION_GOALS_PATH, NUTRITION_MY_FOODS_PATH } from './layout'
import {
  copyDay,
  copyMeal,
  addEntry,
  listForDate,
  softDeleteEntry,
  updateEntry,
} from './repos/foodEntriesRepo'
import { listGoals, saveGoal } from './repos/nutritionGoalsRepo'
import { listMyFoods, saveMyFood, softDeleteMyFood } from './repos/myFoodsRepo'
import { exportAll, importAll } from './importExport'
import { parseBackup, serializeBackup } from '../domain/backup'
import { todayLocalDate } from '../domain/date'
import type { EntryInput } from './repos/foodEntriesRepo'
import type { SaveGoalInput } from './repos/nutritionGoalsRepo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const goalInput: SaveGoalInput = {
  mode: 'bulk',
  activityLevel: 'moderate',
  targetKcal: 3000,
  proteinG: 150,
  fatG: 80,
  carbsG: 400,
  method: 'formula',
  basedOnWeightKg: 80,
}

function entry(date: string, meal: EntryInput['meal'], name: string, kcal: number): EntryInput {
  return { date, meal, name, kcal, proteinG: 10, fatG: 5, carbsG: 20, source: 'manual' }
}

describe('nutritionGoalsRepo', () => {
  it('сохранение создаёт норму на сегодня и ставит путь в outbox', async () => {
    const g = await saveGoal(goalInput)
    expect(g.effectiveFrom).toBe(todayLocalDate())
    expect(await db.outbox.get(NUTRITION_GOALS_PATH)).toBeTruthy()
  })

  it('повторное сохранение в тот же день обновляет запись, а не плодит новую', async () => {
    const first = await saveGoal(goalInput)
    const second = await saveGoal({ ...goalInput, targetKcal: 2800 })
    expect(second.id).toBe(first.id)
    expect(second.createdAt).toBe(first.createdAt)
    const list = await listGoals()
    expect(list).toHaveLength(1)
    expect(list[0].targetKcal).toBe(2800)
  })
})

describe('foodEntriesRepo', () => {
  it('запись 31.12 уходит в файл декабря, 01.01 — в файл января', async () => {
    await addEntry(entry('2026-12-31', 'lunch', 'Рис', 300))
    await addEntry(entry('2027-01-01', 'lunch', 'Гречка', 320))
    expect(await db.outbox.get('nutrition/entries/2026/2026-12.json')).toBeTruthy()
    expect(await db.outbox.get('nutrition/entries/2027/2027-01.json')).toBeTruthy()
  })

  it('мягкое удаление скрывает запись, но оставляет её с deletedAt', async () => {
    const e = await addEntry(entry('2026-05-05', 'dinner', 'Курица', 400))
    await softDeleteEntry(e.id)
    expect(await listForDate('2026-05-05')).toHaveLength(0)
    expect((await db.foodEntries.get(e.id))?.deletedAt).toBeTruthy()
  })

  it('правка не меняет дату записи', async () => {
    const e = await addEntry(entry('2026-05-05', 'dinner', 'Курица', 400))
    const updated = await updateEntry(e.id, { kcal: 450 })
    expect(updated?.kcal).toBe(450)
    expect(updated?.date).toBe('2026-05-05')
  })

  it('copyDay копирует весь день с новыми id и source copy', async () => {
    await addEntry(entry('2026-05-04', 'breakfast', 'Овсянка', 350))
    await addEntry(entry('2026-05-04', 'dinner', 'Рыба', 500))
    const n = await copyDay('2026-05-04', '2026-05-05')
    expect(n).toBe(2)
    const copies = await listForDate('2026-05-05')
    expect(copies.map((c) => c.name).sort()).toEqual(['Овсянка', 'Рыба'])
    expect(copies.every((c) => c.source === 'copy')).toBe(true)
    const sourceIds = (await listForDate('2026-05-04')).map((c) => c.id)
    expect(copies.some((c) => sourceIds.includes(c.id))).toBe(false)
  })

  it('copyMeal копирует только один приём пищи', async () => {
    await addEntry(entry('2026-05-04', 'breakfast', 'Овсянка', 350))
    await addEntry(entry('2026-05-04', 'dinner', 'Рыба', 500))
    expect(await copyMeal('2026-05-04', 'dinner', '2026-05-06')).toBe(1)
    expect((await listForDate('2026-05-06'))[0].name).toBe('Рыба')
  })
})

describe('myFoodsRepo', () => {
  it('список пустой по умолчанию; поиск без учёта регистра; мягкое удаление', async () => {
    expect(await listMyFoods()).toHaveLength(0)
    const f = await saveMyFood({
      name: 'Творог 5%',
      per100g: { kcal: 121, proteinG: 17, fatG: 5, carbsG: 2 },
    })
    expect(await db.outbox.get(NUTRITION_MY_FOODS_PATH)).toBeTruthy()
    expect((await listMyFoods('творог')).map((x) => x.id)).toEqual([f.id])
    await softDeleteMyFood(f.id)
    expect(await listMyFoods()).toHaveLength(0)
  })
})

describe('экспорт/импорт питания', () => {
  it('экспорт → очистка → импорт возвращает нормы, записи и продукты', async () => {
    await saveGoal(goalInput)
    await addEntry(entry('2026-05-05', 'lunch', 'Рис', 300))
    await saveMyFood({ name: 'Рис', per100g: { kcal: 130, proteinG: 2.7, fatG: 0.3, carbsG: 28 } })

    const backup = parseBackup(JSON.parse(serializeBackup(await exportAll())))
    await db.delete()
    await db.open()
    await importAll(backup)

    expect(await listGoals()).toHaveLength(1)
    expect(await listForDate('2026-05-05')).toHaveLength(1)
    expect(await listMyFoods()).toHaveLength(1)
  })

  it('старый бэкап без полей питания импортируется', async () => {
    const old = parseBackup({
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00+03:00',
      profile: null,
      bodyMeasurements: [],
    })
    expect(old.nutritionGoals).toEqual([])
    expect(old.foodEntries).toEqual([])
    expect(old.myFoods).toEqual([])
    await importAll(old)
    expect(await listGoals()).toHaveLength(0)
  })
})

describe('приёмы пищи в профиле', () => {
  it('сохранение списка приёмов и старые записи после удаления приёма', async () => {
    const { upsertProfile, saveMeals, getProfile } = await import('./repos/profileRepo')
    await upsertProfile({
      name: 'Тест',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    const custom = [
      { id: 'breakfast', name: 'Завтрак' },
      { id: 'meal-x1', name: 'Перекус 2' },
      { id: 'dinner', name: 'Ужин' },
    ]
    await saveMeals(custom)
    expect((await getProfile())?.meals).toEqual(custom)
    const today = todayLocalDate()
    await addEntry({
      date: today,
      meal: 'meal-x1',
      name: 'Орехи',
      kcal: 200,
      proteinG: 5,
      fatG: 15,
      carbsG: 5,
      source: 'manual',
    })
    // «Удаляем» приём: список без него, запись остаётся в дневнике с прежним meal.
    await saveMeals(custom.filter((m) => m.id !== 'meal-x1'))
    const left = await listForDate(today)
    expect(left.map((e) => e.meal)).toEqual(['meal-x1'])
    expect(left[0].name).toBe('Орехи')
  })
})
