import type { MouseEvent, ReactElement } from 'react'
import styles from './BodyDiagram.module.css'

export type Sex = 'male' | 'female'
export type BodyView = 'front' | 'back'

type Pt = [number, number]

// Упрощённые плейсхолдер-силуэты (07-Анатомия-SVG, этап 8: финальная графика — отдельно).
// Левая сторона задаётся точками; правая зеркалится по оси x=100, если mirror не false.
interface Region {
  group: string
  poly?: Pt[]
  circle?: [number, number, number]
  mirror?: boolean
}

const OUTLINE: Region[] = [
  { group: '', circle: [100, 35, 22], mirror: false },
  { group: '', poly: [[70, 72], [100, 72], [100, 230], [66, 230], [68, 200], [62, 140], [58, 90]], mirror: true },
  { group: '', poly: [[58, 90], [44, 100], [36, 170], [40, 218], [50, 218], [56, 170], [62, 140]], mirror: true },
  { group: '', poly: [[66, 230], [98, 232], [96, 330], [92, 400], [74, 400], [72, 330]], mirror: true },
]

const COMMON: Region[] = [
  { group: 'side_delts', poly: [[46, 80], [56, 78], [58, 104], [46, 106]] },
  { group: 'forearms', poly: [[40, 165], [54, 165], [50, 215], [38, 215]] },
]

const FRONT: Region[] = [
  { group: 'chest', poly: [[70, 84], [99, 92], [99, 130], [72, 128]] },
  { group: 'front_delts', circle: [62, 88, 13] },
  { group: 'biceps', poly: [[42, 110], [57, 110], [56, 150], [44, 150]] },
  { group: 'obliques', poly: [[66, 136], [84, 136], [84, 190], [70, 184]] },
  { group: 'abs', poly: [[86, 135], [114, 135], [114, 190], [86, 190]], mirror: false },
  { group: 'quads', poly: [[70, 238], [90, 238], [92, 318], [72, 318]] },
  { group: 'adductors', poly: [[92, 240], [99, 240], [99, 305], [93, 305]] },
]

const BACK: Region[] = [
  { group: 'traps', poly: [[78, 74], [100, 74], [100, 110], [88, 100]], mirror: true },
  { group: 'rear_delts', circle: [62, 88, 13] },
  { group: 'triceps', poly: [[42, 110], [57, 110], [56, 150], [44, 150]] },
  { group: 'lats', poly: [[66, 112], [84, 112], [86, 176], [72, 176]] },
  { group: 'upper_back', poly: [[86, 100], [114, 100], [114, 128], [86, 128]], mirror: false },
  { group: 'lower_back', poly: [[86, 140], [114, 140], [114, 190], [86, 190]], mirror: false },
  { group: 'glutes', poly: [[68, 196], [99, 196], [97, 240], [66, 240]] },
  { group: 'hamstrings', poly: [[70, 244], [97, 244], [95, 320], [72, 320]] },
  { group: 'calves', poly: [[74, 335], [94, 335], [92, 395], [78, 395]] },
]

function mirrorPt([x, y]: Pt): Pt {
  return [200 - x, y]
}

function renderRegions(regions: Region[], keyPrefix: string, selectedId?: string) {
  const out: ReactElement[] = []
  regions.forEach((r, i) => {
    const sides = r.mirror === false ? [false] : [false, true]
    sides.forEach((flip, j) => {
      const key = `${keyPrefix}-${i}-${j}`
      if (r.circle) {
        const [cx, cy, rad] = r.circle
        out.push(
          <circle
            key={key}
            cx={flip ? 200 - cx : cx}
            cy={cy}
            r={rad}
            data-group={r.group || undefined}
            className={r.group && r.group === selectedId ? styles.selected : styles.region}
          />,
        )
      } else if (r.poly) {
        const pts = r.poly.map(flip ? mirrorPt : (p: Pt) => p)
        out.push(
          <polygon
            key={key}
            points={pts.map(([x, y]) => `${x},${y}`).join(' ')}
            data-group={r.group || undefined}
            className={r.group && r.group === selectedId ? styles.selected : styles.region}
          />,
        )
      }
    })
  })
  return out
}

interface Props {
  sex: Sex
  view: BodyView
  selectedId?: string
  onSelect: (groupId: string) => void
}

export default function BodyDiagram({ sex, view, selectedId, onSelect }: Props) {
  function handleClick(e: MouseEvent<SVGSVGElement>) {
    const el = (e.target as Element).closest('[data-group]')
    const id = el?.getAttribute('data-group')
    if (id) onSelect(id)
  }

  const regions = view === 'front' ? [...COMMON, ...FRONT] : [...COMMON, ...BACK]
  const label = `${sex === 'male' ? 'Мужское' : 'Женское'} тело, вид ${view === 'front' ? 'спереди' : 'сзади'}`

  return (
    <svg
      viewBox="0 0 200 410"
      className={styles.svg}
      role="img"
      aria-label={label}
      data-body={sex}
      data-view={view}
      onClick={handleClick}
    >
      <g className={sex === 'female' ? styles.female : undefined}>
        <g className={styles.outline}>
          {renderRegions(OUTLINE, 'o')}
        </g>
        {renderRegions(regions, view, selectedId)}
      </g>
    </svg>
  )
}
