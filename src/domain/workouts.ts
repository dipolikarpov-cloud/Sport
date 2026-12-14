import { getDeviceId, newId, nowIso } from './base'
import { todayLocalDate } from './date'
import type {
  ExerciseTag,
  IntervalPlan,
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
  isBodyweight: (id: string) => boolean = () => false,
): WorkoutSession {
  const exercises: SessionExercise[] = (day?.exercises ?? []).map((pe) =>
    sessionExerciseFromPlan(pe, exerciseName, isBodyweight(pe.exerciseId)),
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

// Отдых подставляется из программы, вес 0 — для упражнений с собственным весом.
function sessionExerciseFromPlan(
  pe: ProgramExercise,
  exerciseName: (id: string) => string,
  bodyweight = false,
): SessionExercise {
  if (pe.interval) {
    return {
      id: newId(),
      exerciseId: pe.exerciseId,
      exerciseNameSnapshot: exerciseName(pe.exerciseId),
      plan: {
        sets: pe.interval.rounds,
        repsMin: 0,
        repsMax: 0,
        restSec: pe.interval.restSec,
        targetWeightKg: pe.targetWeightKg,
      },
      interval: { ...pe.interval },
      sets: intervalRounds(pe.interval, [], bodyweight ? 0 : pe.targetWeightKg),
    }
  }
  const warmups = pe.warmups ?? []
  const base = (index: number, restSec: number): PerformedSet => ({
    ...newPlannedSet(index),
    restSecPlanned: restSec,
    restSecActual: restSec > 0 ? restSec : undefined,
    ...(bodyweight ? { weightKg: 0 } : {}),
  })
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
      ...warmups.map((w, i) => ({ ...base(i, w.restSec), isWarmup: true })),
      ...Array.from({ length: pe.sets }, (_, i) => base(warmups.length + i, pe.restSec)),
    ],
  }
}

function newPlannedSet(index: number): PerformedSet {
  return { id: newId(), index, isExtra: false, isWarmup: false }
}

// Раунды интервального упражнения: существующие сохраняются по порядку, лишние отбрасываются.
function intervalRounds(
  plan: IntervalPlan,
  existing: PerformedSet[],
  weightKg?: number,
): PerformedSet[] {
  return Array.from({ length: plan.rounds }, (_, i) => {
    const cur = existing[i]
    const set: PerformedSet = cur
      ? { ...cur, index: i, isWarmup: false }
      : { ...newPlannedSet(i), ...(weightKg != null ? { weightKg } : {}) }
    set.restSecPlanned = i < plan.rounds - 1 ? plan.restSec : 0
    set.restSecActual = undefined
    return set
  })
}

// Перевести упражнение в интервальный режим / поменять параметры интервалов
// (plan = undefined — обратно в подходы). Вписанные раунды сохраняются по номеру.
export function setExerciseInterval(
  session: WorkoutSession,
  sessionExerciseId: string,
  plan: IntervalPlan | undefined,
  bodyweight = false,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => {
    if (!plan) {
      const restSec = ex.interval?.restSec || 120
      const kept = ex.sets.filter((s) => isEntryFilled(ex, s))
      const sets = (
        kept.length > 0 ? kept : Array.from({ length: 3 }, (_, i) => newPlannedSet(i))
      ).map((s, i): PerformedSet => ({
        ...s,
        index: i,
        restSecPlanned: restSec,
        restSecActual: restSec,
        ...(bodyweight && s.weightKg == null ? { weightKg: 0 } : {}),
      }))
      return {
        ...ex,
        interval: undefined,
        plan: { sets: sets.length, repsMin: 0, repsMax: 0, restSec },
        sets,
      }
    }
    const fromIntervals = !!ex.interval
    const existing = fromIntervals ? ex.sets : []
    const weight = ex.sets.find((s) => s.weightKg != null)?.weightKg ?? (bodyweight ? 0 : undefined)
    return {
      ...ex,
      interval: { ...plan },
      plan: {
        sets: plan.rounds,
        repsMin: 0,
        repsMax: 0,
        restSec: plan.restSec,
        targetWeightKg: ex.plan?.targetWeightKg,
      },
      sets: intervalRounds(plan, existing, weight),
    }
  })
}

