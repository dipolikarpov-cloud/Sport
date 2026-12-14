import { describe, expect, it } from 'vitest'
import {
  addExerciseToSession,
  exerciseHasNote,
  replaceSessionExercise,
  setExerciseNote,
  toggleExerciseTag,
  addExtraSet,
  buildSession,
  completeSet,
  computeRestSec,
  computeSessionStats,
  durationSec,
  e1rm,
  finalizeSession,
  findLastSessionForDay,
  isSetFilled,
  removeSessionExercise,
  sessionHasData,
  updateSet,
  findLastSessionForExercise,
  formatDurationSec,
  prefillSet,
  restRemainingSec,
  previousMainSetHints,
} from './workouts'
import type { PerformedSet, Program, SessionExercise, WorkoutSession } from './types'

const ISO = '2026-12-10T10:00:00+03:00'

function program(): Program {
  return {
    id: 'p1',
    createdAt: ISO,
    updatedAt: ISO,
    deviceId: 'd',
    source: 'custom',
    name: 'Сила',
    days: [
      {
        id: 'day1',
        name: 'День 1',
        exercises: [
          { id: 'pe1', exerciseId: 'builtin:bench', sets: 4, repsMin: 8, repsMax: 12, restSec: 120, targetWeightKg: 60 },
        ],
      },
    ],
  }
}

describe('buildSession', () => {
  it('делает снимок плана и не зависит от правок программы', () => {
    const p = program()
    const session = buildSession(p, p.days[0], () => 'Жим лёжа', '2026-12-10', ISO)

    expect(session.programId).toBe('p1')
    expect(session.programDayId).toBe('day1')
    expect(session.programNameSnapshot).toBe('Сила')
    expect(session.dayNameSnapshot).toBe('День 1')
    expect(session.exerciseIds).toEqual(['builtin:bench'])

    const ex = session.exercises[0]
    expect(ex.exerciseId).toBe('builtin:bench')
    expect(ex.exerciseNameSnapshot).toBe('Жим лёжа')
    expect(ex.plan).toEqual({ sets: 4, repsMin: 8, repsMax: 12, restSec: 120, targetWeightKg: 60 })
    expect(ex.sets).toHaveLength(4)
    expect(ex.sets[0].isExtra).toBe(false)
    expect(ex.sets[0].completedAt).toBeUndefined()

    // правка программы после старта не меняет снимок
    p.days[0].exercises[0].sets = 99
    p.days[0].name = 'Переименован'
    expect(session.exercises[0].plan?.sets).toBe(4)
    expect(session.dayNameSnapshot).toBe('День 1')
  })
})

describe('prefillSet', () => {
  const last: PerformedSet[] = [
    { id: '1', index: 0, isExtra: false, weightKg: 62.5, reps: 12 },
    { id: '2', index: 1, isExtra: false, weightKg: 60, reps: 10 },
  ]

  it('подставляет значения из прошлого раза того же номера', () => {
    expect(prefillSet({ targetWeightKg: 60 }, last, 0)).toEqual({ weightKg: 62.5, reps: 12 })
    expect(prefillSet({ targetWeightKg: 60 }, last, 1)).toEqual({ weightKg: 60, reps: 10 })
  })

  it('без прошлого раза — вес из плана, повторы пустые', () => {
    expect(prefillSet({ targetWeightKg: 60 }, last, 2)).toEqual({ weightKg: 60, reps: undefined })
    expect(prefillSet(undefined, undefined, 0)).toEqual({ weightKg: undefined, reps: undefined })
  })
})

describe('время', () => {
  it('computeRestSec считает отдых по timestamp', () => {
    expect(computeRestSec('2026-12-10T10:00:00+03:00', '2026-12-10T10:02:15+03:00')).toBe(135)
  })

  it('durationSec считает длительность', () => {
    expect(durationSec('2026-12-10T10:00:00+03:00', '2026-12-10T11:05:00+03:00')).toBe(3900)
  })

  it('restRemainingSec: положительное — остаток, отрицательное — перебор', () => {
    const start = '2026-12-10T10:00:00+03:00'
    expect(restRemainingSec(start, 120, Date.parse('2026-12-10T10:01:30+03:00'))).toBe(30)
    expect(restRemainingSec(start, 120, Date.parse('2026-12-10T10:03:00+03:00'))).toBe(-60)
  })

  it('formatDurationSec', () => {
    expect(formatDurationSec(65)).toBe('1:05')
    expect(formatDurationSec(3900)).toBe('1:05:00')
  })
})

