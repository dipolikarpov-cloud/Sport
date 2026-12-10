// Фазы питания (сушка / поддержание / масса) по истории норм.
// Каждая сохранённая норма действует с effectiveFrom до следующей — см. goalForDate.
import { addDays } from './date'
import type { NutritionGoal, NutritionMode } from './types'

export interface PhaseSegment {
  mode: NutritionMode
  from: string
  to: string
  days: number
}

export const PHASE_LABELS: Record<NutritionMode, string> = {
  cut: 'Сушка',
  maintain: 'Поддержание',
  bulk: 'Масса',
}

export const PHASE_COLORS: Record<NutritionMode, string> = {
  cut: '#6366f1',
  maintain: '#22c55e',
  bulk: '#f97316',
}

// Режим на каждую дату (undefined — норма ещё не была задана).
export function phaseByDate(
  goals: NutritionGoal[],
  dates: string[],
): (NutritionMode | undefined)[] {
  const sorted = goals
    .filter((g) => !g.deletedAt)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))
  let i = -1
  return dates.map((d) => {
    while (i + 1 < sorted.length && sorted[i + 1].effectiveFrom <= d) i++
    return i >= 0 ? sorted[i].mode : undefined
  })
}

function daysBetween(from: string, to: string): number {
  let n = 1
  for (let d = from; d < to; d = addDays(d, 1)) n++
  return n
}

// Отрезки одной фазы подряд в пределах [from, to]. Дни до первой нормы пропускаются.
// Смена активности или калорий без смены режима отрезок не разрывает.
export function phaseSegments(goals: NutritionGoal[], from: string, to: string): PhaseSegment[] {
  const sorted = goals
    .filter((g) => !g.deletedAt && g.effectiveFrom <= to)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))
  const out: PhaseSegment[] = []
  sorted.forEach((g, idx) => {
    const next = sorted[idx + 1]
    const segFrom = g.effectiveFrom > from ? g.effectiveFrom : from
    const segTo = next ? addDays(next.effectiveFrom, -1) : to
    const end = segTo < to ? segTo : to
    if (end < segFrom) return
    const last = out[out.length - 1]
    if (last && last.mode === g.mode && addDays(last.to, 1) === segFrom) {
      last.to = end
    } else {
      out.push({ mode: g.mode, from: segFrom, to: end, days: 0 })
    }
  })
  for (const s of out) s.days = daysBetween(s.from, s.to)
  return out
}
