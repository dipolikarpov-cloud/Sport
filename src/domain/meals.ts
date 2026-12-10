// Настраиваемые приёмы пищи. Удаление приёма не трогает записи дневника: они остаются с прежним id.
import { newId } from './base'
import type { MealSlot } from './types'

export const DEFAULT_MEALS: MealSlot[] = [
  { id: 'breakfast', name: 'Завтрак' },
  { id: 'lunch', name: 'Обед' },
  { id: 'dinner', name: 'Ужин' },
  { id: 'snack', name: 'Перекус' },
]

export const MAX_MEALS = 10
export const MAX_MEAL_NAME = 40

export function activeMeals(meals?: MealSlot[]): MealSlot[] {
  return meals && meals.length > 0 ? meals : DEFAULT_MEALS
}

export function cleanMealName(name: string): string | null {
  const t = name.trim()
  return t.length > 0 && t.length <= MAX_MEAL_NAME ? t : null
}

export function addMeal(meals: MealSlot[], name: string): MealSlot[] {
  const clean = cleanMealName(name)
  if (!clean || meals.length >= MAX_MEALS) return meals
  return [...meals, { id: `meal-${newId().slice(0, 8)}`, name: clean }]
}

export function renameMeal(meals: MealSlot[], id: string, name: string): MealSlot[] {
  const clean = cleanMealName(name)
  if (!clean) return meals
  return meals.map((m) => (m.id === id ? { ...m, name: clean } : m))
}

// Последний приём удалить нельзя: день без приёмов не сможет принять запись.
export function removeMeal(meals: MealSlot[], id: string): MealSlot[] {
  if (meals.length <= 1) return meals
  return meals.filter((m) => m.id !== id)
}

export function moveMeal(meals: MealSlot[], index: number, delta: -1 | 1): MealSlot[] {
  const to = index + delta
  if (to < 0 || to >= meals.length) return meals
  const next = [...meals]
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item)
  return next
}