describe('итоги', () => {
  function set(id: string, index: number, completedAt: string | undefined, w?: number, r?: number, warmup = false): PerformedSet {
    return { id, index, isExtra: false, completedAt, weightKg: w, reps: r, isWarmup: warmup }
  }

  function sessionWith(exercises: SessionExercise[]): WorkoutSession {
    return {
      id: 'w1',
      createdAt: ISO,
      updatedAt: ISO,
      deviceId: 'd',
      date: '2026-12-10',
      startedAt: '2026-12-10T10:00:00+03:00',
      finishedAt: '2026-12-10T11:00:00+03:00',
      exerciseIds: exercises.map((e) => e.exerciseId),
      exercises,
    }
  }

  it('тоннаж и рекорды считаются по рабочим подходам (без разминочных)', () => {
    const session = sessionWith([
      {
        id: 'e1',
        exerciseId: 'a',
        exerciseNameSnapshot: 'A',
        sets: [
          set('s1', 0, ISO, 20, 10, true), // разминочный — не считается
          set('s2', 1, ISO, 60, 12),
          set('s3', 2, ISO, 65, 8),
        ],
      },
      {
        id: 'e2',
        exerciseId: 'b',
        exerciseNameSnapshot: 'B',
        sets: [set('s4', 0, ISO, 80, 5), set('s5', 1, undefined, 100, 1)], // незавершённый не считается
      },
    ])

    const stats = computeSessionStats(session)
    expect(stats.setCount).toBe(3)
    expect(stats.volume).toBe(60 * 12 + 65 * 8 + 80 * 5) // 1640
    expect(stats.byExercise.a.maxWeightKg).toBe(65)
    expect(stats.byExercise.a.maxReps).toBe(12)
    expect(stats.byExercise.b.maxWeightKg).toBe(80)
    expect(stats.byExercise.b.maxReps).toBe(5)
  })

  it('e1rm по формуле Эпли', () => {
    expect(e1rm(60, 12)).toBeCloseTo(84)
    expect(e1rm(100, 1)).toBeCloseTo(103.33)
  })
})

describe('поиск прошлого раза', () => {
  function makeExercise(exerciseId: string, skipped = false): SessionExercise {
    return {
      id: `se-${exerciseId}`,
      exerciseId,
      exerciseNameSnapshot: exerciseId,
      sets: [],
      skipped,
    }
  }
  function finished(date: string, exerciseId: string, opts: { skipped?: boolean; finished?: boolean; programId?: string; dayId?: string } = {}) {
    const ex = makeExercise(exerciseId, opts.skipped)
    return {
      id: `${date}-${exerciseId}`,
      createdAt: ISO,
      updatedAt: ISO,
      deviceId: 'd',
      date,
      startedAt: `${date}T10:00:00+03:00`,
      finishedAt: opts.finished === false ? undefined : `${date}T11:00:00+03:00`,
      programId: opts.programId,
      programDayId: opts.dayId,
      exerciseIds: [exerciseId],
      exercises: [ex],
    } as WorkoutSession
  }

  it('находит последнюю завершённую тренировку с упражнением', () => {
    const a = finished('2026-12-09', 'bench')
    const b = finished('2026-12-10', 'bench')
    expect(findLastSessionForExercise([a, b], 'bench')).toBe(b)
  })

  it('игнорирует пропущенное упражнение и незавершённые', () => {
    const skipped = finished('2026-12-11', 'bench', { skipped: true })
    const unfinished = finished('2026-12-11', 'bench', { finished: false })
    const done = finished('2026-12-10', 'bench')
    expect(findLastSessionForExercise([skipped, unfinished, done], 'bench')).toBe(done)
  })

  it('находит последнюю тренировку этого дня программы', () => {
    const a = finished('2026-12-09', 'bench', { programId: 'p1', dayId: 'day1' })
    const b = finished('2026-12-10', 'bench', { programId: 'p1', dayId: 'day1' })
    expect(findLastSessionForDay([a, b], 'p1', 'day1')).toBe(b)
  })
})

