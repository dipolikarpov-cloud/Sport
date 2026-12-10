// Статистика (этап 5): чистые агрегаты без БД и React. Даты — локальные строки "YYYY-MM-DD".
import { addDays, todayLocalDate } from './date'
import { sumDay } from './nutrition'
import { e1rm } from './workouts'
import type {
  BodyMeasurement,
  FoodEntry,
  PerformedSet,
  SessionExercise,
  WorkoutSession,
} from './types'

export type Period = 'week' | 'month' | 'year' | 'all'

export const PERIOD_LABELS: Record<Period, string> = {
  week: 'Н',
  month: 'М',
  year: 'Г',
  all: 'Всё',
}

// Диапазон дат включительно. from = null — «за всё время» (до to).
export interface DateRange {
  from: string | null
  to: string
}

const PERIOD_DAYS: Record<Exclude<Period, 'all'>, number> = { week: 7, month: 30, year: 365 }

export function periodRange(period: Period, today: string = todayLocalDate()): DateRange {
  if (period === 'all') return { from: null, to: today }
  return { from: addDays(today, -(PERIOD_DAYS[period] - 1)), to: today }
}

// Все даты диапазона по порядку. Для 'all' начало — первая дата в данных (или to).
export function eachDate(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

// ---- Тренировки ----

// Рабочий подход: выполнен, не разминочный, есть вес и повторы.
export function isWorkingSet(s: PerformedSet): boolean {
  return !!s.completedAt && !s.isWarmup && s.weightKg != null && s.reps != null && s.reps > 0
}

export function completedWorkouts(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions.filter((s) => !s.deletedAt && !!s.finishedAt)
}

export interface ExerciseSessionPoint {
  sessionId: string
  date: string
  maxWeightKg: number
  e1rmKg: number
  tonnageKg: number
  sets: PerformedSet[] // все выполненные подходы (с разминочными), по порядку
  avgRestSec?: number
}

// История упражнения по датам (от старых к новым). Одна точка — одна тренировка.
export function exerciseHistory(
  sessions: WorkoutSession[],
  exerciseId: string,
): ExerciseSessionPoint[] {
  const points: ExerciseSessionPoint[] = []
  for (const session of completedWorkouts(sessions)) {
    const exs: SessionExercise[] = session.exercises.filter(
      (e) => e.exerciseId === exerciseId && !e.skipped,
    )
    if (exs.length === 0) continue
    const sets = exs.flatMap((e) => e.sets).filter((s) => !!s.completedAt)
    const working = sets.filter(isWorkingSet)
    if (working.length === 0 && sets.length === 0) continue
    let maxWeightKg = 0
    let e1rmKg = 0
    let tonnageKg = 0
    for (const s of working) {
      const w = s.weightKg as number
      const r = s.reps as number
      maxWeightKg = Math.max(maxWeightKg, w)
      e1rmKg = Math.max(e1rmKg, e1rm(w, r))
      tonnageKg += w * r
    }
    const rests = sets.map((s) => s.restSecActual).filter((r): r is number => r != null)
    points.push({
      sessionId: session.id,
      date: session.date,
      maxWeightKg,
      e1rmKg,
      tonnageKg,
      sets,
      avgRestSec: rests.length
        ? Math.round(rests.reduce((a, b) => a + b, 0) / rests.length)
        : undefined,
    })
  }
  return points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export interface ExerciseRecords {
  maxWeightKg?: number
  maxE1rmKg?: number
  maxTonnageKg?: number
}

export function exerciseRecords(points: ExerciseSessionPoint[]): ExerciseRecords {
  const r: ExerciseRecords = {}
  for (const p of points) {
    if (p.maxWeightKg > 0) r.maxWeightKg = Math.max(r.maxWeightKg ?? 0, p.maxWeightKg)
    if (p.e1rmKg > 0) r.maxE1rmKg = Math.max(r.maxE1rmKg ?? 0, p.e1rmKg)
    if (p.tonnageKg > 0) r.maxTonnageKg = Math.max(r.maxTonnageKg ?? 0, p.tonnageKg)
  }
  return r
}

// Упражнения, встречавшиеся в тренировках: id → последнее название из снимка.
export function exerciseOptions(
  sessions: WorkoutSession[],
): { id: string; name: string; count: number }[] {
  const map = new Map<string, { name: string; count: number }>()
  for (const session of completedWorkouts(sessions)) {
    for (const ex of session.exercises) {
      const cur = map.get(ex.exerciseId) ?? { name: ex.exerciseNameSnapshot, count: 0 }
      cur.count += 1
      cur.name = ex.exerciseNameSnapshot
      map.set(ex.exerciseId, cur)
    }
  }
  return [...map.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export interface WorkoutSummary {
  sessionId: string
  date: string
  dayName: string
  setCount: number
  tonnageKg: number
  durationSec: number
}

export function summarizeWorkout(session: WorkoutSession): WorkoutSummary {
  let setCount = 0
  let tonnageKg = 0
  for (const ex of session.exercises) {
    if (ex.skipped) continue
    for (const s of ex.sets) {
      if (!s.completedAt || s.isWarmup) continue
      setCount += 1
      if (s.weightKg != null && s.reps != null) tonnageKg += s.weightKg * s.reps
    }
  }
  const durationSec =
    session.finishedAt && session.startedAt
      ? Math.max(
          0,
          Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 1000),
        )
      : 0
  return {
    sessionId: session.id,
    date: session.date,
    dayName: session.dayNameSnapshot ?? session.programNameSnapshot ?? 'Свободная тренировка',
    setCount,
    tonnageKg: Math.round(tonnageKg),
    durationSec,
  }
}

// Количество тренировок по датам (для календаря).
export function workoutCountByDate(sessions: WorkoutSession[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const s of completedWorkouts(sessions)) map.set(s.date, (map.get(s.date) ?? 0) + 1)
  return map
}

// ---- Питание ----

export interface DayNutrition {
  date: string
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  hasData: boolean
}

// Сумма по каждому дню диапазона; дни без записей — hasData: false (нули).
export function dailyNutrition(entries: FoodEntry[], dates: string[]): DayNutrition[] {
  const byDate = new Map<string, FoodEntry[]>()
  for (const e of entries) {
    if (e.deletedAt) continue
    const list = byDate.get(e.date)
    if (list) list.push(e)
    else byDate.set(e.date, [e])
  }
  return dates.map((date) => {
    const list = byDate.get(date)
    if (!list) return { date, kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, hasData: false }
    const t = sumDay(list)
    return { date, ...t, hasData: true }
  })
}

export interface NutritionAverages {
  daysWithData: number
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

// Среднее только по дням с записями. Нет таких дней — все нули и daysWithData: 0.
export function averageNutrition(days: DayNutrition[]): NutritionAverages {
  const filled = days.filter((d) => d.hasData)
  const n = filled.length
  if (n === 0) return { daysWithData: 0, kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }
  const sum = filled.reduce(
    (acc, d) => ({
      kcal: acc.kcal + d.kcal,
      proteinG: acc.proteinG + d.proteinG,
      fatG: acc.fatG + d.fatG,
      carbsG: acc.carbsG + d.carbsG,
    }),
    { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 },
  )
  return {
    daysWithData: n,
    kcal: Math.round(sum.kcal / n),
    proteinG: Math.round((sum.proteinG / n) * 10) / 10,
    fatG: Math.round((sum.fatG / n) * 10) / 10,
    carbsG: Math.round((sum.carbsG / n) * 10) / 10,
  }
}

// Доли Б/Ж/У в процентах от калорий (Б и У по 4 ккал, Ж по 9). Сумма 100, либо все нули.
export function macroSplitPct(
  proteinG: number,
  fatG: number,
  carbsG: number,
): { protein: number; fat: number; carbs: number } {
  const p = proteinG * 4
  const f = fatG * 9
  const c = carbsG * 4
  const total = p + f + c
  if (total <= 0) return { protein: 0, fat: 0, carbs: 0 }
  const protein = Math.round((p / total) * 100)
  const fat = Math.round((f / total) * 100)
  return { protein, fat, carbs: 100 - protein - fat }
}

// ---- Вес тела ----

export interface WeightPoint {
  date: string
  weightKg: number
}

export function weightSeries(measurements: BodyMeasurement[]): WeightPoint[] {
  return measurements
    .filter((m) => !m.deletedAt && m.weightKg != null)
    .map((m) => ({ date: m.date, weightKg: m.weightKg as number }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

// Начало диапазона: для 'all' — самая ранняя из дат данных (или сам to, если данных нет).
export function startOf(range: DateRange, dataDates: string[]): string {
  if (range.from !== null) return range.from
  let min = range.to
  for (const d of dataDates) if (d < min) min = d
  return min
}

// Первый и последний день месяца "YYYY-MM-DD" для календаря.
export function monthBounds(yearMonth: string): { from: string; to: string } {
  const [y, m] = yearMonth.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return { from: `${yearMonth}-01`, to: `${yearMonth}-${pad(last)}` }
}

export function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
