import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation, useNavigate } from 'react-router-dom'
import { db } from '../db/db'
import Page from '../components/Page'
import { StatsLink } from '../features/stats/StatsCommon'
import EmptyState from '../components/EmptyState'
import Button from '../ui/Button'
import ActionSheet from '../ui/ActionSheet'
import { builtinExercises } from '../content'
import { formatPlan } from '../domain/programs'
import { listCustomExercises } from '../db/repos/customExercisesRepo'
import { listPrograms } from '../db/repos/programsRepo'
import {
  getActiveWorkout,
  getWorkout,
  listWorkouts,
  saveWorkout,
  softDeleteWorkout,
} from '../db/repos/workoutsRepo'
import { combineExercises, exerciseName } from '../domain/catalog'
import type { CatalogExercise } from '../domain/catalog'
import { formatDateRu, formatDateShortRu, todayLocalDate } from '../domain/date'
import { parseDecimalInput } from '../domain/parse'
import {
  addExerciseToSession,
  addExtraSet,
  bestStatsAcross,
  buildSession,
  completeRoundsUpTo,
  computeSessionStats,
  exerciseHasData,
  exerciseHasNote,
  finalizeSession,
  findLastSessionForDay,
  isEntryFilled,
  isSetFilled,
  lastExerciseInSession,
  markRound,
  performedSetsInOrder,
  removeSessionExercise,
  removeSet,
  replaceSessionExercise,
  sessionHasData,
  setExerciseInterval,
  setExerciseNote,
  setIntervalWeight,
  toggleExerciseTag,
  updateSet,
  previousMainSetHints,
} from '../domain/workouts'
import type { PrevSetHints, SetHint } from '../domain/workouts'
import { EXERCISE_TAG_LABELS, EXERCISE_TAG_ORDER } from '../domain/labels'
import type {
  ExerciseTag,
  IntervalPlan,
  PerformedSet,
  Program,
  SessionExercise,
  WorkoutSession,
} from '../domain/types'
import { DEFAULT_INTERVAL, roundsCount } from '../domain/intervals'
import type { IntervalState } from '../domain/intervals'
import { IntervalBody, IntervalMiniBar, ModeSwitch } from '../features/workout/IntervalExercise'
import {
  pauseTimer,
  resumeTimer,
  startTimer,
  useIntervalTicker,
} from '../features/workout/intervalTimer'
import type { IntervalTimer } from '../features/workout/intervalTimer'
import { useLongPress } from '../hooks/useLongPress'
import { useWakeLock } from '../hooks/useWakeLock'
import ExerciseEditor from '../features/exercises/ExerciseEditor'
import { countRu } from '../domain/plural'
import styles from './WorkoutScreen.module.css'

// Редактор тренировки.
// new  — новая: в базу попадает, только когда вписан хотя бы один подход;
//        «Выйти без сохранения» убирает её целиком.
// edit — уже сохранённая: правки живут в памяти до «Сохранить».
interface EditorState {
  session: WorkoutSession
  mode: 'new' | 'edit'
  persisted: boolean
  dirty: boolean
}

type Catalog = ReturnType<typeof combineExercises>

