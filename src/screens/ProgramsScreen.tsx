import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import Page from '../components/Page'
import EmptyState from '../components/EmptyState'
import Button from '../ui/Button'
import { builtinExercises, builtinPrograms } from '../content'
import { listCustomExercises } from '../db/repos/customExercisesRepo'
import { archiveProgram, listPrograms, saveProgram } from '../db/repos/programsRepo'
import { setActiveProgram } from '../db/repos/profileRepo'
import { combineExercises, exerciseName } from '../domain/catalog'
import { cloneProgram, emptyProgram, formatPlan } from '../domain/programs'
import type { BuiltinProgram, Program } from '../domain/types'
import ProgramEditor from '../features/programs/ProgramEditor'
import styles from './ProgramsScreen.module.css'
import { daysRu } from '../domain/plural'

type View = 'list' | 'program' | 'editor'

export default function ProgramsScreen() {
  const programs = useLiveQuery(() => listPrograms(), [], [])
  const customExercises = useLiveQuery(() => listCustomExercises(), [], [])
  const profile = useLiveQuery(() => db.profile.toCollection().first(), [])

  const [view, setView] = useState<View>('list')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Program | null>(null)

  const catalog = combineExercises(builtinExercises, customExercises ?? [])
  const myPrograms = programs ?? []
  const activeProgramId = profile?.activeProgramId

  // Готовую программу нельзя менять: берём её копию в «Мои» и делаем активной.
  async function takeBuiltin(p: BuiltinProgram) {
    const saved = await saveProgram(cloneProgram(p))
    await setActiveProgram(saved.id)
    setSelectedId(saved.id)
  }

  if (view === 'editor' && draft) {
    return (
      <Page title="Редактор программы">
        <ProgramEditor initial={draft} onSaved={() => setView('list')} onClose={() => setView('list')} />
      </Page>
    )
  }

  if (view === 'program' && selectedId) {
    const custom = myPrograms.find((p) => p.id === selectedId)
    const builtin = builtinPrograms.find((p) => p.id === selectedId)
    if (custom) {
      return (
        <Page title={custom.name}>
          <button type="button" className={styles.back} onClick={() => setView('list')}>
            ← Все программы
          </button>
          <ProgramView program={custom} catalog={catalog} />
          <div className={styles.viewActions}>
            {activeProgramId !== custom.id && (
              <Button full onClick={() => void setActiveProgram(custom.id)}>
                Сделать активной
              </Button>
            )}
            <Button
              full
              variant="secondary"
              onClick={() => {
                setDraft(custom)
                setView('editor')
              }}
            >
              Редактировать
            </Button>
            <Button
              full
              variant="secondary"
              onClick={() => {
                setDraft(cloneProgram(custom))
                setView('editor')
              }}
            >
              Создать на основе
            </Button>
            <Button
              full
              variant="danger"
              onClick={() => {
                if (window.confirm('Убрать программу в архив?')) void archiveProgram(custom.id)
              }}
            >
              В архив
            </Button>
          </div>
        </Page>
      )
    }
    if (builtin) {
      return (
        <Page title={builtin.name}>
          <button type="button" className={styles.back} onClick={() => setView('list')}>
            ← Все программы
          </button>
          <ProgramView program={builtin} catalog={catalog} />
          <div className={styles.viewActions}>
            <Button full onClick={() => void takeBuiltin(builtin)}>
              Взять себе и сделать активной
            </Button>
            <Button
              full
              variant="secondary"
              onClick={() => {
                setDraft(cloneProgram(builtin))
                setView('editor')
              }}
            >
              Создать на основе
            </Button>
          </div>
        </Page>
      )
    }
  }

  return (
    <Page title="Программы">
      <Button full onClick={() => { setDraft(emptyProgram()); setView('editor') }}>
        + Создать программу
      </Button>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Мои</h3>
        {myPrograms.length === 0 ? (
          <EmptyState title="Создайте свою программу" description="Начните с нуля или сделайте копию готовой." />
        ) : (
          <ul className={styles.list}>
            {myPrograms.map((p) => (
              <li key={p.id}>
                <ProgramCard
                  program={p}
                  active={p.id === activeProgramId}
                  onOpen={() => { setSelectedId(p.id); setView('program') }}
                  onEdit={() => { setDraft(p); setView('editor') }}
                  onBasedOn={() => { setDraft(cloneProgram(p)); setView('editor') }}
                  onActivate={() => void setActiveProgram(p.id)}
                  onArchive={() => {
                    if (window.confirm('Убрать программу в архив?')) void archiveProgram(p.id)
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Готовые</h3>
        {builtinPrograms.length === 0 ? (
          <EmptyState title="Готовых программ пока нет" description="Каталог пуст — это нормально." />
        ) : (
          <ul className={styles.list}>
            {builtinPrograms.map((p) => (
              <li key={p.id}>
                <ProgramCard
                  program={p}
                  active={p.id === activeProgramId}
                  onOpen={() => { setSelectedId(p.id); setView('program') }}
                  onBasedOn={() => { setDraft(cloneProgram(p)); setView('editor') }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  )
}

interface CardProps {
  program: Program | BuiltinProgram
  active: boolean
  onOpen: () => void
  onEdit?: () => void
  onBasedOn?: () => void
  onActivate?: () => void
  onArchive?: () => void
}

function ProgramCard({ program, active, onOpen, onEdit, onBasedOn, onActivate, onArchive }: CardProps) {
  return (
    <div className={styles.card}>
      <button type="button" className={styles.cardName} onClick={onOpen}>
        {program.name}
        {active && <span className={styles.badge}>активна</span>}
      </button>
      <p className={styles.muted}>
        {daysRu(program.days.length)} ·{' '}
        {program.source === 'custom' ? 'своя' : 'готовая'}
      </p>
      <div className={styles.actions}>
        {!active && onActivate && (
          <button type="button" className={styles.action} onClick={onActivate}>
            Сделать активной
          </button>
        )}
        <button type="button" className={styles.action} onClick={onOpen}>
          Открыть
        </button>
        {onEdit && (
          <button type="button" className={styles.action} onClick={onEdit}>
            Изменить
          </button>
        )}
        {onBasedOn && (
          <button type="button" className={styles.action} onClick={onBasedOn}>
            На основе
          </button>
        )}
        {onArchive && (
          <button type="button" className={styles.action} onClick={onArchive}>
            В архив
          </button>
        )}
      </div>
    </div>
  )
}

function ProgramView({
  program,
  catalog,
}: {
  program: Program | BuiltinProgram
  catalog: ReturnType<typeof combineExercises>
}) {
  return (
    <div>
      {program.description && <p className={styles.muted}>{program.description}</p>}
      {program.days.map((day) => (
        <section key={day.id} className={styles.viewDay}>
          <h4 className={styles.viewDayName}>{day.name}</h4>
          <ul className={styles.viewList}>
            {day.exercises.map((ex) => (
              <li key={ex.id} className={styles.viewItem}>
                <span className={styles.viewExName}>{exerciseName(catalog, ex.exerciseId)}</span>
                <span className={styles.viewPlan}>
                  {formatPlan(ex)}
                  {ex.targetWeightKg != null ? ` · ${ex.targetWeightKg} кг` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
