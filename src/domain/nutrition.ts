// Расчёты питания (06-Питание-и-расчёты.md, этап 4). Чистые функции: без React и без БД.
// Все коэффициенты — из src/content/nutrition-config.json, ничего не зашито числами.
import config from '../content/nutrition-config.json'
import type { ActivityLevel, FoodEntry, NutritionGoal, NutritionMode, Sex } from './types'

export interface Macros {
  proteinG: number
  fatG: number
  carbsG: number
}

export interface MacrosResult extends Macros {
  carbsClamped: boolean
}

export interface DayTotals {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

// Формула Миффлина–Сан Жеора.
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'male' ? base + 5 : base - 161
}

export interface MaintenanceInput {
  sex: Sex
  weightKg: number
  heightCm: number
  age: number
  activityLevel: ActivityLevel
  maintenanceKcalManual?: number
}

// Ручная норма на поддержание важнее формулы.
export function maintenanceKcal(input: MaintenanceInput): number {
  if (input.maintenanceKcalManual && input.maintenanceKcalManual > 0) {
    return input.maintenanceKcalManual
  }
  const factor = config.activityFactors[input.activityLevel]
  return bmr(input.sex, input.weightKg, input.heightCm, input.age) * factor
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step
}

export function targetKcal(maintenance: number, mode: NutritionMode): number {
  return roundTo(maintenance * (1 + config.modeDelta[mode]), config.kcalRounding)
}

// Б и Ж считаются от веса и цели; У — остаток калорий. Если остаток отрицательный — 0 и флаг.
export function macros(target: number, weightKg: number, mode: NutritionMode): MacrosResult {
  const proteinG = Math.round(config.proteinGPerKg[mode] * weightKg)
  const fatG = Math.round(
    Math.max(config.fatGPerKg * weightKg, (config.fatMinPctKcal * target) / 9),
  )
  const rawCarbs = (target - proteinG * 4 - fatG * 9) / 4
  const carbsClamped = rawCarbs < 0
  return {
    proteinG,
    fatG,
    carbsG: carbsClamped ? 0 : Math.round(rawCarbs),
    carbsClamped,
  }
}

export function kcalFromMacros(proteinG: number, fatG: number, carbsG: number): number {
  return proteinG * 4 + fatG * 9 + carbsG * 4
}

// Расхождение калорий с суммой БЖУ больше 20 % — мягкая подсказка, сохранять можно.
export function macrosMismatch(kcal: number, proteinG: number, fatG: number, carbsG: number): boolean {
  const calc = kcalFromMacros(proteinG, fatG, carbsG)
  if (kcal <= 0) return calc > 0
  return Math.abs(calc - kcal) / kcal > 0.2
}

export interface FoodPer100g {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

// Пересчёт на граммы: ккал до целых, Б/Ж/У до 0.1.
export function scaleFood(per100g: FoodPer100g, grams: number): FoodPer100g {
  const f = grams / 100
  return {
    kcal: Math.round(per100g.kcal * f),
    proteinG: round1(per100g.proteinG * f),
    fatG: round1(per100g.fatG * f),
    carbsG: round1(per100g.carbsG * f),
  }
}

// Обратный пересчёт: итог по граммам → значения на 100 г (для «Мои продукты»).
export function per100gFromTotal(total: FoodPer100g, grams: number): FoodPer100g {
  const f = 100 / grams
  return {
    kcal: Math.round(total.kcal * f),
    proteinG: round1(total.proteinG * f),
    fatG: round1(total.fatG * f),
    carbsG: round1(total.carbsG * f),
  }
}

// Сумма дня: удалённые записи не считаются.
export function sumDay(entries: Pick<FoodEntry, 'kcal' | 'proteinG' | 'fatG' | 'carbsG' | 'deletedAt'>[]): DayTotals {
  const totals: DayTotals = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }
  for (const e of entries) {
    if (e.deletedAt) continue
    totals.kcal += e.kcal
    totals.proteinG += e.proteinG
    totals.fatG += e.fatG
    totals.carbsG += e.carbsG
  }
  return {
    kcal: Math.round(totals.kcal),
    proteinG: round1(totals.proteinG),
    fatG: round1(totals.fatG),
    carbsG: round1(totals.carbsG),
  }
}

// Норма, действовавшая на дату: последняя с effectiveFrom <= date (без удалённых).
export function goalForDate(goals: NutritionGoal[], date: string): NutritionGoal | undefined {
  let best: NutritionGoal | undefined
  for (const g of goals) {
    if (g.deletedAt || g.effectiveFrom > date) continue
    if (!best || g.effectiveFrom > best.effectiveFrom) best = g
  }
  return best
}
