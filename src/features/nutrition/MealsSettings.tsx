import { useState } from 'react'
import { saveMeals } from '../../db/repos/profileRepo'
import {
  addMeal,
  cleanMealName,
  MAX_MEALS,
  MAX_MEAL_NAME,
  moveMeal,
  removeMeal,
  renameMeal,
} from '../../domain/meals'
import type { MealSlot } from '../../domain/types'
import Button from '../../ui/Button'
import styles from './MealsSettings.module.css'

interface MealsSettingsProps {
  meals: MealSlot[]
  // Сколько записей дневника уже стоит в каждом приёме (для подписи при удалении).
  countById: Record<string, number>
  onSaved?: () => void
}

// Настройка приёмов пищи: добавить, переименовать, переставить, удалить.
// Удаление не трогает записи: они остаются в дневнике в блоке «Удалённые приёмы».
export default function MealsSettings({ meals, countById, onSaved }: MealsSettingsProps) {
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function apply(next: MealSlot[]) {
    await saveMeals(next)
    setError(null)
    onSaved?.()
  }

  async function onAdd() {
    if (!cleanMealName(newName)) {
      setError(`Название от 1 до ${MAX_MEAL_NAME} символов.`)
      return
    }
    if (meals.length >= MAX_MEALS) {
      setError(`Не больше ${MAX_MEALS} приёмов.`)
      return
    }
    await apply(addMeal(meals, newName))
    setNewName('')
  }

  async function onRemove(m: MealSlot) {
    const n = countById[m.id] ?? 0
    const text =
      n > 0 ? `Удалить «${m.name}»? Записи (${n}) останутся в дневнике.` : `Удалить «${m.name}»?`
    if (!window.confirm(text)) return
    if (meals.length <= 1) {
      setError('Должен остаться хотя бы один приём.')
      return
    }
    await apply(removeMeal(meals, m.id))
  }

  return (
    <div className={styles.wrap}>
      <ul className={styles.list}>
        {meals.map((m, i) => (
          <li key={m.id} className={styles.row}>
            <input
              className={styles.name}
              defaultValue={m.name}
              maxLength={MAX_MEAL_NAME}
              aria-label={`Название приёма ${i + 1}`}
              onBlur={(e) => {
                if (e.target.value.trim() !== m.name) {
                  if (!cleanMealName(e.target.value)) {
                    e.target.value = m.name
                    setError('Название не может быть пустым.')
                    return
                  }
                  void apply(renameMeal(meals, m.id, e.target.value))
                }
              }}
            />
            <button
              type="button"
              className={styles.iconBtn}
              disabled={i === 0}
              onClick={() => apply(moveMeal(meals, i, -1))}
              aria-label="Выше"
            >
              ↑
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              disabled={i === meals.length - 1}
              onClick={() => apply(moveMeal(meals, i, 1))}
              aria-label="Ниже"
            >
              ↓
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => onRemove(m)}
              aria-label={`Удалить ${m.name}`}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <div className={styles.addRow}>
        <input
          className={styles.name}
          value={newName}
          placeholder="Новый приём, например «Второй перекус»"
          maxLength={MAX_MEAL_NAME}
          onChange={(e) => setNewName(e.target.value)}
          aria-label="Название нового приёма"
        />
        <Button onClick={onAdd} disabled={!newName.trim()}>
          Добавить
        </Button>
      </div>
      {error && <p className={styles.error}>{error}</p>}
    </div>
  )
}
