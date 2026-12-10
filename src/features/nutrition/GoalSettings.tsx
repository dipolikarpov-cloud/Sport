import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getProfile } from '../../db/repos/profileRepo'
import { latestMeasurement } from '../../db/repos/bodyMeasurementsRepo'
import { currentGoal, saveGoal } from '../../db/repos/nutritionGoalsRepo'
import { ageOn } from '../../domain/date'
import { parseDecimalInput } from '../../domain/parse'
import { ACTIVITY_LABELS, MODE_LABELS } from '../../domain/labels'
import {
  bmr,
  macros,
  macrosMismatch,
  maintenanceKcal,
  targetKcal,
} from '../../domain/nutrition'
import nutritionConfig from '../../content/nutrition-config.json'
import type { ActivityLevel, NutritionMode } from '../../domain/types'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import styles from './GoalSettings.module.css'

interface Overrides {
  kcal?: string
  proteinG?: string
  fatG?: string
  carbsG?: string
}

const ACTIVITY_ORDER: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'high', 'very_high']
const MODES: NutritionMode[] = ['cut', 'maintain', 'bulk']

export default function GoalSettings({ onSaved }: { onSaved: () => void }) {
  const profile = useLiveQuery(() => getProfile(), [])
  const weight = useLiveQuery(async () => (await latestMeasurement())?.weightKg, [])
  const goal = useLiveQuery(() => currentGoal(), [])

  const [mode, setMode] = useState<NutritionMode | null>(null)
  const [activity, setActivity] = useState<ActivityLevel | null>(null)
  const [manual, setManual] = useState<string | null>(null)
  const [overrides, setOverrides] = useState<Overrides>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Значения формы: из текущей нормы, если пользователь ещё ничего не менял.
  const curMode = mode ?? goal?.mode ?? 'maintain'
  const curActivity = activity ?? goal?.activityLevel ?? 'moderate'
  const curManual = manual ?? (goal?.maintenanceKcalManual ? String(goal.maintenanceKcalManual) : '')

  // Смена режима, активности или ручной нормы сбрасывает ручные правки итогов.
  function changeMode(v: NutritionMode) {
    setMode(v)
    setOverrides({})
  }
  function changeActivity(v: ActivityLevel) {
    setActivity(v)
    setOverrides({})
  }
  function changeManual(v: string) {
    setManual(v)
    setOverrides({})
  }

  const calc = useMemo(() => {
    if (!profile || !weight) return null
    const age = ageOn(profile.birthDate)
    const manualNum = parseDecimalInput(curManual)
    const maintenanceManual = manualNum && manualNum > 0 ? manualNum : undefined
    const maintenance = maintenanceKcal({
      sex: profile.sex,
      weightKg: weight,
      heightCm: profile.heightCm,
      age,
      activityLevel: curActivity,
      maintenanceKcalManual: maintenanceManual,
    })
    const target = targetKcal(maintenance, curMode)
    const m = macros(target, weight, curMode)
    return {
      age,
      maintenance,
      maintenanceManual,
      bmr: bmr(profile.sex, weight, profile.heightCm, age),
      factor: nutritionConfig.activityFactors[curActivity],
      target,
      ...m,
    }
  }, [profile, weight, curMode, curActivity, curManual])

  if (!profile) {
    return <p className={styles.muted}>Сначала заполните профиль (вкладка «Профиль»).</p>
  }
  if (!weight) {
    return <p className={styles.muted}>Добавьте вес в журнале веса на вкладке «Профиль», чтобы посчитать норму.</p>
  }
  if (!calc) return null

  // Итоговые значения: ручная правка, если есть, иначе расчёт.
  const finalKcal = parseDecimalInput(overrides.kcal ?? '') ?? calc.target
  const finalP = Math.round(parseDecimalInput(overrides.proteinG ?? '') ?? calc.proteinG)
  const finalF = Math.round(parseDecimalInput(overrides.fatG ?? '') ?? calc.fatG)
  const finalC = Math.round(parseDecimalInput(overrides.carbsG ?? '') ?? calc.carbsG)
  const mismatch = macrosMismatch(finalKcal, finalP, finalF, finalC)
  const pct = (g: number, k: number, kcalPerG: number) => (k > 0 ? Math.round((g * kcalPerG * 100) / k) : 0)

  async function handleSave() {
    if (!weight || !calc) return
    setError(null)
    if (!Number.isFinite(finalKcal) || finalKcal <= 0) {
      setError('Укажите норму ккал больше нуля.')
      return
    }
    setSaving(true)
    try {
      await saveGoal({
        mode: curMode,
        activityLevel: curActivity,
        maintenanceKcalManual: calc.maintenanceManual,
        targetKcal: Math.round(finalKcal),
        proteinG: finalP,
        fatG: finalF,
        carbsG: finalC,
        method: calc.maintenanceManual ? 'manual_maintenance' : 'formula',
        basedOnWeightKg: weight,
      })
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Field label="Режим">
        <div className={styles.segmented}>
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              className={m === curMode ? styles.segActive : styles.seg}
              onClick={() => changeMode(m)}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Уровень активности" htmlFor="activity">
        <select id="activity" className="formControl" value={curActivity} onChange={(e) => changeActivity(e.target.value as ActivityLevel)}>
          {ACTIVITY_ORDER.map((a) => (
            <option key={a} value={a}>
              {ACTIVITY_LABELS[a]}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="Моя средняя норма на поддержание, ккал"
        htmlFor="manual"
        hint="Если знаете, сколько обычно едите при стабильном весе, введите это число. Так точнее, чем по формуле. Необязательно."
      >
        <input
          id="manual"
          className="formControl"
          inputMode="decimal"
          placeholder="Например, 2600"
          value={curManual}
          onChange={(e) => changeManual(e.target.value)}
        />
      </Field>

      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Как посчитано</h3>
        <ul className={styles.facts}>
          <li>Возраст: {calc.age} лет</li>
          <li>Вес: {weight} кг (последняя запись журнала)</li>
          {calc.maintenanceManual ? (
            <li>Поддержание: {Math.round(calc.maintenance)} ккал (ваша ручная норма)</li>
          ) : (
            <li>
              Поддержание: {Math.round(calc.bmr)} × {calc.factor} = {Math.round(calc.maintenance)} ккал (формула
              Миффлина–Сан Жеора)
            </li>
          )}
          <li>
            Цель: {calc.target} ккал ({MODE_LABELS[curMode].toLowerCase()})
          </li>
        </ul>
      </div>

      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Итоговая норма</h3>
        <div className={styles.row}>
          <Field label="Ккал" htmlFor="ov-kcal">
            <input id="ov-kcal" className="formControl" inputMode="decimal" value={overrides.kcal ?? String(calc.target)} onChange={(e) => setOverrides({ ...overrides, kcal: e.target.value })} />
          </Field>
        </div>
        <div className={styles.row}>
          <Field label="Белок, г" htmlFor="ov-p">
            <input id="ov-p" className="formControl" inputMode="decimal" value={overrides.proteinG ?? String(calc.proteinG)} onChange={(e) => setOverrides({ ...overrides, proteinG: e.target.value })} />
          </Field>
          <Field label="Жиры, г" htmlFor="ov-f">
            <input id="ov-f" className="formControl" inputMode="decimal" value={overrides.fatG ?? String(calc.fatG)} onChange={(e) => setOverrides({ ...overrides, fatG: e.target.value })} />
          </Field>
          <Field label="Углеводы, г" htmlFor="ov-c">
            <input id="ov-c" className="formControl" inputMode="decimal" value={overrides.carbsG ?? String(calc.carbsG)} onChange={(e) => setOverrides({ ...overrides, carbsG: e.target.value })} />
          </Field>
        </div>
        <p className={styles.muted}>
          В процентах калорий: Б {pct(finalP, finalKcal, 4)}% · Ж {pct(finalF, finalKcal, 9)}% · У {pct(finalC, finalKcal, 4)}%
        </p>
        {calc.carbsClamped && !overrides.carbsG && (
          <p className={styles.warn}>Углеводов не хватает: белок и жиры занимают всю норму. Углеводы выставлены в 0.</p>
        )}
        {mismatch && <p className={styles.warn}>Ккал не сходятся с Б/Ж/У больше чем на 20 %. Можно сохранить, но проверьте.</p>}
        {Object.keys(overrides).length > 0 && (
          <Button variant="secondary" full onClick={() => setOverrides({})}>
            Сбросить к расчёту
          </Button>
        )}
      </div>

      <p className={styles.disclaimer}>Расчёт — ориентир, а не медицинская рекомендация.</p>
      {error && <p className={styles.error}>{error}</p>}
      <Button full onClick={handleSave} disabled={saving}>
        {saving ? 'Сохраняю…' : 'Сохранить'}
      </Button>
    </div>
  )
}
