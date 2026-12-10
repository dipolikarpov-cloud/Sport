import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PERIOD_LABELS, type Period } from '../../domain/stats'
import styles from './Stats.module.css'

const PERIODS: Period[] = ['week', 'month', 'year', 'all']

export function PeriodToggle({
  value,
  onChange,
}: {
  value: Period
  onChange: (p: Period) => void
}) {
  return (
    <div className={styles.segment} role="group" aria-label="Период">
      {PERIODS.map((p) => (
        <button
          key={p}
          type="button"
          className={p === value ? `${styles.segBtn} ${styles.segActive}` : styles.segBtn}
          aria-pressed={p === value}
          onClick={() => onChange(p)}
        >
          {PERIOD_LABELS[p]}
        </button>
      ))}
    </div>
  )
}

// Ссылка «Статистика» в углу вкладки.
export function StatsLink({ to }: { to: string }) {
  return (
    <Link to={to} className={styles.statsLink}>
      Статистика
    </Link>
  )
}

// Ссылка «Назад» в шапке экрана статистики.
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={styles.statsLink}>
      {children}
    </Link>
  )
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={styles.card}>
      {title && <h2 className={styles.cardTitle}>{title}</h2>}
      {children}
    </section>
  )
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statValue}>{value}</div>
      <div className={styles.statLabel}>{label}</div>
      {hint && <div className={styles.statHint}>{hint}</div>}
    </div>
  )
}
