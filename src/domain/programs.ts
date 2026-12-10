import { getDeviceId, newId, nowIso } from './base'
import type { Program, ProgramDay, ProgramExercise } from './types'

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
export function cloneProgram(source: Program): Program {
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
