import { getDeviceId, newId, nowIso } from './base'
import { formatInterval } from './intervals'
import type { BuiltinProgram, IntervalPlan, Program, ProgramDay, ProgramExercise } from './types'

// Новая пустая своя программа (ещё не сохранена).
export function emptyProgram(): Program {
  const now = nowIso()
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    deviceId: getDeviceId(),
    source: 'custom',
    name: '',
    days: [],
  }
}

// Глубокая копия программы «на основе»: новые id у программы, дней и упражнений;
// exerciseId сохраняется (ссылка на то же упражнение), basedOnProgramId = source.id.
export function cloneProgram(source: Program | BuiltinProgram): Program {
  const now = nowIso()
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    deviceId: getDeviceId(),
    source: 'custom',
    basedOnProgramId: source.id,
    name: source.name,
    description: source.description,
    days: source.days.map((day) => ({
      id: newId(),
      name: day.name,
      exercises: day.exercises.map((ex) => ({ ...ex, id: newId() })),
    })),
  }
}

export function newProgramDay(name: string): ProgramDay {
  return { id: newId(), name, exercises: [] }
}

export function newProgramExercise(exerciseId: string): ProgramExercise {
  return { id: newId(), exerciseId, sets: 3, repsMin: 8, repsMax: 12, restSec: 90 }
}

function restLabel(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60} мин`
  if (sec > 60 && sec % 30 === 0) return `${(sec / 60).toString().replace('.', ',')} мин`
  return `${sec} с`
}

// Краткая строка плана: «2 разм. + 4 раб. × 8–12 · отдых 2 мин». Пустые повторы (0) не показываются.
export function formatPlan(p: {
  warmupSets?: number
  warmups?: { restSec: number }[]
  sets: number
  repsMin: number
  repsMax: number
  restSec: number
  interval?: IntervalPlan
}): string {
  if (p.interval) return formatInterval(p.interval)
  const warm = p.warmups?.length ?? p.warmupSets ?? 0
  let text = warm > 0 ? `${warm} разм. + ${p.sets} раб.` : `${p.sets} подх.`
  if (p.repsMax > 0) text += ` × ${p.repsMin === p.repsMax ? p.repsMin : `${p.repsMin}–${p.repsMax}`}`
  const rests = [...(p.warmups ?? []).map((w) => w.restSec), p.restSec].filter((r) => r > 0)
  const uniq = [...new Set(rests)]
  if (uniq.length === 1) text += ` · отдых ${restLabel(uniq[0])}`
  else if (uniq.length > 1) text += ` · отдых ${uniq.map(restLabel).join(' / ')}`
  return text
}
