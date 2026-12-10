import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import { BarChart } from '../features/stats/Charts'
import { BackLink, Card, PeriodToggle, Stat } from '../features/stats/StatsCommon'
import styles from '../features/stats/Stats.module.css'
import { PhaseLegend, PhasesCard, PhaseStrip } from '../features/stats/Phases'
import { phaseByDate, phaseSegments } from '../domain/phases'
import { countRu } from '../domain/plural'
import { listGoals } from '../db/repos/nutritionGoalsRepo'
import { firstFoodDate, foodEntriesInRange } from '../db/repos/statsRepo'
import { goalForDate } from '../domain/nutrition'
import {
  averageNutrition,
  dailyNutrition,
  eachDate,
  macroSplitPct,
  periodRange,
  startOf,
  type Period,
} from '../domain/stats'
import { formatDateRu, todayLocalDate } from '../domain/date'
import { MODE_LABELS } from '../domain/labels'

export default function StatsNutritionScreen() {
  const navigate = useNavigate()
  const today = todayLocalDate()
  const [period, setPeriod] = useState<Period>('week')

  const range = periodRange(period, today)
  const first = useLiveQuery(() => firstFoodDate(), [], undefined)
  const entries = useLiveQuery(() => foodEntriesInRange(range), [range.from, range.to])
  const goals = useLiveQuery(() => listGoals(), [], [])

  const start = startOf(range, first ? [first] : [])
  const dates = useMemo(() => eachDate(start, today), [start, today])
  const days = useMemo(() => dailyNutrition(entries ?? [], dates), [entries, dates])
  const avg = useMemo(() => averageNutrition(days), [days])
  const goal = goalForDate(goals ?? [], today)
  const split = macroSplitPct(avg.proteinG, avg.fatG, avg.carbsG)

  const hasAny = days.some((d) => d.hasData)
  const phases = useMemo(() => phaseByDate(goals ?? [], dates), [goals, dates])
  const segments = useMemo(() => phaseSegments(goals ?? [], start, today), [goals, start, today])

  return (
    <Page title="Статистика питания" action={<BackLink to="/nutrition">Назад</BackLink>}>
      <PeriodToggle value={period} onChange={setPeriod} />
      <PhasesCard segments={segments} />

      {!hasAny ? (
        <Card>
          <EmptyState
            title="Записей за период нет"
            description="Добавьте еду в дневник на вкладке «Питание» или выберите другой период."
          />
        </Card>
      ) : (
        <>
          <Card
            title={`Среднее в день (${countRu(avg.daysWithData, 'день', 'дня', 'дней')} с записями)`}
          >
            <div className={styles.grid}>
              <Stat
                label="Ккал"
                value={String(avg.kcal)}
                hint={goal ? `норма ${goal.targetKcal}` : 'норма не задана'}
              />
              <Stat
                label="Белок, г"
                value={String(avg.proteinG)}
                hint={goal ? `норма ${goal.proteinG}` : undefined}
              />
              <Stat
                label="Жиры, г"
                value={String(avg.fatG)}
                hint={goal ? `норма ${goal.fatG}` : undefined}
              />
              <Stat
                label="Углеводы, г"
                value={String(avg.carbsG)}
                hint={goal ? `норма ${goal.carbsG}` : undefined}
              />
            </div>
            {goal && (
              <p className={styles.muted}>
                Режим: {MODE_LABELS[goal.mode]}. Пустые дни в среднее не входят.
              </p>
            )}
          </Card>

          <Card title="Соотношение БЖУ, % калорий">
            <div className={styles.macroBar}>
              <div className={styles.macroP} style={{ width: `${split.protein}%` }} />
              <div className={styles.macroF} style={{ width: `${split.fat}%` }} />
              <div className={styles.macroC} style={{ width: `${split.carbs}%` }} />
            </div>
            <div className={styles.legend}>
              <span>
                <span className={styles.dot} style={{ background: '#3b82f6' }} />
                Белок {split.protein}%
              </span>
              <span>
                <span className={styles.dot} style={{ background: '#f59e0b' }} />
                Жиры {split.fat}%
              </span>
              <span>
                <span className={styles.dot} style={{ background: 'var(--accent)' }} />
                Углеводы {split.carbs}%
              </span>
            </div>
          </Card>

          <Card title="Ккал по дням">
            <BarChart
              values={days.map((d) => d.kcal)}
              hasData={days.map((d) => d.hasData)}
              refValue={goal?.targetKcal}
              ariaLabel="Калории по дням"
              onPick={(i) => navigate(`/nutrition?date=${days[i].date}`)}
              below={<PhaseStrip modes={phases} />}
            />
            {phases.some(Boolean) && <PhaseLegend />}
            <p className={styles.muted}>
              {goal ? 'Пунктир — текущая норма. ' : ''}
              {phases.some(Boolean) ? 'Цветная полоса — фаза питания в этот день. ' : ''}Тап по
              столбцу открывает день в дневнике.{' '}
              {period === 'all' ? `С ${formatDateRu(start)}.` : ''}
            </p>
          </Card>
        </>
      )}
    </Page>
  )
}
