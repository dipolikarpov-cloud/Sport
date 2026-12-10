import { describe, expect, it } from 'vitest'
import {
  activeMeals,
  addMeal,
  DEFAULT_MEALS,
  moveMeal,
  removeMeal,
  renameMeal,
  MAX_MEALS,
} from './meals'

describe('приёмы пищи', () => {
  it('без настроек — стандартные четыре', () => {
    expect(activeMeals(undefined).map((m) => m.name)).toEqual([
      'Завтрак',
      'Обед',
      'Ужин',
      'Перекус',
    ])
    expect(activeMeals([])).toEqual(DEFAULT_MEALS)
  })

  it('добавляет приём с уникальным id, обрезает пробелы, отбрасывает пустое имя', () => {
    const a = addMeal(DEFAULT_MEALS, '  Второй перекус ')
    expect(a).toHaveLength(5)
    expect(a[4].name).toBe('Второй перекус')
    expect(a[4].id.startsWith('meal-')).toBe(true)
    expect(addMeal(DEFAULT_MEALS, '   ')).toEqual(DEFAULT_MEALS)
  })

  it('лимит приёмов соблюдается', () => {
    let list = DEFAULT_MEALS
    for (let i = 0; i < 20; i++) list = addMeal(list, 'x')
    expect(list).toHaveLength(MAX_MEALS)
  })

  it('переименование сохраняет id, поэтому записи остаются в приёме', () => {
    const r = renameMeal(DEFAULT_MEALS, 'lunch', 'Обед на работе')
    expect(r.find((m) => m.id === 'lunch')?.name).toBe('Обед на работе')
    expect(renameMeal(DEFAULT_MEALS, 'lunch', '')).toEqual(DEFAULT_MEALS)
  })

  it('порядок меняется вверх и вниз, за краями ничего не происходит', () => {
    expect(moveMeal(DEFAULT_MEALS, 1, -1).map((m) => m.id)).toEqual([
      'lunch',
      'breakfast',
      'dinner',
      'snack',
    ])
    expect(moveMeal(DEFAULT_MEALS, 3, 1)).toEqual(DEFAULT_MEALS)
    expect(moveMeal(DEFAULT_MEALS, 0, -1)).toEqual(DEFAULT_MEALS)
  })

  it('удаление убирает приём, но последний удалить нельзя', () => {
    expect(removeMeal(DEFAULT_MEALS, 'snack').map((m) => m.id)).not.toContain('snack')
    expect(removeMeal([{ id: 'only', name: 'Один' }], 'only')).toHaveLength(1)
  })
})
