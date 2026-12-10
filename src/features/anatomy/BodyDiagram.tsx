import { useId, type MouseEvent } from 'react'
import styles from './BodyDiagram.module.css'
import { femaleBack, femaleFront, maleBack, maleFront, type Figure } from './bodyPaths'

export type Sex = 'male' | 'female'
export type BodyView = 'front' | 'back'

const FIGURES: Record<Sex, Record<BodyView, Figure>> = {
  male: { front: maleFront, back: maleBack },
  female: { front: femaleFront, back: femaleBack },
}

interface Props {
  sex: Sex
  view: BodyView
  selectedId?: string
  onSelect: (groupId: string) => void
}

export default function BodyDiagram({ sex, view, selectedId, onSelect }: Props) {
  const uid = useId().replace(/:/g, '')
  const fig = FIGURES[sex][view]

  function handleClick(e: MouseEvent<SVGSVGElement>) {
    const el = (e.target as Element).closest('[data-group]')
    const id = el?.getAttribute('data-group')
    if (id) onSelect(id)
  }

  const label = `${sex === 'male' ? 'Мужское' : 'Женское'} тело, вид ${view === 'front' ? 'спереди' : 'сзади'}`

  return (
    <svg
      viewBox={fig.viewBox}
      className={styles.svg}
      role="img"
      aria-label={label}
      data-body={sex}
      data-view={view}
      onClick={handleClick}
    >
      <defs>
        {fig.pieces.map((p, i) =>
          p.clip ? (
            <clipPath key={i} id={`${uid}-c${i}`}>
              <rect x={p.clip[0]} y={p.clip[1]} width={p.clip[2]} height={p.clip[3]} />
            </clipPath>
          ) : null,
        )}
      </defs>
      <path d={fig.outline} className={styles.outline} />
      {fig.pieces.map((p, i) => {
        const cls = p.deco
          ? p.deco === 'hair'
            ? styles.hair
            : styles.skin
          : p.g === selectedId
            ? styles.selected
            : styles.region
        return (
          <path
            key={i}
            d={p.d}
            className={cls}
            data-group={p.g ?? undefined}
            clipPath={p.clip ? `url(#${uid}-c${i})` : undefined}
          />
        )
      })}
    </svg>
  )
}
