import { useState } from 'react'
import {
  intervalPlannedSec,
  intervalTimerSec,
  roundsCount,
  roundsForTotal,
} from '../../domain/intervals'
import type { IntervalState } from '../../domain/intervals'
import { parseDecimalInput } from '../../domain/parse'
import type { IntervalPlan, PerformedSet, SessionExercise } from '../../domain/types'
import { formatRestSec } from '../../domain/workouts'
import Button from '../../ui/Button'
import { phaseLabel, timerElapsedSec } from './intervalTimer'
import type { IntervalTimer } from './intervalTimer'
import styles from './IntervalExercise.module.css'

function numStr(v: number | undefined): string {
  return v == null ? '' : String(v).replace('.', ',')
}

// Настройка интервалов: работа и отдых в секундах, общее время в минутах → число раундов.
export function IntervalFields({
  value,
  onChange,
  disabled,
}: {
  value: IntervalPlan
  onChange: (plan: IntervalPlan) => void
  disabled?: boolean
}) {
  const [work, setWork] = useState(() => String(value.workSec))
  const [rest, setRest] = useState(() => String(value.restSec))
  const [total, setTotal] = useState(() =>
    numStr(Math.round((intervalPlannedSec(value) / 60) * 10) / 10),
  )

  function apply(w: string, r: string, t: string) {
    const workSec = parseInt(w, 10)
    const restSec = parseInt(r, 10) || 0
    const min = parseDecimalInput(t)
    if (!workSec || workSec <= 0 || min == null || min <= 0) return
    onChange({ workSec, restSec, rounds: roundsForTotal(min * 60, workSec, restSec) })
  }

  return (
    <div>
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>Работа, с</span>
          <input
            inputMode="numeric"
            value={work}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '')
              setWork(v)
              apply(v, rest, total)
            }}
          />
        </label>
        <label className={styles.field}>
          <span>Отдых, с</span>
          <input
            inputMode="numeric"
            value={rest}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '')
              setRest(v)
              apply(work, v, total)
            }}
          />
        </label>
        <label className={styles.field}>
          <span>Всего, мин</span>
          <input
            inputMode="decimal"
            value={total}
            disabled={disabled}
            onChange={(e) => {
              setTotal(e.target.value)
              apply(work, rest, e.target.value)
            }}
          />
        </label>
      </div>
      <p className={styles.note}>= {roundsCount(value.rounds)}</p>
    </div>
  )
}

// Тело экрана интервального упражнения: настройка, вес, таймер, список раундов.
export function IntervalBody({
  exercise,
  bodyweight,
  timer,
  state,
  nowMs,
  onPlanChange,
  onWeightChange,
  onStart,
  onPause,
  onResume,
  onReset,
  onToggleRound,
  onRoundReps,
}: {
  exercise: SessionExercise
  bodyweight: boolean
  timer: IntervalTimer | null // таймер этого упражнения
  state: IntervalState | null
  nowMs: number
  onPlanChange: (plan: IntervalPlan) => void
  onWeightChange: (kg: number | undefined) => void
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onReset: () => void
  onToggleRound: (set: PerformedSet, done: boolean) => void
  onRoundReps: (set: PerformedSet, reps: number | undefined) => void
}) {
  const plan = exercise.interval as IntervalPlan
  const [weight, setWeight] = useState(() =>
    numStr(exercise.sets.find((s) => s.weightKg != null)?.weightKg),
  )
  const done = exercise.sets.filter((s) => (s.durationSec ?? 0) > 0).length
  const running = !!timer && timer.pausedMs == null

  const phase = state?.phase ?? null
  const remainingTotal = timer
    ? Math.max(0, intervalTimerSec(plan) - timerElapsedSec(timer, nowMs))
    : null
  const progress =
    state && state.phaseSec > 0 ? 1 - state.remainingSec / state.phaseSec : phase === 'done' ? 1 : 0

  return (
    <div>
      <section
        className={[
          styles.timer,
          phase === 'work' ? styles.tWork : '',
          phase === 'rest' ? styles.tRest : '',
          phase === 'prep' ? styles.tPrep : '',
          phase === 'done' ? styles.tDone : '',
        ].join(' ')}
        aria-live="polite"
      >
        <div className={styles.phase}>{phase ? phaseLabel(phase) : 'Таймер'}</div>
        <div className={styles.clock}>
          {state && phase !== 'done'
            ? formatRestSec(Math.ceil(state.remainingSec))
            : formatRestSec(plan.workSec)}
        </div>
        <div className={styles.round}>
          {state && phase !== 'done' && phase !== 'prep'
            ? `Раунд ${state.round + 1} из ${plan.rounds}`
            : phase === 'done'
              ? `${roundsCount(plan.rounds)} выполнено`
              : `${roundsCount(plan.rounds)}`}
          {remainingTotal != null &&
            phase !== 'done' &&
            ` · осталось ${formatRestSec(Math.ceil(remainingTotal))}`}
        </div>
        <div className={styles.bar}>
          <div className={styles.barFill} style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <div className={styles.controls}>
          {!timer && <Button onClick={onStart}>Старт</Button>}
          {timer && running && phase !== 'done' && (
            <Button variant="secondary" onClick={onPause}>
              Пауза
            </Button>
          )}
          {timer && !running && phase !== 'done' && <Button onClick={onResume}>Продолжить</Button>}
          {timer && (
            <Button variant="secondary" onClick={onReset}>
              {phase === 'done' ? 'Закрыть таймер' : 'Сброс'}
            </Button>
          )}
        </div>
        {!timer && done > 0 && (
          <p className={styles.note}>Таймер отметит раунды по порядку, уже отмеченные останутся.</p>
        )}
      </section>

      <section className={styles.card}>
        <IntervalFields
          key={`${plan.workSec}-${plan.restSec}-${plan.rounds}`}
          value={plan}
          onChange={onPlanChange}
          disabled={!!timer && phase !== 'done'}
        />
        {!bodyweight && (
          <label className={`${styles.field} ${styles.weight}`}>
            <span>Вес, кг (на все раунды)</span>
            <input
              inputMode="decimal"
              value={weight}
              placeholder="—"
              onChange={(e) => {
                setWeight(e.target.value)
                onWeightChange(parseDecimalInput(e.target.value) ?? undefined)
              }}
            />
          </label>
        )}
      </section>

      <h3 className={styles.listTitle}>
        Раунды · {done} из {plan.rounds}
      </h3>
      <ul className={styles.rounds}>
        {exercise.sets.map((s, i) => (
          <RoundRow
            key={s.id}
            n={i + 1}
            set={s}
            active={!!state && phase === 'work' && state.round === i}
            onToggle={(d) => onToggleRound(s, d)}
            onReps={(r) => onRoundReps(s, r)}
          />
        ))}
      </ul>
    </div>
  )
}

