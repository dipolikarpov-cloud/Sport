// Фазы питания (сушка / поддержание / масса) на экранах статистики.
import { formatDateRu } from '../../domain/date'
import { PHASE_COLORS, PHASE_LABELS, type PhaseSegment } from '../../domain/phases'
import { daysRu } from '../../domain/plural'
import type { NutritionMode } from '../../domain/types'
import { Card } from './StatsCommon'
import styles from './Stats.module.css'

const MODES: NutritionMode[] = ['cut', 'maintain', 'bulk']

// Тонкая цветная полоса под графиком: один отрезок на день, в тех же колонках, что и график.
export function PhaseStrip({ modes }: { modes: (NutritionMode | undefined)[] }) {
  if (!modes.some(Boolean)) return null
  return (
    <div className={styles.phaseStrip} aria-hidden="true">
      {modes.map((m, i) => (
        <span key={i} style={{ background: m ? PHASE_COLORS[m] : 'transparent' }} />
      ))}
    </div>
  )
}

export function PhaseLegend() {
  return (
    <div className={styles.legend}>
      {MODES.map((m) => (
        <span key={m}>
          <span className={styles.dot} style={{ background: PHASE_COLORS[m] }} />
          {PHASE_LABELS[m]}
        </span>
      ))}
    </div>
  )
}

// Карточка «Фазы питания»: какие режимы были в периоде и когда. Новые сверху.
export function PhasesCard({ segments }: { segments: PhaseSegment[] }) {
  return (
    <Card title="Фазы питания">
      {segments.length === 0 ? (
        <p className={styles.muted}>
          За этот период режим питания не был задан. Его выбирают в настройках нормы на вкладке
          «Питание».
        </p>
      ) : (
        [...segments].reverse().map((s) => (
          <div key={s.from} className={styles.phaseRow}>
            <div>
              <span className={styles.dot} style={{ background: PHASE_COLORS[s.mode] }} />
              <span className={styles.rowMain}>{PHASE_LABELS[s.mode]}</span>
              <span className={styles.rowSub}> · {daysRu(s.days)}</span>
            </div>
            <div className={styles.rowSub} style={{ marginLeft: 13 }}>
              {s.from === s.to
                ? formatDateRu(s.from)
                : `${formatDateRu(s.from)} – ${formatDateRu(s.to)}`}
            </div>
          </div>
        ))
      )}
    </Card>
  )
}