export default function WorkoutScreen() {
  const [editor, setEditorState] = useState<EditorState | null>(null)
  const editorRef = useRef<EditorState | null>(null)
  const [finished, setFinished] = useState<WorkoutSession | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  const programs = useLiveQuery(() => listPrograms(), [], [])
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const completedWorkouts = useLiveQuery(() => listWorkouts(), [], [])
  const profile = useLiveQuery(() => db.profile.toCollection().first(), [])

  const [keepAwake, setKeepAwake] = useState(() => {
    try {
      return localStorage.getItem('sport.keepAwake') === '1'
    } catch {
      return false
    }
  })
  useWakeLock(keepAwake && editor !== null)

  const catalog = combineExercises(builtinExercises, customExercises ?? [])
  const activeProgram = (programs ?? []).find((p) => p.id === profile?.activeProgramId)

  function setEditor(next: EditorState | null) {
    editorRef.current = next
    setEditorState(next)
  }

  function showFlash(text: string) {
    setFlash(text)
    window.setTimeout(() => setFlash((cur) => (cur === text ? null : cur)), 3500)
  }

  // Незавершённая (уже с данными) тренировка — открыть при входе на вкладку.
  // Переход из статистики «Изменить» — открыть нужную тренировку.
  const editId = (location.state as { editWorkoutId?: string } | null)?.editWorkoutId
  useEffect(() => {
    let cancelled = false
    if (editId) {
      void getWorkout(editId).then((s) => {
        if (cancelled) return
        if (s && !s.deletedAt)
          setEditor({ session: s, mode: 'edit', persisted: true, dirty: false })
        navigate('/workout', { replace: true, state: null })
      })
    } else if (!editorRef.current) {
      void getActiveWorkout().then((s) => {
        if (!cancelled && s && !editorRef.current) {
          setEditor({ session: s, mode: 'new', persisted: true, dirty: false })
        }
      })
    }
    return () => {
      cancelled = true
    }
  }, [editId, navigate])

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
  const isBodyweight = (id: string) => {
    const e = catalog.find((x) => x.id === id)
    return e?.metric === 'bodyweight_reps' || e?.equipment === 'bodyweight'
  }

  function openFree() {
    const s = buildSession(undefined, undefined, nameFor, todayLocalDate())
    setEditor({ session: s, mode: 'new', persisted: false, dirty: false })
  }

  function openDay(program: Program, dayIndex: number) {
    const day = program.days[dayIndex]
    const s = buildSession(program, day, nameFor, todayLocalDate(), undefined, isBodyweight)
    setEditor({ session: s, mode: 'new', persisted: false, dirty: false })
  }

  function openExisting(session: WorkoutSession) {
    setEditor({ session, mode: 'edit', persisted: true, dirty: false })
  }

  async function deleteWorkout(session: WorkoutSession) {
    const name = session.dayNameSnapshot ?? session.programNameSnapshot ?? 'Тренировка'
    if (!window.confirm(`Удалить тренировку «${name}» за ${formatDateRu(session.date)}?`))
      return false
    await softDeleteWorkout(session.id)
    showFlash('Тренировка удалена')
    return true
  }

  function mutate(fn: (s: WorkoutSession) => WorkoutSession) {
    const cur = editorRef.current
    if (!cur) return
    const next: EditorState = { ...cur, session: fn(cur.session), dirty: true }
    if (cur.mode === 'new') {
      // Черновик хранится в базе, только пока в нём есть хоть одна запись.
      if (sessionHasData(next.session)) {
        next.persisted = true
        void saveWorkout(next.session)
      } else if (cur.persisted) {
        next.persisted = false
        void softDeleteWorkout(next.session.id)
      }
    }
    setEditor(next)
  }

  async function handleCancel() {
    const cur = editorRef.current
    if (!cur) return
    if (cur.mode === 'new') {
      if (
        sessionHasData(cur.session) &&
        !window.confirm('Выйти без сохранения? Введённое пропадёт.')
      )
        return
      if (cur.persisted) await softDeleteWorkout(cur.session.id)
      setEditor(null)
      showFlash('Тренировка не сохранена')
    } else {
      if (cur.dirty && !window.confirm('Выйти без сохранения изменений?')) return
      setEditor(null)
    }
  }

  async function handleSave() {
    const cur = editorRef.current
    if (!cur) return
    if (!sessionHasData(cur.session)) {
      if (cur.mode === 'new') {
        if (cur.persisted) await softDeleteWorkout(cur.session.id)
        setEditor(null)
        showFlash('Ничего не вписано — тренировка не сохранена')
        return
      }
      if (!window.confirm('В тренировке не осталось подходов. Удалить её?')) return
      await softDeleteWorkout(cur.session.id)
      setEditor(null)
      showFlash('Тренировка удалена')
      return
    }
    const done = await saveWorkout(finalizeSession(cur.session))
    setEditor(null)
    if (cur.mode === 'new') setFinished(done)
    else showFlash('Изменения сохранены')
  }

  async function handleDeleteFromEditor() {
    const cur = editorRef.current
    if (!cur) return
    if (cur.mode === 'new' && !cur.persisted) {
      setEditor(null)
      return
    }
    if (await deleteWorkout(cur.session)) setEditor(null)
  }

  if (finished) {
    return (
      <SummaryView
        finished={finished}
        completedWorkouts={completedWorkouts ?? []}
        catalog={catalog}
        onDone={() => setFinished(null)}
      />
    )
  }

  if (editor) {
    return (
      <WorkoutEditor
        editor={editor}
        completedWorkouts={completedWorkouts ?? []}
        catalog={catalog}
        isBodyweight={isBodyweight}
        keepAwake={keepAwake}
        onToggleKeepAwake={toggleKeepAwake}
        mutate={mutate}
        onCancel={() => void handleCancel()}
        onSave={() => void handleSave()}
        onDelete={() => void handleDeleteFromEditor()}
      />
    )
  }

  return (
    <HomeView
      activeProgram={activeProgram}
      completedWorkouts={completedWorkouts ?? []}
      flash={flash}
      onOpenFree={openFree}
      onOpenDay={openDay}
      onOpenExisting={openExisting}
      onDelete={(s) => void deleteWorkout(s)}
    />
  )
}

// ---- Главный экран вкладки ----

