import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import Page from '../components/Page'
import { StatsLink } from '../features/stats/StatsCommon'
import EmptyState from '../components/EmptyState'
import Button from '../ui/Button'
import { builtinExercises } from '../content'
import { listCustomExercises } from '../db/repos/customExercisesRepo'
import { listPrograms } from '../db/repos/programsRepo'
import { getActiveWorkout, listWorkouts, saveWorkout } from '../db/repos/workoutsRepo'
import { combineExercises, exerciseName } from '../domain/catalog'
import type { CatalogExercise } from '../domain/catalog'
import { formatDateRu } from '../domain/date'
import { parseDecimalInput } from '../domain/parse'
import {
  addExerciseToSession,
  addExtraSet,
  bestStatsAcross,
  buildSession,
  completeSet,
  computeSessionStats,
  findLastSessionForDay,
  finishSession,
  formatDurationSec,
  formatRestSec,
  lastExerciseInSession,
  latestRest,
  performedSetsInOrder,
  prefillSet,
  removeSet,
  replaceSessionExercise,
  restRemainingSec,
  skipSessionExercise,
  updateSet,
} from '../domain/workouts'
import type { PerformedSet, Program, WorkoutSession } from '../domain/types'
import { useNow } from '../hooks/useNow'
import { useWakeLock } from '../hooks/useWakeLock'
import ExerciseEditor from '../features/exercises/ExerciseEditor'
import styles from './WorkoutScreen.module.css'

type View = 'idle' | 'active' | 'summary'