// Отметить раунд выполненным (время работы = durationSec) или снять отметку.
export function markRound(
  session: WorkoutSession,
  sessionExerciseId: string,
  setId: string,
  done: boolean,
  completedAt = nowIso(),
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.map((s) =>
      s.id !== setId
        ? s
        : done
          ? { ...s, durationSec: ex.interval?.workSec ?? s.durationSec, completedAt }
          : { ...s, durationSec: undefined, completedAt: undefined },
    ),
  }))
}

// Таймер: отметить первые n раундов выполненными (уже отмеченные не трогаются).
export function completeRoundsUpTo(
  session: WorkoutSession,
  sessionExerciseId: string,
  count: number,
  completedAtFor: (roundIndex: number) => string,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.map((s, i) =>
      i < count && !(s.durationSec ?? 0)
        ? {
            ...s,
            durationSec: ex.interval?.workSec,
            completedAt: s.completedAt ?? completedAtFor(i),
          }
        : s,
    ),
  }))
}

// Вес на все раунды сразу (гиря одна на всё упражнение).
export function setIntervalWeight(
  session: WorkoutSession,
  sessionExerciseId: string,
  weightKg: number | undefined,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.map((s) => ({ ...s, weightKg })),
  }))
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
  plan?: {
    sets: number
    repsMin: number
    repsMax: number
    restSec: number
    targetWeightKg?: number
  },
  bodyweight = false,
): WorkoutSession {
  const restSec = plan?.restSec ?? 120
  const ex: SessionExercise = {
    id: newId(),
    exerciseId,
    exerciseNameSnapshot: name,
    plan: plan ?? { sets: 3, repsMin: 0, repsMax: 0, restSec },
    sets: Array.from({ length: plan?.sets ?? 3 }, (_, i) => ({
      ...newPlannedSet(i),
      restSecPlanned: restSec,
      restSecActual: restSec,
      ...(bodyweight ? { weightKg: 0 } : {}),
    })),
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

// ---- Заметка и метки «на следующий раз» ----

export function setExerciseNote(
  session: WorkoutSession,
  sessionExerciseId: string,
  note: string,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({ ...ex, note: note || undefined }))
}

const DIRECTION_TAGS: ExerciseTag[] = ['up', 'keep', 'down']

// Повторное нажатие снимает метку; «повысить/оставить/снизить» — одна из трёх.
export function toggleExerciseTag(
  session: WorkoutSession,
  sessionExerciseId: string,
  tag: ExerciseTag,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => {
    const cur = ex.tags ?? []
    let next: ExerciseTag[]
    if (cur.includes(tag)) next = cur.filter((t) => t !== tag)
    else if (DIRECTION_TAGS.includes(tag))
      next = [...cur.filter((t) => !DIRECTION_TAGS.includes(t)), tag]
    else next = [...cur, tag]
    return { ...ex, tags: next.length > 0 ? next : undefined }
  })
}

export function exerciseHasNote(ex: SessionExercise): boolean {
  return !!ex.note?.trim() || (ex.tags?.length ?? 0) > 0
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
    note: undefined, // заметка относилась к прежнему упражнению
    tags: undefined,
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

// Новый подход копирует вес и отдых предыдущего (повторения вписываются заново).
export function addExtraSet(session: WorkoutSession, sessionExerciseId: string): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => {
    const nextIndex = ex.sets.length
    const prev = ex.sets[ex.sets.length - 1]
    const set: PerformedSet = { id: newId(), index: nextIndex, isExtra: true, isWarmup: false }
    if (prev?.weightKg != null) set.weightKg = prev.weightKg
    const rest = prev?.restSecActual ?? prev?.restSecPlanned ?? ex.plan?.restSec
    if (rest != null) {
      set.restSecActual = rest
      set.restSecPlanned = rest
    }
    return { ...ex, sets: [...ex.sets, set] }
  })
}

export function removeSessionExercise(
  session: WorkoutSession,
  sessionExerciseId: string,
): WorkoutSession {
  return withExerciseIds({
    ...session,
    exercises: session.exercises.filter((e) => e.id !== sessionExerciseId),
  })
}

// ---- Есть ли что сохранять ----