describe('мутации по SessionExercise.id', () => {
  it('одно упражнение дважды — правка затрагивает только одно', () => {
    let session = buildSession(undefined, undefined, (id) => id, '2026-12-10', ISO)
    session = addExerciseToSession(session, 'bench', 'Жим')
    session = addExerciseToSession(session, 'bench', 'Жим')

    const [a, b] = session.exercises
    expect(a.id).not.toBe(b.id)
    expect(a.exerciseId).toBe('bench')
    expect(b.exerciseId).toBe('bench')

    const withExtra = addExtraSet(session, a.id)
    expect(withExtra.exercises[0].sets).toHaveLength(4)
    expect(withExtra.exercises[1].sets).toHaveLength(3)

    const done = completeSet(withExtra, a.id, withExtra.exercises[0].sets[0].id)
    expect(done.exercises[0].sets[0].completedAt).toBeTruthy()
    expect(done.exercises[1].sets[0].completedAt).toBeUndefined()
  })
})

describe('buildSession: разминочные подходы', () => {
  it('создаёт разминку перед рабочими и отдых по плану для каждого подхода', () => {
    const day = {
      id: 'd',
      name: 'День',
      exercises: [{ id: 'pe', exerciseId: 'x', warmups: [{ restSec: 60 }, { restSec: 120 }], sets: 2, repsMin: 0, repsMax: 0, restSec: 150 }],
    }
    const s = buildSession(undefined, day, () => 'X')
    const sets = s.exercises[0].sets
    expect(sets.map((x) => x.isWarmup)).toEqual([true, true, false, false])
    expect(sets.map((x) => x.restSecPlanned)).toEqual([60, 120, 150, 150])
    expect(s.exercises[0].plan?.warmupSets).toBe(2)
  })
})

describe('запись без отдельного «старта»', () => {
  const day = {
    id: 'd',
    name: 'День 2',
    exercises: [{ id: 'pe', exerciseId: 'pullup', warmups: [{ restSec: 120 }], sets: 2, repsMin: 0, repsMax: 0, restSec: 150 }],
  }

  it('отдых подставляется из программы, для своего веса вес 0', () => {
    const s = buildSession(undefined, day, () => 'Подтягивания', '2026-12-10', ISO, () => true)
    const sets = s.exercises[0].sets
    expect(sets.map((x) => x.restSecActual)).toEqual([120, 150, 150])
    expect(sets.every((x) => x.weightKg === 0)).toBe(true)
  })

  it('пустая тренировка — сохранять нечего (вес 0 и отдых записью не считаются)', () => {
    const s = buildSession(undefined, day, () => 'X', '2026-12-10', ISO, () => true)
    expect(sessionHasData(s)).toBe(false)
    expect(sessionHasData(buildSession(undefined, undefined, () => 'X'))).toBe(false)
  })

  it('finalizeSession оставляет только заполненные подходы и помечает их выполненными', () => {
    let s = buildSession(undefined, day, () => 'X', '2026-12-10', ISO, () => true)
    s = addExerciseToSession(s, 'bench', 'Жим')
    const ex = s.exercises[0]
    s = updateSet(s, ex.id, ex.sets[1].id, { reps: 10 })
    expect(sessionHasData(s)).toBe(true)
    const f = finalizeSession(s, '2026-12-10T12:00:00+03:00')
    expect(f.finishedAt).toBe('2026-12-10T12:00:00+03:00')
    expect(f.exercises).toHaveLength(1)
    expect(f.exerciseIds).toEqual(['pullup'])
    expect(f.exercises[0].sets).toHaveLength(1)
    expect(f.exercises[0].sets[0]).toMatchObject({ index: 0, reps: 10, weightKg: 0, completedAt: '2026-12-10T12:00:00+03:00' })
    expect(isSetFilled({ id: 'x', index: 0, isExtra: false, weightKg: 0, restSecActual: 90 })).toBe(false)
  })

  it('повторное сохранение не меняет время завершения и отметки подходов', () => {
    const s = buildSession(undefined, day, () => 'X', '2026-12-10', ISO, () => true)
    const ex = s.exercises[0]
    const first = finalizeSession(updateSet(s, ex.id, ex.sets[0].id, { reps: 5 }), '2026-12-10T12:00:00+03:00')
    const again = finalizeSession(first, '2026-12-11T09:00:00+03:00')
    expect(again.finishedAt).toBe(first.finishedAt)
    expect(again.exercises[0].sets[0].completedAt).toBe(first.exercises[0].sets[0].completedAt)
  })

  it('удаление упражнения обновляет exerciseIds', () => {
    let s = buildSession(undefined, undefined, () => 'X')
    s = addExerciseToSession(s, 'a', 'A')
    s = addExerciseToSession(s, 'b', 'B')
    s = removeSessionExercise(s, s.exercises[0].id)
    expect(s.exerciseIds).toEqual(['b'])
  })
})