function RoundRow({
  n,
  set,
  active,
  onToggle,
  onReps,
}: {
  n: number
  set: PerformedSet
  active: boolean
  onToggle: (done: boolean) => void
  onReps: (reps: number | undefined) => void
}) {
  const [reps, setReps] = useState(() => numStr(set.reps))
  const isDone = (set.durationSec ?? 0) > 0
  return (
    <li
      className={[
        styles.roundRow,
        isDone ? styles.roundDone : '',
        active ? styles.roundActive : '',
      ].join(' ')}
    >
      <button
        type="button"
        className={styles.check}
        aria-label={isDone ? `Снять отметку с раунда ${n}` : `Отметить раунд ${n}`}
        onClick={() => onToggle(!isDone)}
      >
        {isDone ? '✓' : ''}
      </button>
      <span className={styles.roundName}>Раунд {n}</span>
      <label className={styles.repsField}>
        <input
          inputMode="numeric"
          value={reps}
          placeholder="—"
          aria-label={`Повторения в раунде ${n}`}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '')
            setReps(v)
            onReps(v ? parseInt(v, 10) : undefined)
          }}
        />
        <span>повт.</span>
      </label>
    </li>
  )
}

// Полоска над списком упражнений, пока идёт таймер другого экрана.
export function IntervalMiniBar({
  name,
  state,
  plan,
  paused,
  onOpen,
}: {
  name: string
  state: IntervalState
  plan: IntervalPlan
  paused: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className={[
        styles.mini,
        state.phase === 'work' ? styles.tWork : state.phase === 'rest' ? styles.tRest : '',
      ].join(' ')}
      onClick={onOpen}
    >
      <span className={styles.miniName}>⏱ {name}</span>
      <span className={styles.miniState}>
        {paused ? 'Пауза · ' : ''}
        {phaseLabel(state.phase)}
        {state.phase !== 'done' && ` ${formatRestSec(Math.ceil(state.remainingSec))}`}
        {(state.phase === 'work' || state.phase === 'rest') &&
          ` · ${state.round + 1}/${plan.rounds}`}
      </span>
    </button>
  )
}

// Мода «Подходы | Интервалы».
export function ModeSwitch({
  interval,
  onChange,
}: {
  interval: boolean
  onChange: (interval: boolean) => void
}) {
  return (
    <div className={styles.modeSwitch} role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={!interval}
        className={!interval ? styles.modeOn : ''}
        onClick={() => interval && onChange(false)}
      >
        Подходы
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={interval}
        className={interval ? styles.modeOn : ''}
        onClick={() => !interval && onChange(true)}
      >
        Интервалы
      </button>
    </div>
  )
}