export default function WorkoutScreen() {
  const [view, setView] = useState<View>('idle')
  const [session, setSessionState] = useState<WorkoutSession | null>(null)
  const [finished, setFinished] = useState<WorkoutSession | null>(null)
  const sessionRef = useRef<WorkoutSession | null>(null)

  const programs = useLiveQuery(() => listPrograms(), [], [])
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const completedWorkouts = useLiveQuery(() => listWorkouts(), [], [])
  const profile = useLiveQuery(() => db.profile.toCollection().first(), [])

  const now = useNow(view === 'active')
  const [keepAwake, setKeepAwake] = useState(() => {
    try {
      return localStorage.getItem('sport.keepAwake') === '1'
    } catch {
      return false
    }
  })
  useWakeLock(keepAwake && view === 'active')

  const catalog = combineExercises(builtinExercises, customExercises ?? [])
  const activeProgram = (programs ?? []).find((p) => p.id === profile?.activeProgramId)

  function setSession(s: WorkoutSession | null) {
    sessionRef.current = s
    setSessionState(s)
  }

  function mutate(fn: (s: WorkoutSession) => WorkoutSession) {
    const current = sessionRef.current
    if (!current) return
    const next = fn(current)
    sessionRef.current = next
    setSessionState(next)
    void saveWorkout(next)
  }

  // Загрузка незавершённой тренировки при входе на вкладку.
  useEffect(() => {
    let cancelled = false
    void getActiveWorkout().then((s) => {
      if (!cancelled && s && !sessionRef.current) {
        sessionRef.current = s
        setSessionState(s)
        setView('active')
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  function toggleKeepAwake() {
    const next = !keepAwake
    setKeepAwake(next)
    try {
      localStorage.setItem('sport.keepAwake', next ? '1' : '0')
    } catch {
      /* ignore */
    }
  }

  const nameFor = (id: string) => exerciseName(catalog, id)

  function startFree() {
    const s = buildSession(undefined, undefined, nameFor)
    void saveWorkout(s).then(() => {
      setSession(s)
      setView('active')
    })
  }

  function startDay(program: Program, dayIndex: number) {
    const day = program.days[dayIndex]
    const s = buildSession(program, day, nameFor)
    void saveWorkout(s).then(() => {
      setSession(s)
      setView('active')
    })
  }

  function handleFinish() {
    const current = sessionRef.current
    if (!current) return
    const done = finishSession(current)
    sessionRef.current = null
    setSessionState(null)
    setFinished(done)
    setView('summary')
    void saveWorkout(done)
  }

  if (view === 'summary' && finished) {
    return (
      <SummaryView
        finished={finished}
        completedWorkouts={completedWorkouts ?? []}
        catalog={catalog}
        onDone={() => {
          setFinished(null)
          setView('idle')
        }}
      />
    )
  }

  if (view === 'active' && session) {
    return (
      <ActiveView
        session={session}
        completedWorkouts={completedWorkouts ?? []}
        catalog={catalog}
        now={now}
        keepAwake={keepAwake}
        onToggleKeepAwake={toggleKeepAwake}
        mutate={mutate}
        onFinish={handleFinish}
      />
    )
  }

  return (
    <IdleView
      activeProgram={activeProgram}
      completedWorkouts={completedWorkouts ?? []}
      nameFor={nameFor}
      onStartFree={startFree}
      onStartDay={startDay}
    />
  )
}

// ---- Состояние А: нет активной тренировки ----

function IdleView({
  activeProgram,
  completedWorkouts,
  nameFor,
  onStartFree,
  onStartDay,
}: {
  activeProgram: Program | undefined
  completedWorkouts: WorkoutSession[]
  nameFor: (id: string) => string
  onStartFree: () => void
  onStartDay: (program: Program, dayIndex: number) => void
}) {
  const [previewDay, setPreviewDay] = useState<number | null>(null)

  let nextDay = 0
  if (activeProgram) {
    const last = completedWorkouts
      .filter((w) => w.programId === activeProgram.id)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0]
    if (last && activeProgram.days.length > 0) {
      const idx = activeProgram.days.findIndex((d) => d.id === last.programDayId)
      if (idx >= 0) nextDay = (idx + 1) % activeProgram.days.length
    }
  }

  const recent = completedWorkouts.slice(0, 3)

  return (
    <Page title="Тренировка" action={<StatsLink to="/stats/workout" />}>
      {activeProgram ? (
        <section className={styles.card}>
          <h2 className={styles.programName}>{activeProgram.name}</h2>
          {activeProgram.days.map((day, i) => {
            const isNext = i === nextDay
            const open = previewDay === i
            return (
              <div key={day.id} className={styles.dayBlock}>
                <button
                  type="button"
                  className={isNext ? `${styles.dayRow} ${styles.dayNext}` : styles.dayRow}
                  onClick={() => setPreviewDay(open ? null : i)}
                >
                  <span>
                    {day.name}
                    {isNext && <span className={styles.nextBadge}>следующий</span>}
                  </span>
                  <span className={styles.chevron}>{open ? '▾' : '▸'}</span>
                </button>
                {open && (
                  <div className={styles.dayPreview}>
                    <ul className={styles.exerciseList}>
                      {day.exercises.map((ex) => (
                        <li key={ex.id} className={styles.exerciseLine}>
                          <span>{nameFor(ex.exerciseId)}</span>
                          <span className={styles.planLine}>
                            {ex.sets} ×{' '}
                            {ex.repsMin === ex.repsMax ? ex.repsMin : `${ex.repsMin}–${ex.repsMax}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Button full onClick={() => onStartDay(activeProgram, i)}>
                      Начать тренировку
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </section>
      ) : (
        <EmptyState
          title="Нет активной программы"
          description="Выберите программу на вкладке «Программы» или начните свободную тренировку."
        />
      )}

      <Button full variant="secondary" onClick={onStartFree}>
        Свободная тренировка
      </Button>

      {recent.length > 0 && (
        <section className={styles.card}>
          <h3 className={styles.sectionTitle}>Последние тренировки</h3>
          <ul className={styles.recentList}>
            {recent.map((w) => (
              <li key={w.id} className={styles.recentItem}>
                <span>{formatDateRu(w.date)}</span>
                <span className={styles.recentName}>
                  {w.programNameSnapshot ?? w.dayNameSnapshot ?? 'Тренировка'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  )
}

// ---- Состояние Б: тренировка идёт ----

function ActiveView({
  session,
  completedWorkouts,
  catalog,
  now,
  keepAwake,
  onToggleKeepAwake,
  mutate,
  onFinish,
}: {
  session: WorkoutSession
  completedWorkouts: WorkoutSession[]
  catalog: ReturnType<typeof combineExercises>
  now: number
  keepAwake: boolean
  onToggleKeepAwake: () => void
  mutate: (fn: (s: WorkoutSession) => WorkoutSession) => void
  onFinish: () => void
}) {
  const [expandedId, setExpandedId] = useState<string | null>(session.exercises[0]?.id ?? null)
  const [picker, setPicker] = useState<
    null | { mode: 'add' } | { mode: 'replace'; sessionExerciseId: string }
  >(null)

  // Последняя завершённая тренировка по каждому упражнению.
  const lastByExercise: Record<string, WorkoutSession> = {}
  for (const ex of session.exercises) {
    const last = completedWorkouts
      .filter((w) => lastExerciseInSession(w, ex.exerciseId))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0]
    if (last) lastByExercise[ex.exerciseId] = last
  }

  // Текущий таймер отдыха — от последнего зафиксированного подхода.
  const latest = latestRest(session)
  const restRemaining = latest ? restRemainingSec(latest.completedAt, latest.restSec, now) : null

  const totalSec = Math.round((now - Date.parse(session.startedAt)) / 1000)
  const title = session.dayNameSnapshot ?? session.programNameSnapshot ?? 'Свободная тренировка'

  return (
    <Page title={title}>
      <div className={styles.headerRow}>
        <span className={styles.timer}>{formatDurationSec(totalSec)}</span>
        <label className={styles.keepAwake}>
          <input type="checkbox" checked={keepAwake} onChange={onToggleKeepAwake} />
          Не гасить экран
        </label>
      </div>

      {restRemaining !== null && (
        <div
          className={restRemaining >= 0 ? styles.restBar : `${styles.restBar} ${styles.restOver}`}
        >
          {restRemaining >= 0
            ? `Отдых ${formatRestSec(restRemaining)}`
            : `Перебор +${formatRestSec(-restRemaining)}`}
        </div>
      )}

      <div className={styles.exercises}>
        {session.exercises.map((ex) => {
          const expanded = expandedId === ex.id
          const doneCount = ex.sets.filter((s) => s.completedAt && !s.isWarmup).length
          const last = lastByExercise[ex.exerciseId]
          const lastEx = last ? lastExerciseInSession(last, ex.exerciseId) : undefined
          const lastSets = lastEx ? performedSetsInOrder(lastEx) : undefined

          return (
            <section
              key={ex.id}
              className={ex.skipped ? `${styles.exercise} ${styles.skipped}` : styles.exercise}
            >
              <button
                type="button"
                className={styles.exHeader}
                onClick={() => setExpandedId(expanded ? null : ex.id)}
              >
                <span className={styles.exName}>{ex.exerciseNameSnapshot}</span>
                <span className={styles.exProgress}>
                  {expanded ? '▾' : `${doneCount}/${ex.plan?.sets ?? ex.sets.length} ▸`}
                </span>
              </button>

              {expanded && (
                <div className={styles.exBody}>
                  {ex.plan && (
                    <p className={styles.planLine}>
                      {ex.plan.sets} ×{' '}
                      {ex.plan.repsMin === ex.plan.repsMax
                        ? ex.plan.repsMin
                        : `${ex.plan.repsMin}–${ex.plan.repsMax}`}
                      {ex.plan.restSec > 0 ? ` · отдых ${formatRestSec(ex.plan.restSec)}` : ''}
                      {ex.plan.targetWeightKg != null ? ` · цель ${ex.plan.targetWeightKg} кг` : ''}
                    </p>
                  )}
                  {last && (
                    <p className={styles.lastTime}>
                      В прошлый раз ({formatDateRu(last.date)}): {formatLastSets(lastSets)}
                    </p>
                  )}

                  {ex.sets.map((s, i) => (
                    <SetRow
                      key={s.id}
                      set={s}
                      suggested={prefillSet(ex.plan, lastSets, i)}
                      onDraft={(patch) => mutate((cur) => updateSet(cur, ex.id, s.id, patch))}
                      onComplete={() => mutate((cur) => completeSet(cur, ex.id, s.id))}
                      onRemove={() => mutate((cur) => removeSet(cur, ex.id, s.id))}
                      onToggleWarmup={(w) =>
                        mutate((cur) => updateSet(cur, ex.id, s.id, { isWarmup: w }))
                      }
                      onRestChange={(sec) =>
                        mutate((cur) => updateSet(cur, ex.id, s.id, { restSecActual: sec }))
                      }
                    />
                  ))}

                  <div className={styles.exActions}>
                    <Button
                      variant="secondary"
                      onClick={() => mutate((cur) => addExtraSet(cur, ex.id))}
                    >
                      + Подход
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => mutate((cur) => skipSessionExercise(cur, ex.id, !ex.skipped))}
                    >
                      {ex.skipped ? 'Вернуть' : 'Пропустить'}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setPicker({ mode: 'replace', sessionExerciseId: ex.id })}
                    >
                      Заменить
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )
        })}
      </div>

      <Button full variant="secondary" onClick={() => setPicker({ mode: 'add' })}>
        + Добавить упражнение
      </Button>
      <Button full variant="danger" onClick={onFinish}>
        Завершить тренировку
      </Button>

      {picker && (
        <PickerOverlay
          mode={picker.mode}
          sessionExerciseId={picker.mode === 'replace' ? picker.sessionExerciseId : undefined}
          catalog={catalog}
          onAdd={(e) => {
            mutate((cur) => addExerciseToSession(cur, e.id, e.name))
            setPicker(null)
          }}
          onReplace={(sessionExerciseId, e) => {
            mutate((cur) => replaceSessionExercise(cur, sessionExerciseId, e.id, e.name))
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </Page>
  )
}

function PickerOverlay({
  mode,
  sessionExerciseId,
  catalog,
  onAdd,
  onReplace,
  onClose,
}: {
  mode: 'add' | 'replace'
  sessionExerciseId?: string
  catalog: CatalogExercise[]
  onAdd: (e: CatalogExercise) => void
  onReplace: (sessionExerciseId: string, e: CatalogExercise) => void
  onClose: () => void
}) {
  const [creating, setCreating] = useState(false)

  return (
    <div className={styles.pickerOverlay}>
      <div className={styles.picker}>
        {creating ? (
          <ExerciseEditor
            onSaved={(exercise) => {
              if (mode === 'replace' && sessionExerciseId) onReplace(sessionExerciseId, exercise)
              else onAdd(exercise)
              setCreating(false)
            }}
            onClose={() => setCreating(false)}
          />
        ) : (
          <>
            <h3 className={styles.pickerTitle}>
              {mode === 'replace' ? 'Заменить упражнение' : 'Добавить упражнение'}
            </h3>
            <ul className={styles.pickerList}>
              {catalog.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className={styles.pickerItem}
                    onClick={() => {
                      if (mode === 'replace' && sessionExerciseId) onReplace(sessionExerciseId, e)
                      else onAdd(e)
                    }}
                  >
                    {e.name}
                  </button>
                </li>
              ))}
            </ul>
            <Button full variant="secondary" onClick={() => setCreating(true)}>
              Создать упражнение
            </Button>
            <Button full variant="secondary" onClick={onClose}>
              Отмена
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function formatLastSets(sets: PerformedSet[] | undefined): string {
  if (!sets || sets.length === 0) return '—'
  const parts = sets
    .filter((s) => s.completedAt)
    .map((s) => {
      if (s.weightKg != null && s.reps != null) return `${s.weightKg}×${s.reps}`
      if (s.reps != null) return `${s.reps} повт.`
      return `${s.durationSec ?? 0} с`
    })
  return parts.length > 0 ? parts.join(', ') : '—'
}

// ---- Строка подхода ----

function SetRow({
  set,
  suggested,
  onDraft,
  onComplete,
  onRemove,
  onToggleWarmup,
  onRestChange,
}: {
  set: PerformedSet
  suggested: { weightKg?: number; reps?: number }
  onDraft: (patch: { weightKg?: number; reps?: number }) => void
  onComplete: () => void
  onRemove: () => void
  onToggleWarmup: (warmup: boolean) => void
  onRestChange: (sec: number) => void
}) {
  const [weightStr, setWeightStr] = useState(() =>
    set.weightKg != null
      ? String(set.weightKg)
      : suggested.weightKg != null
        ? String(suggested.weightKg)
        : '',
  )
  const [repsStr, setRepsStr] = useState(() =>
    set.reps != null ? String(set.reps) : suggested.reps != null ? String(suggested.reps) : '',
  )

  function changeWeight(v: string) {
    setWeightStr(v)
    onDraft({ weightKg: parseDecimalInput(v) ?? undefined })
  }
  function changeReps(v: string) {
    setRepsStr(v)
    onDraft({ reps: parseInt(v, 10) || undefined })
  }
  function stepWeight(delta: number) {
    const base = parseDecimalInput(weightStr) ?? suggested.weightKg ?? 0
    const next = Math.max(0, Math.round((base + delta) * 100) / 100)
    setWeightStr(String(next))
    onDraft({ weightKg: next })
  }
  function stepReps(delta: number) {
    const base = parseInt(repsStr, 10) || suggested.reps || 0
    const next = Math.max(0, base + delta)
    setRepsStr(String(next))
    onDraft({ reps: next })
  }

  const done = set.completedAt != null

  return (
    <div className={done ? `${styles.setRow} ${styles.setDone}` : styles.setRow}>
      <span className={styles.setIndex}>{set.index + 1}</span>
      <div className={styles.fieldGroup}>
        <button type="button" className={styles.stepBtn} onClick={() => stepWeight(-2.5)}>
          −
        </button>
        <input
          className={styles.setInput}
          inputMode="decimal"
          value={weightStr}
          onChange={(e) => changeWeight(e.target.value)}
          placeholder="кг"
        />
        <button type="button" className={styles.stepBtn} onClick={() => stepWeight(2.5)}>
          +
        </button>
      </div>
      <div className={styles.fieldGroup}>
        <button type="button" className={styles.stepBtn} onClick={() => stepReps(-1)}>
          −
        </button>
        <input
          className={styles.setInput}
          inputMode="numeric"
          value={repsStr}
          onChange={(e) => changeReps(e.target.value)}
          placeholder="повт."
        />
        <button type="button" className={styles.stepBtn} onClick={() => stepReps(1)}>
          +
        </button>
      </div>
      <button
        type="button"
        className={done ? `${styles.doneBtn} ${styles.doneBtnOn}` : styles.doneBtn}
        onClick={onComplete}
      >
        ✓
      </button>

      <div className={styles.setMeta}>
        <label className={styles.warmup}>
          <input
            type="checkbox"
            checked={set.isWarmup ?? false}
            onChange={(e) => onToggleWarmup(e.target.checked)}
          />
          размин.
        </label>
        {set.restSecActual != null && (
          <label className={styles.restActual}>
            отдых
            <input
              className={styles.restInput}
              type="number"
              inputMode="numeric"
              value={set.restSecActual}
              onChange={(e) => onRestChange(parseInt(e.target.value, 10) || 0)}
            />
            с
          </label>
        )}
        <button
          type="button"
          className={styles.removeBtn}
          onClick={onRemove}
          aria-label="Удалить подход"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

// ---- Состояние В: итоги ----

function SummaryView({
  finished,
  completedWorkouts,
  catalog,
  onDone,
}: {
  finished: WorkoutSession
  completedWorkouts: WorkoutSession[]
  catalog: ReturnType<typeof combineExercises>
  onDone: () => void
}) {
  const stats = computeSessionStats(finished)
  const prev =
    finished.programId && finished.programDayId
      ? findLastSessionForDay(
          completedWorkouts.filter((w) => w.id !== finished.id),
          finished.programId,
          finished.programDayId,
        )
      : undefined
  const prevStats = prev ? computeSessionStats(prev) : undefined
  const bestBefore = bestStatsAcross(completedWorkouts.filter((w) => w.id !== finished.id))

  const volumeDelta = prevStats ? stats.volume - prevStats.volume : null

  return (
    <Page title="Итоги тренировки">
      <div className={styles.summary}>
        <div className={styles.statRow}>
          <span>Длительность</span>
          <span>{formatDurationSec(stats.durationSec)}</span>
        </div>
        <div className={styles.statRow}>
          <span>Рабочих подходов</span>
          <span>{stats.setCount}</span>
        </div>
        <div className={styles.statRow}>
          <span>Тоннаж</span>
          <span>{stats.volume > 0 ? `${Math.round(stats.volume)} кг` : '—'}</span>
        </div>
        {volumeDelta !== null && (
          <div className={styles.statRow}>
            <span>Тоннаж к прошлому разу</span>
            <span className={volumeDelta >= 0 ? styles.up : styles.down}>
              {volumeDelta >= 0 ? '+' : ''}
              {Math.round(volumeDelta)} кг
            </span>
          </div>
        )}
      </div>

      <h3 className={styles.sectionTitle}>Рекорды</h3>
      <ul className={styles.records}>
        {Object.entries(stats.byExercise).map(([exerciseId, best]) => {
          const name = exerciseName(catalog, exerciseId)
          const prevBest = bestBefore[exerciseId]
          const isWeightRecord =
            best.maxWeightKg != null &&
            (prevBest?.maxWeightKg == null || best.maxWeightKg > prevBest.maxWeightKg)
          return (
            <li key={exerciseId} className={styles.recordItem}>
              <span className={styles.recordName}>{name}</span>
              <span className={styles.recordValue}>
                {best.maxWeightKg != null && `${best.maxWeightKg} кг`}
                {best.maxWeightKg != null && ' · '}
                {best.maxReps != null && `${best.maxReps} повт.`}
                {best.maxE1RM != null && ` · 1ПМ ${Math.round(best.maxE1RM)}`}
                {isWeightRecord && <span className={styles.recordBadge}>🏆 новый</span>}
              </span>
            </li>
          )
        })}
      </ul>

      <Button full onClick={onDone}>
        Готово
      </Button>
    </Page>
  )
}
