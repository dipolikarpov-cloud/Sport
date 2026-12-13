import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import ActionSheet from '../ui/ActionSheet'
import { useLongPress } from '../hooks/useLongPress'
import { softDeleteWorkout } from '../db/repos/workoutsRepo'
import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import { BarChart, LineChart } from '../features/stats/Charts'
import { BackLink, Card, PeriodToggle, Stat } from '../features/stats/StatsCommon'
import styles from '../features/stats/Stats.module.css'
import { listCustomExercises } from '../db/repos/customExercisesRepo'
import { workoutsInRange, workoutsWithExercise } from '../db/repos/statsRepo'
import { builtinExercises } from '../content'
import { combineExercises, exerciseName } from '../domain/catalog'
import {
  eachDate,
  exerciseHistory,
  exerciseRecords,
  monthBounds,
  periodRange,
  shiftMonth,
  summarizeWorkout,
  workoutCountByDate,
  type Period,
} from '../domain/stats'
import { formatDateRu, todayLocalDate } from '../domain/date'
import { formatDurationSec } from '../domain/workouts'
import { EXERCISE_TAG_LABELS } from '../domain/labels'
import { PHASE_COLORS, PHASE_LABELS } from '../domain/phases'
import { PhaseLegend, PhasesCard } from '../features/stats/Phases'
import { usePhases } from '../features/stats/usePhases'
import type { PerformedSet, WorkoutSession } from '../domain/types'

function setLabel(s: PerformedSet): string {
  const parts: string[] = []
  if (s.weightKg != null) parts.push(`${s.weightKg} кг`)
  if (s.reps != null) parts.push(`× ${s.reps}`)
  if (s.isWarmup) parts.push('(разминка)')
  if (s.isExtra) parts.push('(доп.)')
  return parts.join(' ') || '—'
}

