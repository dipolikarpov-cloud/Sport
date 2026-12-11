import { useEffect, useRef, useState } from 'react'
import { intervalStateAt, roundWorkEndSec } from '../../domain/intervals'
import type { IntervalPhase, IntervalState } from '../../domain/intervals'
import type { IntervalPlan } from '../../domain/types'

// Таймер интервалов. Время считается от отметки старта, поэтому после блокировки
// экрана (когда браузер замораживает JS) таймер «догоняет» и отмечает пропущенные раунды.
export interface IntervalTimer {
  sessionExerciseId: string
  plan: IntervalPlan
  runId: number // новый при каждом «Старт»
  startMs: number
  pausedMs: number | null
}

export function timerElapsedSec(t: IntervalTimer, nowMs: number): number {
  return Math.max(0, ((t.pausedMs ?? nowMs) - t.startMs) / 1000)
}

export function startTimer(
  sessionExerciseId: string,
  plan: IntervalPlan,
  nowMs = Date.now(),
): IntervalTimer {
  unlockAudio()
  return { sessionExerciseId, plan, runId: nowMs, startMs: nowMs, pausedMs: null }
}

export function pauseTimer(t: IntervalTimer, nowMs = Date.now()): IntervalTimer {
  return t.pausedMs != null ? t : { ...t, pausedMs: nowMs }
}

export function resumeTimer(t: IntervalTimer, nowMs = Date.now()): IntervalTimer {
  unlockAudio()
  if (t.pausedMs == null) return t
  return { ...t, startMs: t.startMs + (nowMs - t.pausedMs), pausedMs: null }
}

// ---- Звук и вибрация ----

let audio: AudioContext | null = null

function unlockAudio() {
  try {
    if (!audio) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      audio = new Ctx()
    }
    void audio.resume()
  } catch {
    audio = null
  }
}

function beep(freq: number, ms: number) {
  try {
    if (!audio) return
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = freq
    osc.type = 'sine'
    gain.gain.setValueAtTime(0.25, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000)
    osc.connect(gain).connect(audio.destination)
    osc.start()
    osc.stop(audio.currentTime + ms / 1000)
  } catch {
    /* без звука */
  }
}

function vibrate(ms: number) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* нет вибрации */
  }
}

function signalPhase(phase: IntervalPhase) {
  if (phase === 'work') {
    beep(1046, 450)
    vibrate(300)
  } else if (phase === 'rest') {
    beep(660, 450)
    vibrate(150)
  } else if (phase === 'done') {
    beep(1046, 250)
    window.setTimeout(() => beep(1318, 500), 280)
    vibrate(500)
  }
}

// Тикает, пока таймер идёт; сообщает о завершённых раундах (с моментом их окончания)
// и подаёт сигналы: за 3 секунды до конца фазы и при смене фазы.
export function useIntervalTicker(
  timer: IntervalTimer | null,
  onRoundsDone: (
    sessionExerciseId: string,
    count: number,
    completedAtFor: (i: number) => string,
  ) => void,
): { state: IntervalState | null; nowMs: number } {
  const [nowMs, setNowMs] = useState(() => Date.now())
  const applied = useRef<{ key: string; count: number }>({ key: '', count: 0 })
  const lastSignal = useRef<{ key: string; phase: string; sec: number }>({
    key: '',
    phase: '',
    sec: -1,
  })
  const cb = useRef(onRoundsDone)
  useEffect(() => {
    cb.current = onRoundsDone
  })

  const running = !!timer && timer.pausedMs == null
  useEffect(() => {
    if (!running) return
    const first = window.setTimeout(() => setNowMs(Date.now()), 0)
    const id = window.setInterval(() => setNowMs(Date.now()), 200)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [running])

  const state = timer ? intervalStateAt(timer.plan, timerElapsedSec(timer, nowMs)) : null

  useEffect(() => {
    if (!timer || !state) return
    const runKey = `${timer.sessionExerciseId}:${timer.runId}`
    if (applied.current.key !== runKey) applied.current = { key: runKey, count: 0 }
    if (state.completedRounds > applied.current.count) {
      applied.current.count = state.completedRounds
      const t = timer
      cb.current(t.sessionExerciseId, state.completedRounds, (i) =>
        new Date(t.startMs + roundWorkEndSec(t.plan, i) * 1000).toISOString(),
      )
    }
    if (timer.pausedMs != null) return
    const sig = lastSignal.current
    const sec = Math.ceil(state.remainingSec)
    if (sig.key !== runKey) {
      lastSignal.current = { key: runKey, phase: state.phase, sec }
      return
    }
    if (sig.phase !== state.phase) {
      signalPhase(state.phase)
    } else if (sec !== sig.sec && sec > 0 && sec <= 3 && state.phase !== 'done') {
      beep(880, 120)
    }
    lastSignal.current = { key: runKey, phase: state.phase, sec }
  })

  return { state, nowMs }
}

export function phaseLabel(phase: IntervalPhase): string {
  switch (phase) {
    case 'prep':
      return 'Приготовьтесь'
    case 'work':
      return 'Работа'
    case 'rest':
      return 'Отдых'
    case 'done':
      return 'Готово'
  }
}
