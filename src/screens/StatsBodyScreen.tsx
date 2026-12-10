import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import { LineChart } from '../features/stats/Charts'
import { BackLink, Card, PeriodToggle, Stat } from '../features/stats/StatsCommon'
import styles from '../features/stats/Stats.module.css'
import { measurementsInRange } from '../db/repos/statsRepo'
import { eachDate, periodRange, startOf, weightSeries, type Period } from '../domain/stats'
import { formatDateRu, todayLocalDate } from '../domain/date'
import { listGoals } from '../db/repos/nutritionGoalsRepo'
import { phaseByDate, phaseSegments } from '../domain/phases'
import { countRu } from '../domain/plural'
import { PhaseLegend, PhasesCard, PhaseStrip } from '../features/stats/Phases'

export default function StatsBodyScreen() {
  const today = todayLocalDate()
  const [period, setPeriod] = useState<Period>('month')
  const range = periodRange(period, today)
  const measurements = useLiveQuery(() => measurementsInRange(range), [range.from, range.to])

  const series = useMemo(() => weightSeries(measurements ?? []), [measurements])
  const start = startOf(
    range,
    series.map((p) => p.date),
  )
  const dates = useMemo(() => eachDate(start, today), [start, today])
  const byDate = useMemo(() => new Map(series.map((p) => [p.date, p.weightKg])), [series])
  const values = dates.map((d) => byDate.get(d) ?? null)
  const goals = useLiveQuery(() => listGoals(), [], [])
  const phases = useMemo(() => phaseByDate(goals ?? [], dates), [goals, dates])
  const segments = useMemo(() => phaseSegments(goals ?? [], start, today), [goals, start, today])

  const first = series[0]
  const last = series[series.length - 1]
  const delta = first && last ? Math.round((last.weightKg - first.weightKg) * 10) / 10 : null

  return (
    <Page title="Статистика веса" action={<BackLink to="/body">Назад</BackLink>}>
      <PeriodToggle value={period} onChange={setPeriod} />
      {series.length === 0 ? (
        <Card>
          <EmptyState
            title="Записей веса нет"
            description="Добавьте вес на вкладке «Тело», и здесь появится график."
          />
        </Card>
      ) : (
        <>
          <Card>
            <div className={styles.grid}>
              <Stat
                label="Последний, кг"
                value={String(last.weightKg)}
                hint={formatDateRu(last.date)}
              />
              <Stat
                label="Изменение за период, кг"
                value={delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta}`}
                hint={countRu(series.length, 'замер', 'замера', 'замеров')}
              />
            </div>
          </Card>
          <Card title="График веса">
            <LineChart
              values={values}
              ariaLabel="Вес тела по датам"
              yFormat={(v) => String(Math.round(v * 10) / 10)}
              below={<PhaseStrip modes={phases} />}
            />
            {phases.some(Boolean) && <PhaseLegend />}
            <p className={styles.muted}>
              Пропуски в днях показаны разрывом линии.
              {phases.some(Boolean) ? ' Цветная полоса — фаза питания в этот день.' : ''}
            </p>
          </Card>
          <PhasesCard segments={segments} />
        </>
      )}
    </Page>
  )
}