export default function StatsWorkoutScreen() {
  const today = todayLocalDate()
  const [period, setPeriod] = useState<Period>('month')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [exerciseId, setExerciseId] = useState<string>('')
  const [openSession, setOpenSession] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<WorkoutSession | null>(null)
  const navigate = useNavigate()

  const range = periodRange(period, today)
  const rangeFrom = range.from
  const sessions = useLiveQuery(() => workoutsInRange(range), [range.from, range.to])
  const monthRange = monthBounds(month)
  const monthSessions = useLiveQuery(
    () => workoutsInRange(monthRange),
    [monthRange.from, monthRange.to],
  )
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const catalog = useMemo(
    () => combineExercises(builtinExercises, customExercises ?? []),
    [customExercises],
  )
  const history = useLiveQuery(
    () => (exerciseId ? workoutsWithExercise(exerciseId) : Promise.resolve([] as WorkoutSession[])),
    [exerciseId],
  )

  const list = useMemo(() => sessions ?? [], [sessions])
  const summaries = useMemo(() => list.map(summarizeWorkout), [list])
  const totals = useMemo(
    () =>
      summaries.reduce(
        (acc, s) => ({
          count: acc.count + 1,
          sets: acc.sets + s.setCount,
          tonnage: acc.tonnage + s.tonnageKg,
        }),
        { count: 0, sets: 0, tonnage: 0 },
      ),
    [summaries],
  )

  const points = useMemo(() => {
    const all = exerciseHistory(history ?? [], exerciseId)
    return rangeFrom ? all.filter((p) => p.date >= rangeFrom) : all
  }, [history, exerciseId, rangeFrom])
  const records = exerciseRecords(points)

  const counts = workoutCountByDate(monthSessions ?? [])
  const firstDay = monthRange.from
  const leading = (new Date(`${firstDay}T12:00:00`).getDay() + 6) % 7 // понедельник первым
  const daysInMonth = eachDate(monthRange.from, monthRange.to)
  const dayCells: (string | null)[] = [...Array(leading).fill(null), ...daysInMonth]
  const firstSessionDate = useMemo(
    () => list.reduce((m, x) => (x.date < m ? x.date : m), today),
    [list, today],
  )
  const { byDate: monthPhases, segments } = usePhases(
    monthRange.from,
    monthRange.to,
    rangeFrom ?? firstSessionDate,
    today,
  )

  // Выбран день в календаре — список ниже показывает только его.
  const shownList = selectedDay ? (monthSessions ?? []).filter((s) => s.date === selectedDay) : list

  return (
    <Page title="Статистика тренировок" action={<BackLink to="/workout">Назад</BackLink>}>
      <PeriodToggle value={period} onChange={setPeriod} />

      <Card>
        <div className={styles.grid}>
          <Stat label="Тренировок" value={String(totals.count)} />
          <Stat label="Рабочих подходов" value={String(totals.sets)} />
          <Stat label="Тоннаж, кг" value={totals.tonnage.toLocaleString('ru-RU')} />
          <Stat
            label="Средний тоннаж"
            value={
              totals.count ? Math.round(totals.tonnage / totals.count).toLocaleString('ru-RU') : '—'
            }
            hint="на тренировку"
          />
        </div>
      </Card>

      <Card title="Календарь">
        <div className={styles.monthNav}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label="Предыдущий месяц"
          >
            ‹
          </button>
          <span>
            {new Date(`${monthRange.from}T12:00:00`).toLocaleDateString('ru-RU', {
              month: 'long',
              year: 'numeric',
            })}
          </span>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => setMonth(shiftMonth(month, 1))}
            aria-label="Следующий месяц"
          >
            ›
          </button>
        </div>
        <div className={styles.calHead}>
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className={styles.calGrid}>
          {dayCells.map((d, i) =>
            d === null ? (
              <span key={`e${i}`} />
            ) : (
              <button
                key={d}
                type="button"
                className={[
                  styles.calDay,
                  counts.get(d) ? styles.calHas : '',
                  d === selectedDay ? styles.calSel : '',
                ].join(' ')}
                onClick={() => setSelectedDay(d === selectedDay ? null : d)}
                aria-label={`${formatDateRu(d)}${counts.get(d) ? ', тренировка' : ''}${
                  monthPhases.get(d) ? `, ${PHASE_LABELS[monthPhases.get(d)!]}` : ''
                }`}
              >
                {Number(d.slice(8))}
                {monthPhases.get(d) && d <= today && (
                  <span
                    className={styles.calPhase}
                    style={{ background: PHASE_COLORS[monthPhases.get(d)!] }}
                  />
                )}
              </button>
            ),
          )}
        </div>
        {[...monthPhases.values()].some(Boolean) && (
          <div style={{ marginTop: 10 }}>
            <PhaseLegend />
          </div>
        )}
        {selectedDay && (
          <div className={styles.muted} style={{ marginTop: 10 }}>
            Выбран день: {formatDateRu(selectedDay)}.
            {monthPhases.get(selectedDay)
              ? ` Фаза: ${PHASE_LABELS[monthPhases.get(selectedDay)!].toLowerCase()}.`
              : ''}{' '}
            <button type="button" className={styles.linkBtn} onClick={() => setSelectedDay(null)}>
              Показать весь период
            </button>
          </div>
        )}
      </Card>

      <PhasesCard segments={segments} />

      <Card title="Упражнение">
        {catalog.length === 0 ? (
          <EmptyState
            title="Нет упражнений"
            description="Упражнения появятся в каталоге после этапа 9."
          />
        ) : (
          <>
            <select
              className={styles.select}
              value={exerciseId}
              onChange={(e) => setExerciseId(e.target.value)}
              aria-label="Упражнение"
            >
              <option value="">Выберите упражнение</option>
              {catalog.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
            {exerciseId && points.length === 0 && (
              <p className={styles.muted}>
                За выбранный период по этому упражнению нет выполненных подходов.
              </p>
            )}
            {exerciseId && points.length > 0 && (
              <>
                <div className={styles.grid} style={{ marginBottom: 12 }}>
                  <Stat label="Рекорд веса, кг" value={String(records.maxWeightKg ?? '—')} />
                  <Stat
                    label="Лучший 1ПМ, кг"
                    value={
                      records.maxE1rmKg ? String(Math.round(records.maxE1rmKg * 10) / 10) : '—'
                    }
                    hint="по Эпли"
                  />
                </div>
                <h3 className={styles.cardTitle}>Максимальный вес, кг</h3>
                <LineChart
                  values={points.map((p) => p.maxWeightKg || null)}
                  ariaLabel="Максимальный вес по датам"
                />
                <h3 className={styles.cardTitle} style={{ marginTop: 14 }}>
                  Расчётный 1ПМ, кг
                </h3>
                <LineChart
                  values={points.map((p) => p.e1rmKg || null)}
                  ariaLabel="Расчётный 1ПМ по датам"
                />
                <h3 className={styles.cardTitle} style={{ marginTop: 14 }}>
                  Тоннаж за тренировку, кг
                </h3>
                <BarChart
                  values={points.map((p) => p.tonnageKg)}
                  hasData={points.map(() => true)}
                  ariaLabel="Тоннаж по датам"
                />
                <h3 className={styles.cardTitle} style={{ marginTop: 14 }}>
                  История
                </h3>
                {[...points].reverse().map((p) => {
                  return (
                    <div key={p.sessionId}>
                      <button
                        type="button"
                        className={styles.row}
                        onClick={() =>
                          setOpenSession(openSession === p.sessionId ? null : p.sessionId)
                        }
                      >
                        <span>
                          <span className={styles.rowMain}>{formatDateRu(p.date)}</span>
                          <span className={styles.rowSub}>
                            {' '}
                            · макс. {p.maxWeightKg || '—'} кг · 1ПМ{' '}
                            {p.e1rmKg ? Math.round(p.e1rmKg) : '—'}
                          </span>
                        </span>
                        <span className={styles.rowSub}>
                          {openSession === p.sessionId ? '▴' : '▾'}
                        </span>
                      </button>
                      {openSession === p.sessionId && (
                        <ul className={styles.setList}>
                          {p.sets.map((set) => (
                            <li key={set.id}>
                              {setLabel(set)}
                              {set.restSecActual != null
                                ? ` · отдых ${formatDurationSec(set.restSecActual)}`
                                : ''}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
                {records.maxTonnageKg != null && (
                  <p className={styles.muted}>
                    Рекорд тоннажа за тренировку: {Math.round(records.maxTonnageKg)} кг
                  </p>
                )}
              </>
            )}
          </>
        )}
      </Card>

      <Card
        title={
          selectedDay ? `Тренировки за ${formatDateRu(selectedDay)}` : 'Все тренировки за период'
        }
      >
        {shownList.length === 0 ? (
          <EmptyState
            title={selectedDay ? 'В этот день тренировок не было' : 'Тренировок пока нет'}
            description={
              selectedDay
                ? 'Выберите другой день в календаре или покажите весь период.'
                : 'За выбранный период сохранённых тренировок не было.'
            }
          />
        ) : (
          <>
            <p className={styles.muted}>Зажмите тренировку, чтобы изменить или удалить.</p>
            {shownList.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                open={openSession === s.id}
                onToggle={() => setOpenSession(openSession === s.id ? null : s.id)}
                onMenu={() => setMenuFor(s)}
                catalog={catalog}
              />
            ))}
          </>
        )}
      </Card>
      {menuFor && (
        <ActionSheet
          title={`${formatDateRu(menuFor.date)} · ${summarizeWorkout(menuFor).dayName}`}
          actions={[
            {
              label: 'Изменить',
              onSelect: () => navigate('/workout', { state: { editWorkoutId: menuFor.id } }),
            },
            {
              label: 'Удалить',
              danger: true,
              onSelect: () => {
                if (window.confirm(`Удалить тренировку за ${formatDateRu(menuFor.date)}?`)) {
                  void softDeleteWorkout(menuFor.id)
                }
              },
            },
          ]}
          onClose={() => setMenuFor(null)}
        />
      )}
      <p className={styles.muted}>
        Период «Всё время» начинается с первой записи, «Месяц» — последние 30 дней.
      </p>
    </Page>
  )
}

function SessionRow({
  session,
  open,
  onToggle,
  onMenu,
  catalog,
}: {
  session: WorkoutSession
  open: boolean
  onToggle: () => void
  onMenu: () => void
  catalog: ReturnType<typeof combineExercises>
}) {
  const sum = summarizeWorkout(session)
  const press = useLongPress(onMenu, onToggle)
  return (
    <div>
      <button
        type="button"
        className={`${styles.row} ${styles.pressable}`}
        aria-expanded={open}
        {...press}
      >
        <span>
          <span className={styles.rowMain}>
            {formatDateRu(session.date)} · {sum.dayName}
          </span>
          <span className={styles.rowSub}>
            {' '}
            {sum.setCount} подх. · {sum.tonnageKg.toLocaleString('ru-RU')} кг
          </span>
        </span>
        <span className={styles.rowSub}>{open ? '▴' : '▾'}</span>
      </button>
      {open &&
        session.exercises.map((ex) => (
          <div key={ex.id} style={{ padding: '6px 0 10px' }}>
            <div className={styles.rowMain}>
              {ex.exerciseNameSnapshot || exerciseName(catalog, ex.exerciseId)}
              {ex.skipped ? ' · пропущено' : ''}
            </div>
            <ul className={styles.setList}>
              {ex.sets
                .filter((s) => s.completedAt)
                .map((s) => (
                  <li key={s.id}>{setLabel(s)}</li>
                ))}
            </ul>
            {(!!ex.tags?.length || !!ex.note?.trim()) && (
              <div className={styles.rowSub}>
                💬{' '}
                {[...(ex.tags ?? []).map((t) => EXERCISE_TAG_LABELS[t]), ex.note?.trim()]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
          </div>
        ))}
    </div>
  )
}
