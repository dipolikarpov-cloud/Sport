// Лёгкие графики на SVG, без внешних библиотек. Подписи осей — HTML, поэтому не растягиваются.
import type { ReactNode } from 'react'
import styles from './Charts.module.css'

const W = 300
const H = 140
const PAD = 6

interface LineChartProps {
  values: (number | null)[]
  refValue?: number
  ariaLabel: string
  yFormat?: (v: number) => string
  below?: ReactNode // полоса под графиком (например, фазы питания)
}

export function LineChart({ values, refValue, ariaLabel, yFormat, below }: LineChartProps) {
  const nums = values.filter((v): v is number => v != null)
  if (nums.length === 0) return <div className={styles.noData}>Нет данных за период</div>
  const all = refValue != null ? [...nums, refValue] : nums
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi === lo) {
    hi += 1
    lo -= 1
  }
  const n = values.length
  const x = (i: number) => (n <= 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (n - 1))
  const y = (v: number) => H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD)

  // Разрыв линии на пустых днях.
  const segments: string[] = []
  let cur: string[] = []
  values.forEach((v, i) => {
    if (v == null) {
      if (cur.length) segments.push(cur.join(' '))
      cur = []
    } else {
      cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    }
  })
  if (cur.length) segments.push(cur.join(' '))

  return (
    <div className={styles.wrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={ariaLabel}>
        {refValue != null && (
          <line x1={PAD} x2={W - PAD} y1={y(refValue)} y2={y(refValue)} className={styles.ref} />
        )}
        {segments.map((pts, i) => (
          <polyline key={i} points={pts} className={styles.line} />
        ))}
        {values.map((v, i) =>
          v != null && n <= 120 ? (
            <circle key={i} cx={x(i)} cy={y(v)} r={2.5} className={styles.dot} />
          ) : null,
        )}
      </svg>
      {below}
      <div className={styles.scale}>
        <span>{yFormat ? yFormat(hi) : Math.round(hi)}</span>
        <span>{yFormat ? yFormat(lo) : Math.round(lo)}</span>
      </div>
    </div>
  )
}

interface BarChartProps {
  values: number[]
  hasData: boolean[]
  refValue?: number
  ariaLabel: string
  onPick?: (index: number) => void
  below?: ReactNode
}

// Столбики по дням. Пустой день — без столбика. onPick — тап по столбику (или по колонке).
export function BarChart({ values, hasData, refValue, ariaLabel, onPick, below }: BarChartProps) {
  const max = Math.max(refValue ?? 0, ...values, 1)
  const n = values.length
  const colW = (W - 2 * PAD) / Math.max(n, 1)
  const y = (v: number) => H - PAD - (v / max) * (H - 2 * PAD)
  const barW = Math.max(1, colW * 0.7)

  if (n === 0 || !hasData.some(Boolean))
    return <div className={styles.noData}>Нет записей за период</div>

  return (
    <div className={styles.wrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={ariaLabel}>
        {refValue != null && (
          <line x1={PAD} x2={W - PAD} y1={y(refValue)} y2={y(refValue)} className={styles.ref} />
        )}
        {values.map((v, i) => {
          const cx = PAD + colW * i + colW / 2
          return (
            <g key={i}>
              {hasData[i] && v > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={y(v)}
                  width={barW}
                  height={H - PAD - y(v)}
                  rx={1}
                  className={styles.bar}
                />
              )}
              {onPick && (
                <rect
                  x={PAD + colW * i}
                  y={0}
                  width={colW}
                  height={H}
                  className={styles.hit}
                  onClick={() => onPick(i)}
                  aria-hidden="true"
                />
              )}
            </g>
          )
        })}
      </svg>
      {below}
      <div className={styles.scale}>
        <span>{Math.round(max)}</span>
        <span>0</span>
      </div>
    </div>
  )
}