function HomeView({
  activeProgram,
  completedWorkouts,
  flash,
  onOpenFree,
  onOpenDay,
  onOpenExisting,
  onDelete,
}: {
  activeProgram: Program | undefined
  completedWorkouts: WorkoutSession[]
  flash: string | null
  onOpenFree: () => void
  onOpenDay: (program: Program, dayIndex: number) => void
  onOpenExisting: (s: WorkoutSession) => void
  onDelete: (s: WorkoutSession) => void
}) {
  const [menuFor, setMenuFor] = useState<WorkoutSession | null>(null)
  const [showAll, setShowAll] = useState(false)

  let nextDay = 0
  if (activeProgram) {
    const last = completedWorkouts.find((w) => w.programId === activeProgram.id)
    if (last && activeProgram.days.length > 0) {
      const idx = activeProgram.days.findIndex((d) => d.id === last.programDayId)
      if (idx >= 0) nextDay = (idx + 1) % activeProgram.days.length
    }
  }

  const shown = showAll ? completedWorkouts : completedWorkouts.slice(0, 7)

  return (
    <Page title="Тренировка" action={<StatsLink to="/stats/workout" />}>
      {flash && (
        <div className={styles.flash} role="status">
          {flash}
        </div>
      )}

      {activeProgram ? (
        <section className={styles.card}>
          <h2 className={styles.programName}>{activeProgram.name}</h2>
          <p className={styles.hint}>Выберите тренировку — откроется список упражнений.</p>
          <div className={styles.dayList}>
            {activeProgram.days.map((day, i) => (
              <button
                key={day.id}
                type="button"
                className={styles.dayButton}
                onClick={() => onOpenDay(activeProgram, i)}
              >
                <span className={styles.dayText}>
                  <span className={styles.dayName}>
                    {day.name}
                    {i === nextDay && <span className={styles.nextBadge}>следующая</span>}
                  </span>
                  <span className={styles.daySub}>{exercisesCount(day.exercises.length)}</span>
                </span>
                <span className={styles.chevron}>›</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <EmptyState
          title="Нет активной программы"
          description="Выберите программу на вкладке «Программы» или запишите свободную тренировку."
        />
      )}

      <Button full variant="secondary" onClick={onOpenFree}>
        Свободная тренировка
      </Button>

      {completedWorkouts.length > 0 && (
        <section className={styles.card} style={{ marginTop: 16 }}>
          <h3 className={styles.sectionTitle}>Записанные тренировки</h3>
          <p className={styles.hint}>Нажмите, чтобы открыть. Зажмите — изменить или удалить.</p>
          <ul className={styles.recentList}>
            {shown.map((w) => (
              <WorkoutRow
                key={w.id}
                session={w}
                onOpen={() => onOpenExisting(w)}
                onMenu={() => setMenuFor(w)}
              />
            ))}
          </ul>
          {completedWorkouts.length > shown.length && (
            <Button full variant="secondary" onClick={() => setShowAll(true)}>
              Показать все ({completedWorkouts.length})
            </Button>
          )}
        </section>
      )}

      {menuFor && (
        <ActionSheet
          title={`${formatDateRu(menuFor.date)} · ${workoutTitle(menuFor)}`}
          actions={[
            { label: 'Изменить', onSelect: () => onOpenExisting(menuFor) },
            { label: 'Удалить', danger: true, onSelect: () => onDelete(menuFor) },
          ]}
          onClose={() => setMenuFor(null)}
        />
      )}
    </Page>
  )
}

function WorkoutRow({
  session,
  onOpen,
  onMenu,
}: {
  session: WorkoutSession
  onOpen: () => void
  onMenu: () => void
}) {
  const press = useLongPress(onMenu, onOpen)
  const stats = computeSessionStats(session)
  return (
    <li className={styles.recentItem}>
      <button type="button" className={`${styles.recentMain} ${styles.pressable}`} {...press}>
        <span className={styles.recentDate}>{formatDateRu(session.date)}</span>
        <span className={styles.recentName}>
          {workoutTitle(session)} · {stats.setCount} подх.
        </span>
      </button>
      <button type="button" className={styles.moreBtn} onClick={onMenu} aria-label="Действия">
        ⋯
      </button>
    </li>
  )
}

function workoutTitle(s: WorkoutSession): string {
  return s.dayNameSnapshot ?? s.programNameSnapshot ?? 'Свободная тренировка'
}

function exercisesCount(n: number): string {
  return countRu(n, 'упражнение', 'упражнения', 'упражнений')
}

// ---- Редактор тренировки: список упражнений → упражнение с подходами ----

function WorkoutEditor({
  editor,
  completedWorkouts,
  catalog,
  isBodyweight,
  keepAwake,
  onToggleKeepAwake,
  mutate,
  onCancel,
  onSave,
  onDelete,
}: {
  editor: EditorState
  completedWorkouts: WorkoutSession[]
  catalog: Catalog
  isBodyweight: (id: string) => boolean
  keepAwake: boolean
  onToggleKeepAwake: () => void
  mutate: (fn: (s: WorkoutSession) => WorkoutSession) => void
  onCancel: () => void
  onSave: () => void
  onDelete: () => void
}) {
  const { session, mode } = editor
  const [openId, setOpenId] = useState<string | null>(null)
  const [exMenu, setExMenu] = useState<SessionExercise | null>(null)
  const [picker, setPicker] = useState<
    null | { mode: 'add' } | { mode: 'replace'; sessionExerciseId: string }
  >(null)

  const [timerRaw, setTimer] = useState<IntervalTimer | null>(null)
  const timerEx = timerRaw
    ? session.exercises.find((e) => e.id === timerRaw.sessionExerciseId)
    : undefined
  const timer = timerEx?.interval ? timerRaw : null
  const { state: timerState, nowMs } = useIntervalTicker(timer, (exId, count, at) =>
    mutate((cur) => completeRoundsUpTo(cur, exId, count, at)),
  )
  useWakeLock(!!timer && timer.pausedMs == null)

  const others = completedWorkouts.filter((w) => w.id !== session.id)
  const openIndex = session.exercises.findIndex((e) => e.id === openId)
  const openEx = openIndex >= 0 ? session.exercises[openIndex] : undefined
  const title = workoutTitle(session)

  function lastNoteFor(exerciseId: string): SessionExercise | undefined {
    const w = others.find((x) => lastExerciseInSession(x, exerciseId))
    const ex = w ? lastExerciseInSession(w, exerciseId) : undefined
    return ex && exerciseHasNote(ex) ? ex : undefined
  }

  const header = (
    <div className={styles.editorBar}>
      <button type="button" className={styles.barBtn} onClick={onCancel}>
        {mode === 'new' ? 'Выйти без сохранения' : 'Отмена'}
      </button>
      <button type="button" className={`${styles.barBtn} ${styles.barSave}`} onClick={onSave}>
        Сохранить
      </button>
    </div>
  )

  const pickerEl = picker && (
    <PickerOverlay
      mode={picker.mode}
      catalog={catalog}
      onPick={(e) => {
        if (picker.mode === 'replace') {
          mutate((cur) => replaceSessionExercise(cur, picker.sessionExerciseId, e.id, e.name))
        } else {
          mutate((cur) => addExerciseToSession(cur, e.id, e.name, undefined, isBodyweight(e.id)))
        }
        setPicker(null)
      }}
      onClose={() => setPicker(null)}
    />
  )

  if (openEx) {
    return (
      <Page title={title}>
        {header}
        <ExerciseDetail
          key={openEx.id}
          exercise={openEx}
          position={`${openIndex + 1} из ${session.exercises.length}`}
          lastSession={others.find((w) => lastExerciseInSession(w, openEx.exerciseId))}
          hints={previousMainSetHints(others, openEx.exerciseId)}
          bodyweight={isBodyweight(openEx.exerciseId)}
          timer={timer && timer.sessionExerciseId === openEx.id ? timer : null}
          timerState={timer && timer.sessionExerciseId === openEx.id ? timerState : null}
          nowMs={nowMs}
          setTimer={setTimer}
          otherTimerRunning={!!timer && timer.sessionExerciseId !== openEx.id}
          mutate={mutate}
          onBack={() => setOpenId(null)}
          onPrev={openIndex > 0 ? () => setOpenId(session.exercises[openIndex - 1].id) : undefined}
          onNext={
            openIndex < session.exercises.length - 1
              ? () => setOpenId(session.exercises[openIndex + 1].id)
              : undefined
          }
        />
      </Page>
    )
  }

  return (
    <Page title={title}>
      {header}

      <label className={styles.dateRow}>
        <span>Дата</span>
        <input
          type="date"
          className={styles.dateInput}
          value={session.date}
          max={todayLocalDate()}
          onChange={(e) => {
            const date = e.target.value
            if (date) mutate((cur) => ({ ...cur, date }))
          }}
        />
      </label>

      {timer && timerEx?.interval && timerState && (
        <IntervalMiniBar
          name={timerEx.exerciseNameSnapshot}
          state={timerState}
          plan={timer.plan}
          paused={timer.pausedMs != null}
          onOpen={() => setOpenId(timerEx.id)}
        />
      )}

      {session.exercises.length === 0 && (
        <EmptyState title="Упражнений пока нет" description="Добавьте первое упражнение." />
      )}

      <ol className={styles.exList}>
        {session.exercises.map((ex, i) => (
          <ExerciseRow
            key={ex.id}
            index={i}
            exercise={ex}
            lastNote={lastNoteFor(ex.exerciseId)}
            onOpen={() => setOpenId(ex.id)}
            onMenu={() => setExMenu(ex)}
          />
        ))}
      </ol>

      <Button full variant="secondary" onClick={() => setPicker({ mode: 'add' })}>
        + Добавить упражнение
      </Button>

      <label className={styles.keepAwake}>
        <input type="checkbox" checked={keepAwake} onChange={onToggleKeepAwake} />
        Не гасить экран
      </label>

      {(mode === 'edit' || editor.persisted) && (
        <button type="button" className={styles.deleteWorkout} onClick={onDelete}>
          Удалить тренировку
        </button>
      )}

      {exMenu && (
        <ActionSheet
          title={exMenu.exerciseNameSnapshot}
          actions={[
            { label: 'Изменить подходы', onSelect: () => setOpenId(exMenu.id) },
            {
              label: 'Заменить упражнение',
              onSelect: () => setPicker({ mode: 'replace', sessionExerciseId: exMenu.id }),
            },
            {
              label: 'Удалить',
              danger: true,
              onSelect: () => {
                if (
                  !exerciseHasData(exMenu) ||
                  window.confirm(`Удалить «${exMenu.exerciseNameSnapshot}» со всеми подходами?`)
                ) {
                  mutate((cur) => removeSessionExercise(cur, exMenu.id))
                }
              },
            },
          ]}
          onClose={() => setExMenu(null)}
        />
      )}
      {pickerEl}
    </Page>
  )
}

function ExerciseRow({
  index,
  exercise,
  lastNote,
  onOpen,
  onMenu,
}: {
  index: number
  exercise: SessionExercise
  lastNote?: SessionExercise
  onOpen: () => void
  onMenu: () => void
}) {
  const press = useLongPress(onMenu, onOpen)
  const filled = exercise.sets.filter((s) => isEntryFilled(exercise, s)).length
  const total = exercise.sets.length
  const status =
    filled === 0
      ? exercise.interval
        ? roundsCount(total)
        : `${total} подх.`
      : `${filled} из ${total}`
  return (
    <li className={styles.exItem}>
      <button
        type="button"
        className={`${styles.exRowBtn} ${styles.pressable} ${filled > 0 && filled >= total ? styles.exDone : ''}`}
        {...press}
      >
        <span className={styles.exNum}>{index + 1}</span>
        <span className={styles.exText}>
          <span className={styles.exName}>{exercise.exerciseNameSnapshot}</span>
          {(exercise.plan || exercise.interval) && (
            <span className={styles.exPlan}>{planText(exercise)}</span>
          )}
          {lastNote && <span className={styles.exLastNote}>💬 {noteSummary(lastNote)}</span>}
        </span>
        <span className={styles.exStatus}>{status}</span>
      </button>
    </li>
  )
}

function ExerciseDetail({
  exercise,
  position,
  lastSession,
  hints,
  bodyweight,
  timer,
  timerState,
  nowMs,
  setTimer,
  otherTimerRunning,
  mutate,
  onBack,
  onPrev,
  onNext,
}: {
  exercise: SessionExercise
  position: string
  lastSession: WorkoutSession | undefined
  hints: PrevSetHints
  bodyweight: boolean
  timer: IntervalTimer | null
  timerState: IntervalState | null
  nowMs: number
  setTimer: (t: IntervalTimer | null) => void
  otherTimerRunning: boolean
  mutate: (fn: (s: WorkoutSession) => WorkoutSession) => void
  onBack: () => void
  onPrev?: () => void
  onNext?: () => void
}) {
  const [menuFor, setMenuFor] = useState<PerformedSet | null>(null)
  const focusRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const lastEx = lastSession ? lastExerciseInSession(lastSession, exercise.exerciseId) : undefined
  // В строке «В прошлый раз» — только основные подходы, без дополнительных.
  const lastSets = lastEx
    ? performedSetsInOrder(lastEx).filter((s) => s.completedAt && !s.isExtra)
    : []

  const warmTotal = exercise.sets.filter((s) => s.isWarmup && !s.isExtra).length
  const labelled = exercise.sets.map((s, i) => {
    const kind = (x: PerformedSet) => (x.isExtra ? 'extra' : x.isWarmup ? 'warm' : 'work')
    const n = exercise.sets.slice(0, i + 1).filter((x) => kind(x) === kind(s)).length
    const prev = s.isExtra ? undefined : (s.isWarmup ? hints.warmup : hints.work)[n]
    return { set: s, n, prev }
  })

  return (
    <div>
      <button type="button" className={styles.backBtn} onClick={onBack}>
        ‹ Все упражнения
      </button>
      <div className={styles.detailHead}>
        <span className={styles.position}>Упражнение {position}</span>
        <h2 className={styles.detailName}>{exercise.exerciseNameSnapshot}</h2>
        {(exercise.plan || exercise.interval) && (
          <p className={styles.exPlan}>{planText(exercise)}</p>
        )}
        {lastSession && (
          <p className={styles.exPlan}>
            В прошлый раз ({formatDateRu(lastSession.date)}):{' '}
            {lastEx?.interval ? formatIntervalResult(lastEx) : formatSets(lastSets)}
          </p>
        )}
        {lastEx && exerciseHasNote(lastEx) && <LastNote exercise={lastEx} />}
      </div>

      <ModeSwitch
        interval={!!exercise.interval}
        onChange={(toInterval) => {
          const hasData = exerciseHasData(exercise)
          if (
            hasData &&
            !window.confirm(
              toInterval
                ? 'Перевести в интервалы? Вписанные подходы пропадут.'
                : 'Перевести в подходы? Выполненные раунды станут подходами.',
            )
          )
            return
          if (!toInterval && timer) setTimer(null)
          const plan: IntervalPlan | undefined = toInterval ? { ...DEFAULT_INTERVAL } : undefined
          mutate((cur) => setExerciseInterval(cur, exercise.id, plan, bodyweight))
        }}
      />

      {exercise.interval ? (
        <IntervalBody
          key={`${exercise.id}-${exercise.sets.length}`}
          exercise={exercise}
          bodyweight={bodyweight}
          timer={timer}
          state={timerState}
          nowMs={nowMs}
          onPlanChange={(plan) => {
            if (timer) setTimer(null)
            mutate((cur) => setExerciseInterval(cur, exercise.id, plan, bodyweight))
          }}
          onWeightChange={(kg) => mutate((cur) => setIntervalWeight(cur, exercise.id, kg))}
          onStart={() => {
            if (
              otherTimerRunning &&
              !window.confirm('Идёт таймер другого упражнения. Остановить его и запустить этот?')
            )
              return
            setTimer(startTimer(exercise.id, exercise.interval as IntervalPlan))
          }}
          onPause={() => timer && setTimer(pauseTimer(timer))}
          onResume={() => timer && setTimer(resumeTimer(timer))}
          onReset={() => setTimer(null)}
          onToggleRound={(set, done) => mutate((cur) => markRound(cur, exercise.id, set.id, done))}
          onRoundReps={(set, reps) =>
            mutate((cur) => updateSet(cur, exercise.id, set.id, { reps }))
          }
        />
      ) : (
        <>
          {labelled.map(({ set, n, prev }) => (
            <SetCard
              key={set.id}
              set={set}
              label={
                set.isExtra
                  ? `Дополнительный подход ${n}`
                  : set.isWarmup
                    ? `Разминочный подход${warmTotal > 1 ? ` ${n}` : ''}`
                    : `Рабочий подход ${n}`
              }
              prev={prev}
              inputRef={(el) => {
                focusRefs.current[set.id] = el
              }}
              onChange={(patch) => mutate((cur) => updateSet(cur, exercise.id, set.id, patch))}
              onMenu={() => setMenuFor(set)}
            />
          ))}

          <Button
            full
            variant="secondary"
            onClick={() => mutate((cur) => addExtraSet(cur, exercise.id))}
          >
            + Подход
          </Button>
        </>
      )}

      <NoteEditor
        exercise={exercise}
        onToggleTag={(tag) => mutate((cur) => toggleExerciseTag(cur, exercise.id, tag))}
        onNote={(note) => mutate((cur) => setExerciseNote(cur, exercise.id, note))}
      />

      <div className={styles.navRow}>
        <Button variant="secondary" disabled={!onPrev} onClick={onPrev}>
          ‹ Предыдущее
        </Button>
        {onNext ? (
          <Button onClick={onNext}>Следующее ›</Button>
        ) : (
          <Button onClick={onBack}>К списку</Button>
        )}
      </div>

      {menuFor && (
        <ActionSheet
          title={menuFor.isWarmup ? 'Разминочный подход' : 'Рабочий подход'}
          actions={[
            {
              label: 'Изменить',
              onSelect: () => window.setTimeout(() => focusRefs.current[menuFor.id]?.focus(), 50),
            },
            {
              label: menuFor.isWarmup ? 'Сделать рабочим' : 'Сделать разминочным',
              onSelect: () =>
                mutate((cur) =>
                  updateSet(cur, exercise.id, menuFor.id, { isWarmup: !menuFor.isWarmup }),
                ),
            },
            {
              label: 'Удалить подход',
              danger: true,
              onSelect: () => mutate((cur) => removeSet(cur, exercise.id, menuFor.id)),
            },
          ]}
          onClose={() => setMenuFor(null)}
        />
      )}
    </div>
  )
}

// ---- Заметка к упражнению ----

function noteSummary(ex: SessionExercise): string {
  const parts = (ex.tags ?? []).map((t) => EXERCISE_TAG_LABELS[t])
  if (ex.note?.trim()) parts.push(ex.note.trim())
  return parts.join(' · ')
}

function LastNote({ exercise }: { exercise: SessionExercise }) {
  return (
    <div className={styles.lastNote}>
      <span className={styles.lastNoteTitle}>Заметка с прошлого раза</span>
      {(exercise.tags?.length ?? 0) > 0 && (
        <div className={styles.tagRow}>
          {EXERCISE_TAG_ORDER.filter((t) => exercise.tags?.includes(t)).map((t) => (
            <span key={t} className={`${styles.tag} ${styles.tagOn} ${styles[`tag_${t}`]}`}>
              {EXERCISE_TAG_LABELS[t]}
            </span>
          ))}
        </div>
      )}
      {exercise.note?.trim() && <p className={styles.lastNoteText}>{exercise.note.trim()}</p>}
    </div>
  )
}

function NoteEditor({
  exercise,
  onToggleTag,
  onNote,
}: {
  exercise: SessionExercise
  onToggleTag: (tag: ExerciseTag) => void
  onNote: (note: string) => void
}) {
  const [text, setText] = useState(() => exercise.note ?? '')
  const hasNote = exerciseHasNote(exercise)
  const [editing, setEditing] = useState(false)

  if (!editing && !hasNote) {
    return (
      <button type="button" className={styles.addNoteBtn} onClick={() => setEditing(true)}>
        📝 Добавить заметку к упражнению
      </button>
    )
  }

  if (!editing) {
    return (
      <section className={styles.noteBox}>
        <div className={styles.noteHead}>
          <span className={styles.noteTitle}>📝 Заметка к упражнению</span>
          <button type="button" className={styles.noteEditBtn} onClick={() => setEditing(true)}>
            Изменить
          </button>
        </div>
        {(exercise.tags?.length ?? 0) > 0 && (
          <div className={styles.tagRow}>
            {EXERCISE_TAG_ORDER.filter((t) => exercise.tags?.includes(t)).map((t) => (
              <span key={t} className={`${styles.tag} ${styles.tagOn} ${styles[`tag_${t}`]}`}>
                {EXERCISE_TAG_LABELS[t]}
              </span>
            ))}
          </div>
        )}
        {exercise.note?.trim() && <p className={styles.lastNoteText}>{exercise.note.trim()}</p>}
      </section>
    )
  }

  return (
    <section className={styles.noteBox}>
      <span className={styles.noteTitle}>📝 Заметка к упражнению на следующий раз</span>
      <div className={styles.tagGrid}>
        {EXERCISE_TAG_ORDER.map((t) => {
          const on = exercise.tags?.includes(t) ?? false
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              className={`${styles.tag} ${on ? `${styles.tagOn} ${styles[`tag_${t}`]}` : ''}`}
              onClick={() => onToggleTag(t)}
            >
              {EXERCISE_TAG_LABELS[t]}
            </button>
          )
        })}
      </div>
      <textarea
        className={styles.noteInput}
        rows={2}
        value={text}
        autoFocus={!hasNote}
        placeholder="Например: последние повторы еле дожал / шло легко, можно больше"
        onChange={(e) => {
          setText(e.target.value)
          onNote(e.target.value)
        }}
      />
      <Button full onClick={() => setEditing(false)}>
        Готово
      </Button>
    </section>
  )
}

function numStr(v: number | undefined): string {
  return v == null ? '' : String(v).replace('.', ',')
}

function SetCard({
  set,
  label,
  prev,
  inputRef,
  onChange,
  onMenu,
}: {
  set: PerformedSet
  label: string
  prev: SetHint | undefined
  inputRef: (el: HTMLInputElement | null) => void
  onChange: (patch: Partial<PerformedSet>) => void
  onMenu: () => void
}) {
  const [weight, setWeight] = useState(() => numStr(set.weightKg))
  const [reps, setReps] = useState(() => numStr(set.reps))
  const [rest, setRest] = useState(() =>
    set.restSecActual != null ? numStr(Math.round((set.restSecActual / 60) * 100) / 100) : '',
  )
  const press = useLongPress(onMenu)
  const filled = isSetFilled(set)

  return (
    <div
      className={[
        styles.setCard,
        set.isWarmup ? styles.setWarm : '',
        filled ? styles.setFilled : '',
      ].join(' ')}
    >
      <div className={`${styles.setHead} ${styles.pressable}`} {...press}>
        <span className={styles.setLabel}>{label}</span>
        <button
          type="button"
          className={styles.moreBtn}
          onClick={(e) => {
            e.stopPropagation()
            onMenu()
          }}
          aria-label="Действия с подходом"
        >
          ⋯
        </button>
      </div>
      <div className={styles.setFields}>
        <label className={styles.field}>
          <span>Вес, кг</span>
          <input
            ref={inputRef}
            inputMode="decimal"
            value={weight}
            placeholder={prev?.set.weightKg != null ? numStr(prev.set.weightKg) : '—'}
            onChange={(e) => {
              setWeight(e.target.value)
              const v = parseDecimalInput(e.target.value)
              onChange({ weightKg: v ?? undefined })
            }}
          />
        </label>
        <label className={styles.field}>
          <span>Повторения</span>
          <input
            inputMode="numeric"
            value={reps}
            placeholder={prev?.set.reps != null ? String(prev.set.reps) : '—'}
            onChange={(e) => {
              const clean = e.target.value.replace(/\D/g, '')
              setReps(clean)
              onChange({ reps: clean ? parseInt(clean, 10) : undefined })
            }}
          />
        </label>
        <label className={styles.field}>
          <span>Отдых, мин</span>
          <input
            inputMode="decimal"
            value={rest}
            placeholder="—"
            onChange={(e) => {
              setRest(e.target.value)
              const v = parseDecimalInput(e.target.value)
              onChange({ restSecActual: v != null ? Math.round(v * 60) : undefined })
            }}
          />
        </label>
      </div>
      {prev && !filled && (
        <div className={styles.prevHint}>результат за {formatDateShortRu(prev.date)}</div>
      )}
    </div>
  )
}

function planText(ex: SessionExercise): string {
  if (ex.interval)
    return formatPlan({ sets: 0, repsMin: 0, repsMax: 0, restSec: 0, interval: ex.interval })
  return ex.plan ? formatPlan(ex.plan) : ''
}

// «8 раундов по 30 с, 16 кг, 64 повт.»
function formatIntervalResult(ex: SessionExercise): string {
  const done = ex.sets.filter(
    (s) => s.completedAt && ((s.durationSec ?? 0) > 0 || (s.reps ?? 0) > 0),
  )
  if (done.length === 0) return '—'
  const work = ex.interval?.workSec ?? done[0].durationSec ?? 0
  const weight = done.find((s) => (s.weightKg ?? 0) > 0)?.weightKg
  const reps = done.reduce((sum, s) => sum + (s.reps ?? 0), 0)
  let text = `${roundsCount(done.length)} по ${work} с`
  if (weight) text += `, ${numStr(weight)} кг`
  if (reps > 0) text += `, ${reps} повт.`
  return text
}

function formatSets(sets: PerformedSet[]): string {
  if (sets.length === 0) return '—'
  return sets
    .map((s) => {
      if (s.weightKg != null && s.reps != null) return `${numStr(s.weightKg)}×${s.reps}`
      if (s.reps != null) return `${s.reps} повт.`
      return `${s.durationSec ?? 0} с`
    })
    .join(', ')
}

function PickerOverlay({
  mode,
  catalog,
  onPick,
  onClose,
}: {
  mode: 'add' | 'replace'
  catalog: CatalogExercise[]
  onPick: (e: CatalogExercise) => void
  onClose: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const list = q ? catalog.filter((e) => e.name.toLowerCase().includes(q)) : catalog

  return (
    <div className={styles.pickerOverlay}>
      <div className={styles.picker}>
        {creating ? (
          <ExerciseEditor
            onSaved={(exercise) => {
              onPick(exercise)
              setCreating(false)
            }}
            onClose={() => setCreating(false)}
          />
        ) : (
          <>
            <h3 className={styles.pickerTitle}>
              {mode === 'replace' ? 'Заменить упражнение' : 'Добавить упражнение'}
            </h3>
            <input
              className={styles.search}
              placeholder="Поиск"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <ul className={styles.pickerList}>
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" className={styles.pickerItem} onClick={() => onPick(e)}>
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

// ---- Итоги после сохранения новой тренировки ----

function SummaryView({
  finished,
  completedWorkouts,
  catalog,
  onDone,
}: {
  finished: WorkoutSession
  completedWorkouts: WorkoutSession[]
  catalog: Catalog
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
    <Page title="Тренировка сохранена">
      <div className={styles.summary}>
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
            best.maxWeightKg > 0 &&
            (prevBest?.maxWeightKg == null || best.maxWeightKg > prevBest.maxWeightKg)
          return (
            <li key={exerciseId} className={styles.recordItem}>
              <span className={styles.recordName}>{name}</span>
              <span className={styles.recordValue}>
                {best.maxWeightKg != null && `${best.maxWeightKg} кг`}
                {best.maxWeightKg != null && ' · '}
                {best.maxReps != null && `${best.maxReps} повт.`}
                {best.maxE1RM != null && best.maxE1RM > 0 && ` · 1ПМ ${Math.round(best.maxE1RM)}`}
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
