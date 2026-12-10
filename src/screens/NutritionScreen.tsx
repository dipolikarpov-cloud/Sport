import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import Page from '../components/Page'
import { StatsLink } from '../features/stats/StatsCommon'
import EmptyState from '../components/EmptyState'
import Button from '../ui/Button'
import Sheet from '../features/nutrition/Sheet'
import GoalSettings from '../features/nutrition/GoalSettings'
import EntrySheet from '../features/nutrition/EntrySheet'
import { listGoals } from '../db/repos/nutritionGoalsRepo'
import { copyDay, copyMeal, listForDate, softDeleteEntry } from '../db/repos/foodEntriesRepo'
import { latestMeasurement } from '../db/repos/bodyMeasurementsRepo'
import { addDays, formatDateRu, todayLocalDate } from '../domain/date'
import { MODE_LABELS } from '../domain/labels'
import { activeMeals } from '../domain/meals'
import { getProfile } from '../db/repos/profileRepo'
import MealsSettings from '../features/nutrition/MealsSettings'
import { goalForDate, sumDay } from '../domain/nutrition'
import type { FoodEntry, Meal } from '../domain/types'
import styles from './NutritionScreen.module.css'

type SheetState =
  { kind: 'settings' } | { kind: 'meals' } | { kind: 'entry'; meal: Meal; entry?: FoodEntry } | null

