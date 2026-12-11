import { countRu } from './plural'
import type { IntervalPlan } from './types'

// Интервальные упражнения: раунды «работа → отдых». После последнего раунда отдыха нет.
// Перед первым раундом — короткая подготовка.

export const PREP_SEC = 5
export const DEFAULT_INTERVAL: IntervalPlan = { workSec: 30, restSec: 30, rounds: 10 }

// Длительность «как задумано»: раунды × (работа + отдых), 30/30 × 10 = 10 мин.
export function intervalPlannedSec(p: IntervalPlan): number {
  return p.rounds * (p.workSec + p.restSec)
}

// Сколько раундов влезает в заданное время (минимум 1).
export function roundsForTotal(totalSec: number, workSec: number, restSec: number): number {
  const cycle = workSec + restSec
  if (cycle <= 0) return 1
  return Math.max(1, Math.round(totalSec / cycle))
}

// Время таймера от «Старт» до конца последней работы (с подготовкой).
export function intervalTimerSec(p: IntervalPlan): number {
  return PREP_SEC + p.rounds * p.workSec + Math.max(0, p.rounds - 1) * p.restSec
}

export type IntervalPhase = 'prep' | 'work' | 'rest' | 'done'

export interface IntervalState {
  phase: IntervalPhase
  round: number // номер текущего раунда с 0 (для done — rounds)
  remainingSec: number // до конца фазы
  phaseSec: number // длина фазы
  completedRounds: number // раундов, у которых работа уже закончилась
}

export function intervalStateAt(p: IntervalPlan, elapsedSec: number): IntervalState {
  const cycle = p.workSec + p.restSec
  if (elapsedSec < PREP_SEC) {
    return {
      phase: 'prep',
      round: 0,
      remainingSec: PREP_SEC - elapsedSec,
      phaseSec: PREP_SEC,
      completedRounds: 0,
    }
  }
  const t = elapsedSec - PREP_SEC
  const round = Math.floor(t / cycle)
  if (round >= p.rounds) {
    return {
      phase: 'done',
      round: p.rounds,
      remainingSec: 0,
      phaseSec: 0,
      completedRounds: p.rounds,
    }
  }
  const inCycle = t - round * cycle
  if (inCycle < p.workSec) {
    return {
      phase: 'work',
      round,
      remainingSec: p.workSec - inCycle,
      phaseSec: p.workSec,
      completedRounds: round,
    }
  }
  if (round === p.rounds - 1) {
    return {
      phase: 'done',
      round: p.rounds,
      remainingSec: 0,
      phaseSec: 0,
      completedRounds: p.rounds,
    }
  }
  return {
    phase: 'rest',
    round,
    remainingSec: cycle - inCycle,
    phaseSec: p.restSec,
    completedRounds: round + 1,
  }
}

// Момент (секунды от старта), когда закончилась работа раунда i.
export function roundWorkEndSec(p: IntervalPlan, i: number): number {
  return PREP_SEC + i * (p.workSec + p.restSec) + p.workSec
}

export function secLabel(sec: number): string {
  if (sec < 60) return `${sec} с`
  if (sec % 60 === 0) return `${sec / 60} мин`
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} мин`
}

function minutesLabel(sec: number): string {
  const min = Math.round((sec / 60) * 10) / 10
  return `${String(min).replace('.', ',')} мин`
}

// «Интервалы 10 мин: 30 с работа / 30 с отдых»
export function formatInterval(p: IntervalPlan): string {
  return `Интервалы ${minutesLabel(intervalPlannedSec(p))}: ${secLabel(p.workSec)} работа / ${secLabel(p.restSec)} отдых`
}

export function roundsCount(n: number): string {
  return countRu(n, 'раунд', 'раунда', 'раундов')
}
