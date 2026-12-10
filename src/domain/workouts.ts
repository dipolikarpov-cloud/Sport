import { getDeviceId, newId, nowIso } from './base'
import { todayLocalDate } from './date'
import type {
  PerformedSet,
  Program,
  ProgramDay,
  ProgramExercise,
  SessionExercise,
  WorkoutSession,
} from './types'

// ---- Построение сессии ----

// Снимок плана: правка программы потом не меняет ни текущую, ни прошлые тренировки.
export function buildSession(
  program: Program | undefined,
  day: ProgramDay | undefined,
  exerciseName: (id: string) => string,
  date = todayLocalDate(),
  startedAt = nowIso(),
): WorkoutSession {
  const exercises: SessionExercise[] = (day?.exercises ?? []).map((pe) =>
    sessionExerciseFromPlan(pe, exerciseName),
  )
  return {
    id: newId(),
    createdAt: startedAt,
    updatedAt: startedAt,
    deviceId: getDeviceId(),
    date,
    startedAt,
    programId: program?.id,
    programDayId: day?.id,
    programNameSnapshot: program?.name,
    dayNameSnapshot: day?.name,
    exerciseIds: exercises.map((e) => e.exerciseId),
    exercises,
  }
}

function sessionExerciseFromPlan(pe: ProgramExercise, exerciseName: (id: string) => string): SessionExercise {
  const warmups = pe.warmups ?? []
  return {
    id: newId(),
    exerciseId: pe.exerciseId,
    exerciseNameSnapshot: exerciseName(pe.exerciseId),
    plan: {
      ...(pe.warmups?.length ? { warmupSets: pe.warmups.length } : {}),
      sets: pe.sets,
      repsMin: pe.repsMin,
      repsMax: pe.repsMax,
      restSec: pe.restSec,
      targetWeightKg: pe.targetWeightKg,
    },
    sets: [
      ...warmups.map((w, i) => ({ ...newPlannedSet(i), isWarmup: true, restSecPlanned: w.restSec })),
      ...Array.from({ length: pe.sets }, (_, i) => ({
        ...newPlannedSet(warmups.length + i),
        restSecPlanned: pe.restSec,
      })),
    ],
  }
}

function newPlannedSet(index: number): PerformedSet {
  return { id: newId(), index, isExtra: false, isWarmup: false }
}

// ---- Мутации (чистые, возвращают новую сессию) ----

function withExerciseIds(session: WorkoutSession): WorkoutSession {
  return { ...session, exerciseIds: session.exercises.map((e) => e.exerciseId) }
}

function mapExercise(
  session: WorkoutSession,
  sessionExerciseId: string,
  fn: (ex: SessionExercise) => SessionExercise,
): WorkoutSession {
  const exercises = session.exercises.map((ex) => (ex.id === sessionExerciseId ? fn(ex) : ex))
  return withExerciseIds({ ...session, exercises })
}

// Добавить упражнение в сессию (свободная тренировка / «добавить упражнение»).
export function addExerciseToSession(
  session: WorkoutSession,
  exerciseId: string,
  name: string,
  plan?: { sets: number; repsMin: number; repsMax: number; restSec: number; targetWeightKg?: number },
): WorkoutSession {
  const ex: SessionExercise = {
    id: newId(),
    exerciseId,
    exerciseNameSnapshot: name,
    plan: plan ?? { sets: 3, repsMin: 8, repsMax: 12, restSec: 90 },
    sets: Array.from({ length: plan?.sets ?? 3 }, (_, i) => newPlannedSet(i)),
  }
  return withExerciseIds({ ...session, exercises: [...session.exercises, ex] })
}

export function skipSessionExercise(
  session: WorkoutSession,
  sessionExerciseId: string,
  skipped: boolean,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({ ...ex, skipped }))
}

export function replaceSessionExercise(
  session: WorkoutSession,
  sessionExerciseId: string,
  newExerciseId: string,
  newName: string,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    exerciseId: newExerciseId,
    exerciseNameSnapshot: newName,
    replacedExerciseId: ex.exerciseId,
    skipped: false,
  }))
}

export function updateSet(
  session: WorkoutSession,
  sessionExerciseId: string,
  setId: string,
  patch: Partial<PerformedSet>,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
  }))
}

// Зафиксировать подход: completedAt + фактический отдых перед ним (на предыдущем подходе).
export function completeSet(
  session: WorkoutSession,
  sessionExerciseId: string,
  setId: string,
  completedAt = nowIso(),
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => {
    const sets = [...ex.sets]
    const idx = sets.findIndex((s) => s.id === setId)
    if (idx < 0) return ex
    const current = sets[idx]
    const prev = idx > 0 ? sets[idx - 1] : undefined
    sets[idx] = { ...current, completedAt }
    if (prev?.completedAt) {
      sets[idx - 1] = { ...prev, restSecActual: computeRestSec(prev.completedAt, completedAt) }
    }
    return { ...ex, sets }
  })
}

export function addExtraSet(session: WorkoutSession, sessionExerciseId: string): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => {
    const nextIndex = ex.sets.length
    return { ...ex, sets: [...ex.sets, { id: newId(), index: nextIndex, isExtra: true, isWarmup: false }] }
  })
}

export function removeSet(session: WorkoutSession, sessionExerciseId: string, setId: string): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets
      .filter((s) => s.id !== setId)
      .map((s, i) => ({ ...s, index: i })),
  }))
}

export function finishSession(session: WorkoutSession, finishedAt = nowIso()): WorkoutSession {
  return { ...session, finishedAt }
}