export default function NutritionScreen() {
  // Ссылка из статистики: /nutrition?date=YYYY-MM-DD открывает этот день.
  const [params] = useSearchParams()
  const [date, setDate] = useState(() => {
    const fromUrl = params.get('date')
    return fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : todayLocalDate()
  })
  const [sheet, setSheet] = useState<SheetState>(null)
  const [copyFrom, setCopyFrom] = useState<{ meal: Meal; from: string } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const goals = useLiveQuery(() => listGoals(), [])
  const profile = useLiveQuery(() => getProfile(), [], undefined)
  const meals = activeMeals(profile?.meals)
  const mealNameOf = (id: string) => meals.find((m) => m.id === id)?.name ?? 'Удалённый приём'
  const entries = useLiveQuery(() => listForDate(date), [date])
  const weight = useLiveQuery(async () => (await latestMeasurement())?.weightKg, [])

  const today = todayLocalDate()
  const goalOfDay = goals ? goalForDate(goals, date) : undefined
  const goalToday = goals ? goalForDate(goals, today) : undefined
  const totals = sumDay(entries ?? [])
  // Записи приёмов, которых больше нет в настройках: показываются отдельным блоком, не теряются.
  const knownMealIds = new Set(meals.map((m) => m.id))
  const orphanEntries = (entries ?? []).filter((e) => !knownMealIds.has(e.meal))
  const isToday = date === today
  // Баннер: норма считалась по другому весу, чем последний в журнале (сравниваем с актуальной нормой).
  const weightChanged =
    !!goalToday?.basedOnWeightKg && !!weight && Math.abs(goalToday.basedOnWeightKg - weight) >= 0.05

  async function repeatYesterday() {
    const yesterday = addDays(date, -1)
    if (
      (entries ?? []).length > 0 &&
      !window.confirm('На этот день уже есть записи. Добавить записи вчерашнего дня?')
    ) {
      return
    }
    const n = await copyDay(yesterday, date)
    setMessage(n ? `Скопировано записей: ${n}` : 'Вчера записей не было.')
  }

  async function confirmCopyMeal() {
    if (!copyFrom) return
    const n = await copyMeal(copyFrom.from, copyFrom.meal, date)
    setCopyFrom(null)
    setMessage(n ? `Скопировано записей: ${n}` : 'В этот день приёма пищи не было.')
  }

  async function removeEntry(entry: FoodEntry) {
    if (!window.confirm('Удалить запись из дневника?')) return
    await softDeleteEntry(entry.id)
  }

  return (
    <Page title="Питание" action={<StatsLink to="/stats/nutrition" />}>
      <div className={styles.dayNav}>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => setDate(addDays(date, -1))}
          aria-label="Предыдущий день"
        >
          ‹
        </button>
        <label className={styles.dateLabel}>
          <span>{isToday ? 'Сегодня' : formatDateRu(date)}</span>
          <input
            type="date"
            className={styles.dateInput}
            value={date}
            aria-label="Выбрать дату"
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => setDate(addDays(date, 1))}
          aria-label="Следующий день"
        >
          ›
        </button>
      </div>
      {!isToday && (
        <button type="button" className={styles.linkBtn} onClick={() => setDate(today)}>
          К сегодня
        </button>
      )}

      {goals !== undefined && !goalToday && (
        <EmptyState
          title="Настройте питание"
          description="Укажите режим и уровень активности — посчитаем норму ккал и БЖУ."
        >
          <Button onClick={() => setSheet({ kind: 'settings' })}>Настроить</Button>
        </EmptyState>
      )}

      {weightChanged && (
        <button
          type="button"
          className={styles.banner}
          onClick={() => setSheet({ kind: 'settings' })}
        >
          Вес изменился, пересчитать норму?
        </button>
      )}

      {goalOfDay ? (
        <button
          type="button"
          className={styles.goalLine}
          onClick={() => setSheet({ kind: 'settings' })}
        >
          {MODE_LABELS[goalOfDay.mode]} · {goalOfDay.targetKcal} ккал
        </button>
      ) : (
        goals !== undefined &&
        goalToday && <p className={styles.goalLine}>Норма на этот день не задана</p>
      )}

      {goalOfDay && (
        <section className={styles.summary} aria-label="Сводка дня">
          <Bar
            label="Всего"
            value={totals.kcal}
            target={goalOfDay.targetKcal}
            kind="kcal"
            unit="ккал"
          />
          <div className={styles.macros}>
            <Bar
              label="Б"
              value={totals.proteinG}
              target={goalOfDay.proteinG}
              kind="macro"
              unit="г"
            />
            <Bar label="Ж" value={totals.fatG} target={goalOfDay.fatG} kind="macro" unit="г" />
            <Bar label="У" value={totals.carbsG} target={goalOfDay.carbsG} kind="macro" unit="г" />
          </div>
        </section>
      )}

      {message && (
        <p className={styles.message} onClick={() => setMessage(null)}>
          {message}
        </p>
      )}

      {meals.map(({ id: meal, name: mealName }) => {
        const list = (entries ?? []).filter((e) => e.meal === meal)
        const mealKcal = sumDay(list).kcal
        return (
          <section key={meal} className={styles.meal}>
            <header className={styles.mealHeader}>
              <div>
                <h2 className={styles.mealTitle}>{mealName}</h2>
                <span className={styles.mealKcal}>{mealKcal} ккал</span>
              </div>
              <button
                type="button"
                className={styles.addBtn}
                onClick={() => setSheet({ kind: 'entry', meal })}
                aria-label={`Добавить в ${mealName}`}
              >
                +
              </button>
            </header>
            {list.length > 0 && (
              <ul className={styles.entries}>
                {list.map((e) => (
                  <li key={e.id} className={styles.entry}>
                    <button
                      type="button"
                      className={styles.entryMain}
                      onClick={() => setSheet({ kind: 'entry', meal, entry: e })}
                    >
                      <span>
                        {e.name}
                        {e.grams ? <span className={styles.muted}> · {e.grams} г</span> : null}
                      </span>
                      <span className={styles.muted}>
                        {e.kcal} ккал · Б {e.proteinG} · Ж {e.fatG} · У {e.carbsG}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.delBtn}
                      onClick={() => removeEntry(e)}
                      aria-label="Удалить запись"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {copyFrom && copyFrom.meal === meal ? (
              <div className={styles.copyRow}>
                <input
                  type="date"
                  className="formControl"
                  value={copyFrom.from}
                  aria-label="День, из которого скопировать"
                  onChange={(e) => e.target.value && setCopyFrom({ meal, from: e.target.value })}
                />
                <Button variant="secondary" onClick={() => setCopyFrom(null)}>
                  Отмена
                </Button>
                <Button onClick={confirmCopyMeal}>Копировать</Button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => setCopyFrom({ meal, from: addDays(date, -1) })}
              >
                Скопировать из другого дня
              </button>
            )}
          </section>
        )
      })}

      <div className={styles.footer}>
        <Button variant="secondary" full onClick={repeatYesterday}>
          Повторить вчера
        </Button>
        <Button variant="secondary" full onClick={() => setSheet({ kind: 'meals' })}>
          Приёмы пищи
        </Button>
      </div>

      {orphanEntries.length > 0 && (
        <section className={styles.meal}>
          <header className={styles.mealHeader}>
            <h2 className={styles.mealTitle}>Удалённые приёмы</h2>
          </header>
          <ul className={styles.entries}>
            {orphanEntries.map((e) => (
              <li key={e.id} className={styles.entry}>
                <button
                  type="button"
                  className={styles.entryMain}
                  onClick={() => setSheet({ kind: 'entry', meal: e.meal, entry: e })}
                >
                  <span>{e.name}</span>
                  <span className={styles.muted}>{e.kcal} ккал</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet?.kind === 'settings' && (
        <Sheet title="Настройки питания" onClose={() => setSheet(null)}>
          <GoalSettings onSaved={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.kind === 'meals' && (
        <Sheet title="Приёмы пищи" onClose={() => setSheet(null)}>
          <MealsSettings
            meals={meals}
            countById={Object.fromEntries(
              meals.map((m) => [m.id, (entries ?? []).filter((e) => e.meal === m.id).length]),
            )}
          />
        </Sheet>
      )}
      {sheet?.kind === 'entry' && (
        <EntrySheet
          key={`${sheet.meal}-${sheet.entry?.id ?? 'new'}`}
          date={date}
          meal={sheet.meal}
          mealName={mealNameOf(sheet.meal)}
          entry={sheet.entry}
          onClose={() => setSheet(null)}
        />
      )}
    </Page>
  )
}

// Полоса прогресса. Недобор — нейтральный; норма (от 95 %) — зелёный;
// перебор ккал — жёлтый. Перебор Б/Ж/У не подсвечивается как ошибка.
function Bar({
  label,
  value,
  target,
  kind,
  unit,
}: {
  label: string
  value: number
  target: number
  kind: 'kcal' | 'macro'
  unit: string
}) {
  const ratio = target > 0 ? value / target : 0
  const width = Math.min(100, Math.round(ratio * 100))
  let state: 'low' | 'ok' | 'over' = 'low'
  if (ratio >= 0.95) state = 'ok'
  if (kind === 'kcal' && ratio > 1.05) state = 'over'
  if (kind === 'macro' && ratio > 1.05) state = 'ok'

  return (
    <div className={styles.bar}>
      <div className={styles.barLabel}>
        <span>{label}</span>
        <span>
          {Math.round(value * 10) / 10} / {target}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <div className={styles.track}>
        <div className={`${styles.fill} ${styles[state]}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}