describe('заметка к упражнению', () => {
  function oneExercise() {
    const s = addExerciseToSession(
      buildSession(undefined, undefined, () => 'x'),
      'bench',
      'Жим',
    )
    return { s, id: s.exercises[0].id }
  }

  it('метки повысить/оставить/снизить взаимоисключающие, техника — отдельно', () => {
    const { s, id } = oneExercise()
    let n = toggleExerciseTag(s, id, 'up')
    n = toggleExerciseTag(n, id, 'technique')
    n = toggleExerciseTag(n, id, 'keep')
    expect(n.exercises[0].tags).toEqual(['technique', 'keep'])
    n = toggleExerciseTag(n, id, 'keep')
    n = toggleExerciseTag(n, id, 'technique')
    expect(n.exercises[0].tags).toBeUndefined()
  })

  it('сохраняется при завершении, пустая заметка убирается', () => {
    const { s, id } = oneExercise()
    let n = updateSet(s, id, s.exercises[0].sets[0].id, { weightKg: 60, reps: 8 })
    n = setExerciseNote(n, id, '  легко, можно больше  ')
    n = toggleExerciseTag(n, id, 'up')
    const done = finalizeSession(n)
    expect(done.exercises[0].note).toBe('легко, можно больше')
    expect(done.exercises[0].tags).toEqual(['up'])
    expect(exerciseHasNote(done.exercises[0])).toBe(true)
    const blank = finalizeSession(setExerciseNote(n, id, '   '))
    expect(blank.exercises[0].note).toBeUndefined()
  })

  it('при замене упражнения заметка сбрасывается', () => {
    const { s, id } = oneExercise()
    const n = replaceSessionExercise(setExerciseNote(s, id, 'техника'), id, 'squat', 'Присед')
    expect(n.exercises[0].note).toBeUndefined()
  })
})

describe('подсказки по основным подходам', () => {
  const p = program()
  function doneWorkout(date: string, reps: (number | null)[], extra: number[] = []): WorkoutSession {
    let s = buildSession(p, p.days[0], () => 'Жим', date, `${date}T10:00:00+03:00`)
    const exId = s.exercises[0].id
    for (const r of extra) {
      s = addExtraSet(s, exId)
      const last = s.exercises[0].sets[s.exercises[0].sets.length - 1]
      s = updateSet(s, exId, last.id, { weightKg: 50, reps: r })
    }
    s.exercises[0].sets
      .filter((x) => !x.isExtra)
      .forEach((x, i) => {
        if (reps[i] != null) s = updateSet(s, exId, x.id, { weightKg: 60, reps: reps[i] as number })
      })
    return finalizeSession(s, `${date}T11:00:00+03:00`)
  }

  it('дополнительные подходы не попадают в подсказки', () => {
    const w = doneWorkout('2026-12-12', [10, 9, 8, 8], [6])
    const h = previousMainSetHints([w], 'builtin:bench')
    expect(Object.keys(h.work)).toEqual(['1', '2', '3', '4'])
    expect(h.work[4].set.reps).toBe(8)
  })

  it('пропущенный подход берётся из более ранней тренировки, номера не сдвигаются', () => {
    const old = doneWorkout('2026-12-08', [12, 11, 10, 9])
    const last = doneWorkout('2026-12-12', [10, null, 8, null])
    const h = previousMainSetHints([old, last], 'builtin:bench')
    expect(h.work[1]).toMatchObject({ date: '2026-12-12', set: { reps: 10 } })
    expect(h.work[2]).toMatchObject({ date: '2026-12-08', set: { reps: 11 } })
    expect(h.work[3]).toMatchObject({ date: '2026-12-12', set: { reps: 8 } })
    expect(h.work[4]).toMatchObject({ date: '2026-12-08', set: { reps: 9 } })
  })

  it('исключает текущую тренировку', () => {
    const w = doneWorkout('2026-12-12', [10, 9, 8, 8])
    expect(previousMainSetHints([w], 'builtin:bench', w.id).work).toEqual({})
  })
})
