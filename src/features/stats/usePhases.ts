import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listGoals } from '../../db/repos/nutritionGoalsRepo'
import { phaseByDate, phaseSegments } from '../../domain/phases'
import { eachDate } from '../../domain/stats'

// Фаза на каждый день [daysFrom, daysTo] и отрезки фаз за период [periodFrom, periodTo].
export function usePhases(daysFrom: string, daysTo: string, periodFrom: string, periodTo: string) {
  const goals = useLiveQuery(() => listGoals(), [], [])
  const byDate = useMemo(() => {
    const dates = eachDate(daysFrom, daysTo)
    const modes = phaseByDate(goals ?? [], dates)
    return new Map(dates.map((d, i) => [d, modes[i]]))
  }, [goals, daysFrom, daysTo])
  const segments = useMemo(
    () => phaseSegments(goals ?? [], periodFrom, periodTo),
    [goals, periodFrom, periodTo],
  )
  return { byDate, segments }
}
