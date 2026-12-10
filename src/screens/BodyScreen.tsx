import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Page from '../components/Page'
import { StatsLink } from '../features/stats/StatsCommon'
import Button from '../ui/Button'
import { builtinExercises, muscleGroups } from '../content'
import { listCustomExercises, archiveCustomExercise } from '../db/repos/customExercisesRepo'
import {
  CATEGORY_LABELS,
  MACHINES_NOTE,
  combineExercises,
  exercisesForGroup,
  groupByCategory,
  groupName,
} from '../domain/catalog'
import type { Exercise } from '../domain/types'
import ExerciseEditor from '../features/exercises/ExerciseEditor'
import { getProfile } from '../db/repos/profileRepo'
import BodyDiagram, { type BodyView } from '../features/anatomy/BodyDiagram'
import styles from './BodyScreen.module.css'

type View = 'groups' | 'group' | 'editor'

export default function BodyScreen() {
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const [view, setView] = useState<View>('groups')
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Exercise | undefined>(undefined)
  const profile = useLiveQuery(() => getProfile(), [])
  const [bodyView, setBodyView] = useState<BodyView>('front')
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)

  const catalog = combineExercises(builtinExercises, customExercises ?? [])

  function startCreate() {
    setEditing(undefined)
    setView('editor')
  }

  function startEdit(e: Exercise) {
    setEditing(e)
    setView('editor')
  }

  if (view === 'editor') {
    return (
      <Page title={editing ? 'Упражнение' : 'Новое упражнение'}>
        <ExerciseEditor
          initial={editing}
          onSaved={() => setView(selectedGroupId ? 'group' : 'groups')}
          onClose={() => setView(selectedGroupId ? 'group' : 'groups')}
        />
      </Page>
    )
  }

  if (view === 'group' && selectedGroupId) {
    const groupExercises = exercisesForGroup(catalog, selectedGroupId)
    return (
      <Page title={groupName(muscleGroups, selectedGroupId)}>
        <button type="button" className={styles.back} onClick={() => setView('groups')}>
          ← Все группы
        </button>
        <Button full onClick={startCreate}>
          + Своё упражнение
        </Button>
        {groupByCategory(groupExercises).map(({ category, items }) => (
          <section key={category} className={styles.category}>
            <h3 className={styles.categoryTitle}>{CATEGORY_LABELS[category]}</h3>
            {category === 'machines' && <p className={styles.note}>{MACHINES_NOTE}</p>}
            <ul className={styles.list}>
              {items.map((e) => (
                <li key={e.id} className={styles.item}>
                  <span className={styles.name}>
                    {e.name}
                    {e.description && <span className={styles.desc}>{e.description}</span>}
                  </span>
                  {e.source === 'custom' && (
                    <span className={styles.actions}>
                      <button
                        type="button"
                        className={styles.action}
                        onClick={() => startEdit(e as Exercise)}
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        className={styles.action}
                        onClick={() => void archiveCustomExercise(e.id)}
                      >
                        В архив
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Page>
    )
  }

  return (
    <Page title="Тело" action={<StatsLink to="/stats/body" />}>
      <div className={styles.segment} role="group" aria-label="Вид тела">
        {(['front', 'back'] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={bodyView === v}
            className={bodyView === v ? styles.segOn : styles.segOff}
            onClick={() => setBodyView(v)}
          >
            {v === 'front' ? 'Спереди' : 'Сзади'}
          </button>
        ))}
      </div>
      <BodyDiagram
        sex={profile?.sex ?? 'male'}
        view={bodyView}
        selectedId={pickedId ?? undefined}
        onSelect={setPickedId}
      />
      {pickedId ? (
        <div className={styles.picked}>
          <span>
            {groupName(muscleGroups, pickedId)}: {exercisesForGroup(catalog, pickedId).length}
          </span>
          <Button
            onClick={() => {
              setSelectedGroupId(pickedId)
              setView('group')
            }}
          >
            Упражнения
          </Button>
        </div>
      ) : (
        <p className={styles.hint}>Нажмите на группу мышц, чтобы увидеть упражнения.</p>
      )}
      {!profile && <p className={styles.hint}>Пол не задан в профиле, показан мужской силуэт.</p>}
      <button type="button" className={styles.back} onClick={() => setShowList((v) => !v)}>
        {showList ? 'Скрыть список групп' : 'Все группы списком'}
      </button>
      {showList && <ul className={styles.list}>
        {muscleGroups.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              className={styles.groupRow}
              onClick={() => {
                setSelectedGroupId(g.id)
                setView('group')
              }}
            >
              <span>{g.name}</span>
              <span className={styles.count}>{exercisesForGroup(catalog, g.id).length}</span>
            </button>
          </li>
        ))}
      </ul>}
    </Page>
  )
}