// ---- Подстановка значений ----

export function prefillSet(
  plan: { targetWeightKg?: number } | undefined,
  lastSets: PerformedSet[] | undefined,
  index: number,
): { weightKg?: number; reps?: number } {
  const last = lastSets?.[index]
  return {
    weightKg: last?.weightKg ?? plan?.targetWeightKg,
    reps: last?.reps,
  }
}

// ---- Расчёты времени ----

export function computeRestSec(prevCompletedAt: string, nextCompletedAt: string): number {
  const ms = Date.parse(nextCompletedAt) - Date.parse(prevCompletedAt)
  return Math.max(0, Math.round(ms / 1000))
}

export function durationSec(startIso: string, endIso: string): number {
  return Math.max(0, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 1000))
}

// Оставшееся время отдыха; отрицательное = перебор.
export function restRemainingSec(lastCompletedAt: string, restSec: number, nowMs: number): number {
  return Math.round((Date.parse(lastCompletedAt) + restSec * 1000 - nowMs) / 1000)
}

// Последний зафиксированный подход и отдых после него (для таймера).
export function latestRest(session: WorkoutSession): { completedAt: string; restSec: number } | null {
  let latest: { completedAt: string; restSec: number } | null = null
  for (const ex of session.exercises) {
    const restSec = ex.plan?.restSec ?? 90
    for (const s of ex.sets) {
      if (s.completedAt && (!latest || s.completedAt > latest.completedAt)) {
        latest = { completedAt: s.completedAt, restSec: s.restSecPlanned ?? restSec }
      }
    }
  }
  return latest
}

// ---- Поиск «прошлого раза» ----

export function lastExerciseInSession(
  session: WorkoutSession,
  exerciseId: string,
): SessionExercise | undefined {
  return session.exercises.find((e) => e.exerciseId === exerciseId && !e.skipped)
}

export function performedSetsInOrder(exercise: SessionExercise): PerformedSet[] {
  return [...exercise.sets].sort((a, b) => a.index - b.index)
}

function byDateDesc(a: WorkoutSession, b: WorkoutSession): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  return (b.finishedAt ?? b.startedAt) < (a.finishedAt ?? a.startedAt) ? -1 : 1
}

export function findLastSessionForExercise(
  sessions: WorkoutSession[],
  exerciseId: string,
): WorkoutSession | undefined {
  return sessions
    .filter((s) => !s.deletedAt && s.finishedAt && lastExerciseInSession(s, exerciseId))
    .sort(byDateDesc)[0]
}

export function findLastSessionForDay(
  sessions: WorkoutSession[],
  programId: string,
  programDayId: string,
): WorkoutSession | undefined {
  return sessions
    .filter((s) => !s.deletedAt && s.finishedAt && s.programId === programId && s.programDayId === programDayId)
    .sort(byDateDesc)[0]
}

// ---- Итоги ----

export function e1rm(weightKg: number, reps: number): number {
  return weightKg * (1 + reps / 30)
}

export interface ExerciseBest {
  maxWeightKg?: number
  maxReps?: number
  maxE1RM?: number
}

export interface SessionStats {
  durationSec: number
  setCount: number
  volume: number
  byExercise: Record<string, ExerciseBest>
}

// Тоннаж и рекорды считаются по рабочим подходам (без разминочных).
export function computeSessionStats(session: WorkoutSession): SessionStats {
  const stats: SessionStats = {
    durationSec: session.finishedAt ? durationSec(session.startedAt, session.finishedAt) : 0,
    setCount: 0,
    volume: 0,
    byExercise: {},
  }
  for (const ex of session.exercises) {
    if (ex.skipped) continue
    const best: ExerciseBest = {}
    for (const s of ex.sets) {
      if (!s.completedAt || s.isWarmup) continue
      stats.setCount += 1
      if (s.weightKg != null && s.reps != null) {
        stats.volume += s.weightKg * s.reps
        best.maxWeightKg = Math.max(best.maxWeightKg ?? 0, s.weightKg)
        best.maxReps = Math.max(best.maxReps ?? 0, s.reps)
        best.maxE1RM = Math.max(best.maxE1RM ?? 0, e1rm(s.weightKg, s.reps))
      }
    }
    stats.byExercise[ex.exerciseId] = best
  }
  return stats
}

export function formatDurationSec(total: number): string {
  const sec = Math.max(0, Math.floor(total))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`
}

export function formatRestSec(total: number): string {
  const sec = Math.max(0, Math.floor(total))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

// Лучшие результаты по всем тренировкам (без разминочных) — для отметки рекордов.
export function bestStatsAcross(sessions: WorkoutSession[]): Record<string, ExerciseBest> {
  const best: Record<string, ExerciseBest> = {}
  for (const session of sessions) {
    const stats = computeSessionStats(session)
    for (const [exerciseId, exBest] of Object.entries(stats.byExercise)) {
      const cur = best[exerciseId] ?? {}
      best[exerciseId] = {
        maxWeightKg: Math.max(cur.maxWeightKg ?? 0, exBest.maxWeightKg ?? 0),
        maxReps: Math.max(cur.maxReps ?? 0, exBest.maxReps ?? 0),
        maxE1RM: Math.max(cur.maxE1RM ?? 0, exBest.maxE1RM ?? 0),
      }
    }
  }
  return best
}

// Хук под будущие рекомендации весов (01, п. 3.3): в MVP рекомендаций нет.
export function suggestNextTarget(): null {
  return null
}
