import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Page from '../components/Page'
import { StatsLink } from '../features/stats/StatsCommon'
import EmptyState from '../components/EmptyState'
import Button from '../ui/Button'
import { builtinExercises, muscleGroups } from '../content'
import { listCustomExercises, archiveCustomExercise } from '../db/repos/customExercisesRepo'
import { combineExercises, exercisesForGroup, groupName } from '../domain/catalog'
import type { Exercise } from '../domain/types'
import ExerciseEditor from '../features/exercises/ExerciseEditor'
import styles from './BodyScreen.module.css'

type View = 'groups' | 'group' | 'editor'

export default function BodyScreen() {
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const [view, setView] = useState<View>('groups')
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Exercise | undefined>(undefined)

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
        {groupExercises.length === 0 ? (
          <EmptyState
            title="Упражнений пока нет"
            description="Каталог пуст — это нормально. Добавьте своё упражнение."
          />
        ) : (
          <ul className={styles.list}>
            {groupExercises.map((e) => (
              <li key={e.id} className={styles.item}>
                <span className={styles.name}>{e.name}</span>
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
        )}
      </Page>
    )
  }

  return (
    <Page title="Тело" action={<StatsLink to="/stats/body" />}>
      <Button full onClick={startCreate}>
        + Своё упражнение
      </Button>
      <ul className={styles.list}>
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
      </ul>
    </Page>
  )
}