// Подход «заполнен», если вписаны повторения, ненулевой вес или время.
// Вес 0 (свой вес) и подставленный отдых сами по себе записью не считаются.
export function isSetFilled(s: PerformedSet): boolean {
  return (s.reps ?? 0) > 0 || (s.weightKg ?? 0) > 0 || (s.durationSec ?? 0) > 0
}

// В интервальном упражнении вес задаётся на всё упражнение, поэтому раунд
// считается записанным только по времени работы или повторениям.
export function isEntryFilled(ex: SessionExercise, s: PerformedSet): boolean {
  if (ex.interval) return (s.durationSec ?? 0) > 0 || (s.reps ?? 0) > 0
  return isSetFilled(s)
}

export function exerciseHasData(ex: SessionExercise): boolean {
  return ex.sets.some((s) => isEntryFilled(ex, s))
}

export function sessionHasData(session: WorkoutSession): boolean {
  return session.exercises.some(exerciseHasData)
}

// Перед сохранением: остаются только заполненные подходы и упражнения с ними;
// подходы помечаются выполненными (completedAt) — по ним считается статистика.
export function finalizeSession(session: WorkoutSession, finishedAt = nowIso()): WorkoutSession {
  const exercises = session.exercises
    .map((ex) => ({
      ...ex,
      skipped: false,
      note: ex.note?.trim() || undefined,
      tags: ex.tags?.length ? ex.tags : undefined,
      sets: (ex.interval ? ex.sets : numberMainSets(ex.sets))
        .filter((s) => isEntryFilled(ex, s))
        .map((s, i) => ({ ...s, index: i, completedAt: s.completedAt ?? finishedAt })),
    }))
    .filter((ex) => ex.sets.length > 0)
  return withExerciseIds({ ...session, exercises, finishedAt: session.finishedAt ?? finishedAt })
}

export function removeSet(
  session: WorkoutSession,
  sessionExerciseId: string,
  setId: string,
): WorkoutSession {
  return mapExercise(session, sessionExerciseId, (ex) => ({
    ...ex,
    sets: ex.sets.filter((s) => s.id !== setId).map((s, i) => ({ ...s, index: i })),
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
export function latestRest(
  session: WorkoutSession,
): { completedAt: string; restSec: number } | null {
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

// ---- Основные и дополнительные подходы ----

// Проставить номера основных подходов (разминочные и рабочие считаются отдельно)
// до того, как пустые подходы отбросятся: пропущенный подход не сдвигает номера следующих.
export function numberMainSets(sets: PerformedSet[]): PerformedSet[] {
  let warm = 0
  let work = 0
  return sets.map((s) => {
    if (s.isExtra) return s
    const setNo = s.isWarmup ? ++warm : ++work
    return { ...s, setNo }
  })
}

export interface SetHint {
  set: PerformedSet
  date: string
}

export interface PrevSetHints {
  warmup: Record<number, SetHint>
  work: Record<number, SetHint>
}

// Подсказки «прошлого раза» по каждому основному подходу: для подхода № n берётся
// последняя тренировка, где этот подход был сделан. Дополнительные подходы не учитываются.
export function previousMainSetHints(
  sessions: WorkoutSession[],
  exerciseId: string,
  excludeSessionId?: string,
): PrevSetHints {
  const hints: PrevSetHints = { warmup: {}, work: {} }
  const ordered = sessions
    .filter((s) => !s.deletedAt && s.finishedAt && s.id !== excludeSessionId)
    .sort(byDateDesc)
  for (const session of ordered) {
    const ex = lastExerciseInSession(session, exerciseId)
    if (!ex || ex.interval) continue
    let warm = 0
    let work = 0
    for (const s of performedSetsInOrder(ex)) {
      if (!s.completedAt || s.isExtra) continue
      const ordinal = s.isWarmup ? ++warm : ++work
      const no = s.setNo ?? ordinal // старые записи — без номера, по порядку
      const bucket = s.isWarmup ? hints.warmup : hints.work
      if (!bucket[no]) bucket[no] = { set: s, date: session.date }
    }
  }
  return hints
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
    .filter(
      (s) =>
        !s.deletedAt &&
        s.finishedAt &&
        s.programId === programId &&
        s.programDayId === programDayId,
    )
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
