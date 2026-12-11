import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { builtinExercises, muscleGroups } from '../../content'
import { listCustomExercises } from '../../db/repos/customExercisesRepo'
import { saveProgram } from '../../db/repos/programsRepo'
import { combineExercises, exerciseName, groupName } from '../../domain/catalog'
import { parseDecimalInput } from '../../domain/parse'
import { newProgramDay, newProgramExercise } from '../../domain/programs'
import type { Program, ProgramExercise } from '../../domain/types'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import ExerciseEditor from '../exercises/ExerciseEditor'
import { IntervalFields, ModeSwitch } from '../workout/IntervalExercise'
import { DEFAULT_INTERVAL } from '../../domain/intervals'
import styles from './ProgramEditor.module.css'

const REST_QUICK = [60, 90, 120, 180]

interface ProgramEditorProps {
  initial: Program
  onSaved: (program: Program) => void
  onClose: () => void
}

function moveItem<T>(arr: T[], index: number, dir: -1 | 1): T[] {
  const next = [...arr]
  const target = index + dir
  if (target < 0 || target >= next.length) return next
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export default function ProgramEditor({ initial, onSaved, onClose }: ProgramEditorProps) {
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const [draft, setDraft] = useState<Program>(initial)
  const [addingToDayId, setAddingToDayId] = useState<string | null>(null)
  const [groupFilter, setGroupFilter] = useState<string>('')
  const [creatingExercise, setCreatingExercise] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const catalog = combineExercises(builtinExercises, customExercises ?? [])

  function patchExercise(dayId: string, exerciseId: string, patch: Partial<ProgramExercise>) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) =>
        day.id === dayId
          ? {
              ...day,
              exercises: day.exercises.map((ex) =>
                ex.id === exerciseId ? { ...ex, ...patch } : ex,
              ),
            }
          : day,
      ),
    }))
  }

  function addDay() {
    setDraft((d) => ({ ...d, days: [...d.days, newProgramDay(`День ${d.days.length + 1}`)] }))
  }

  function removeDay(dayId: string) {
    setDraft((d) => ({ ...d, days: d.days.filter((day) => day.id !== dayId) }))
  }

  function renameDay(dayId: string, name: string) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) => (day.id === dayId ? { ...day, name } : day)),
    }))
  }

  function moveDay(index: number, dir: -1 | 1) {
    setDraft((d) => ({ ...d, days: moveItem(d.days, index, dir) }))
  }

  function addExercise(dayId: string, exerciseId: string) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) =>
        day.id === dayId
          ? { ...day, exercises: [...day.exercises, newProgramExercise(exerciseId)] }
          : day,
      ),
    }))
  }

  function removeExercise(dayId: string, exerciseId: string) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) =>
        day.id === dayId
          ? { ...day, exercises: day.exercises.filter((ex) => ex.id !== exerciseId) }
          : day,
      ),
    }))
  }

  function moveExercise(dayId: string, index: number, dir: -1 | 1) {
    setDraft((d) => ({
      ...d,
      days: d.days.map((day) =>
        day.id === dayId ? { ...day, exercises: moveItem(day.exercises, index, dir) } : day,
      ),
    }))
  }

  async function save() {
    if (!draft.name.trim()) {
      setError('Введите название программы')
      return
    }
    for (const day of draft.days) {
      if (!day.name.trim()) {
        setError('У каждого дня должно быть название')
        return
      }
      for (const ex of day.exercises) {
        if (ex.repsMin > ex.repsMax) {
          setError(`В «${day.name}» повторы «от» больше «до»`)
          return
        }
      }
    }
    setBusy(true)
    try {
      const saved = await saveProgram(draft)
      onSaved(saved)
    } finally {
      setBusy(false)
    }
  }

  const pickerExercises = groupFilter
    ? catalog.filter(
        (e) => e.primaryMuscles.includes(groupFilter) || e.secondaryMuscles.includes(groupFilter),
      )
    : catalog

  return (
    <div className={styles.wrap}>
      <Field label="Название">
        <input
          className="formControl"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Например: Сила 3×8"
        />
      </Field>
      <Field label="Описание">
        <textarea
          className="formControl"
          rows={2}
          value={draft.description ?? ''}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          placeholder="Для кого, сколько дней в неделю"
        />
      </Field>

      <h3 className={styles.subtitle}>Дни</h3>
      {draft.days.map((day, di) => (
        <section key={day.id} className={styles.day}>
          <div className={styles.dayHeader}>
            <div className={styles.moveBtns}>
              <button type="button" disabled={di === 0} onClick={() => moveDay(di, -1)}>
                ↑
              </button>
              <button
                type="button"
                disabled={di === draft.days.length - 1}
                onClick={() => moveDay(di, 1)}
              >
                ↓
              </button>
            </div>
            <input
              className="formControl"
              value={day.name}
              onChange={(e) => renameDay(day.id, e.target.value)}
              aria-label="Название дня"
            />
            <button
              type="button"
              className={styles.remove}
              onClick={() => removeDay(day.id)}
              aria-label="Удалить день"
            >
              ✕
            </button>
          </div>

          <ul className={styles.exercises}>
            {day.exercises.map((ex, ei) => (
              <li key={ex.id} className={styles.exercise}>
                <div className={styles.exHeader}>
                  <span className={styles.exName}>{exerciseName(catalog, ex.exerciseId)}</span>
                  <button
                    type="button"
                    disabled={ei === 0}
                    onClick={() => moveExercise(day.id, ei, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={ei === day.exercises.length - 1}
                    onClick={() => moveExercise(day.id, ei, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.remove}
                    onClick={() => removeExercise(day.id, ex.id)}
                  >
                    ✕
                  </button>
                </div>

                <ModeSwitch
                  interval={!!ex.interval}
                  onChange={(toInterval) =>
                    patchExercise(
                      day.id,
                      ex.id,
                      toInterval
                        ? { interval: { ...DEFAULT_INTERVAL }, warmups: undefined }
                        : { interval: undefined },
                    )
                  }
                />

                {ex.interval ? (
                  <IntervalFields
                    value={ex.interval}
                    onChange={(interval) => patchExercise(day.id, ex.id, { interval })}
                  />
                ) : (
                  <>
                    <div className={styles.grid}>
                      <label className={styles.mini}>
                        Разминка
                        <input
                          className="formControl"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={ex.warmups?.length ?? 0}
                          onChange={(e) => {
                            const n = Math.max(0, Math.min(10, parseInt(e.target.value, 10) || 0))
                            const cur = ex.warmups ?? []
                            const warmups = Array.from(
                              { length: n },
                              (_, i) => cur[i] ?? { restSec: ex.restSec },
                            )
                            patchExercise(day.id, ex.id, { warmups: n > 0 ? warmups : undefined })
                          }}
                        />
                      </label>
                      <label className={styles.mini}>
                        Рабочие
                        <input
                          className="formControl"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={ex.sets}
                          onChange={(e) =>
                            patchExercise(day.id, ex.id, {
                              sets: parseInt(e.target.value, 10) || 0,
                            })
                          }
                        />
                      </label>
                      <label className={styles.mini}>
                        Повторы от
                        <input
                          className="formControl"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={ex.repsMin}
                          onChange={(e) =>
                            patchExercise(day.id, ex.id, {
                              repsMin: parseInt(e.target.value, 10) || 0,
                            })
                          }
                        />
                      </label>
                      <label className={styles.mini}>
                        до
                        <input
                          className="formControl"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={ex.repsMax}
                          onChange={(e) =>
                            patchExercise(day.id, ex.id, {
                              repsMax: parseInt(e.target.value, 10) || 0,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className={styles.restRow}>
                      <span className={styles.restLabel}>Отдых, с</span>
                      {REST_QUICK.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={
                            ex.restSec === s ? `${styles.quick} ${styles.quickOn}` : styles.quick
                          }
                          onClick={() => patchExercise(day.id, ex.id, { restSec: s })}
                        >
                          {s < 60 ? s : `${Math.round(s / 60)}:00`}
                        </button>
                      ))}
                      <input
                        className={styles.restInput}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={ex.restSec}
                        onChange={(e) =>
                          patchExercise(day.id, ex.id, {
                            restSec: parseInt(e.target.value, 10) || 0,
                          })
                        }
                      />
                    </div>
                  </>
                )}

                <div className={styles.grid}>
                  <label className={styles.mini}>
                    Целевой вес, кг
                    <input
                      className="formControl"
                      inputMode="decimal"
                      value={ex.targetWeightKg ?? ''}
                      placeholder="—"
                      onChange={(e) =>
                        patchExercise(day.id, ex.id, {
                          targetWeightKg: parseDecimalInput(e.target.value) ?? undefined,
                        })
                      }
                    />
                  </label>
                  <label className={styles.mini}>
                    Заметка
                    <input
                      className="formControl"
                      value={ex.note ?? ''}
                      placeholder="—"
                      onChange={(e) =>
                        patchExercise(day.id, ex.id, { note: e.target.value || undefined })
                      }
                    />
                  </label>
                </div>
              </li>
            ))}
          </ul>

          <Button full variant="secondary" onClick={() => setAddingToDayId(day.id)}>
            + Упражнение
          </Button>

          {addingToDayId === day.id && (
            <div className={styles.picker}>
              {creatingExercise ? (
                <ExerciseEditor
                  onSaved={(exercise) => {
                    addExercise(day.id, exercise.id)
                    setCreatingExercise(false)
                    setAddingToDayId(null)
                  }}
                  onClose={() => setCreatingExercise(false)}
                />
              ) : (
                <>
                  <div className={styles.pickerRow}>
                    <select
                      className="formControl"
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                    >
                      <option value="">Все группы</option>
                      {muscleGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {groupName(muscleGroups, g.id)}
                        </option>
                      ))}
                    </select>
                    <Button variant="secondary" onClick={() => setCreatingExercise(true)}>
                      Создать
                    </Button>
                  </div>
                  {pickerExercises.length === 0 ? (
                    <p className={styles.muted}>Упражнений пока нет — создайте своё.</p>
                  ) : (
                    <ul className={styles.pickerList}>
                      {pickerExercises.map((e) => (
                        <li key={e.id}>
                          <button
                            type="button"
                            className={styles.pickerItem}
                            onClick={() => {
                              addExercise(day.id, e.id)
                              setAddingToDayId(null)
                              setGroupFilter('')
                            }}
                          >
                            {e.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      ))}

      <Button full variant="secondary" onClick={addDay}>
        + Добавить день
      </Button>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.footer}>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Отменить
        </Button>
        <Button onClick={() => void save()} disabled={busy}>
          Сохранить
        </Button>
      </div>
    </div>
  )
}
