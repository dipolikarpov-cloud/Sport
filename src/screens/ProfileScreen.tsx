import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { upsertProfile } from '../db/repos/profileRepo'
import {
  addMeasurement,
  listMeasurements,
  softDeleteMeasurement,
} from '../db/repos/bodyMeasurementsRepo'
import { exportAll, importAll } from '../db/importExport'
import { parseBackup, serializeBackup } from '../domain/backup'
import { ageOn, formatDateRu, todayLocalDate } from '../domain/date'
import { parseDecimalInput } from '../domain/parse'
import { LEVEL_LABELS, SEX_LABELS } from '../domain/labels'
import { THEME_LABELS, applyTheme, getTheme, type ThemeChoice } from '../ui/theme'
import type { Level, Sex } from '../domain/types'
import Page from '../components/Page'
import Button from '../ui/Button'
import Field from '../ui/Field'
import SyncSettings from '../features/sync/SyncSettings'
import styles from './ProfileScreen.module.css'

interface EditForm {
  name: string
  sex: Sex
  birthDate: string
  heightCm: string
  level: Level
}

export default function ProfileScreen() {
  const profile = useLiveQuery(() => db.profile.toCollection().first(), [])
  const measurements = useLiveQuery(() => listMeasurements(), [])

  const [theme, setTheme] = useState<ThemeChoice>(getTheme)
  const changeTheme = (choice: ThemeChoice) => {
    applyTheme(choice)
    setTheme(choice)
  }
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [showWeight, setShowWeight] = useState(false)
  const [weightValue, setWeightValue] = useState('')
  const [weightDate, setWeightDate] = useState(todayLocalDate())
  const [message, setMessage] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  if (!profile) {
    return (
      <Page title="Профиль">
        <p className={styles.muted}>Профиль не найден.</p>
      </Page>
    )
  }

  const currentWeight = measurements?.[0]?.weightKg
  const age = ageOn(profile.birthDate)

  function startEdit() {
    setEditForm({
      name: profile!.name,
      sex: profile!.sex,
      birthDate: profile!.birthDate,
      heightCm: String(profile!.heightCm),
      level: profile!.level,
    })
    setEditing(true)
    setMessage(null)
  }

  async function saveEdit() {
    if (!editForm) return
    const height = parseDecimalInput(editForm.heightCm)
    if (height == null || height < 100 || height > 250) {
      setMessage('Рост — число в см, например 180')
      return
    }
    if (!editForm.name.trim()) {
      setMessage('Введите имя')
      return
    }
    await upsertProfile({
      name: editForm.name.trim(),
      sex: editForm.sex,
      birthDate: editForm.birthDate,
      heightCm: height,
      level: editForm.level,
    })
    setEditing(false)
    setMessage('Сохранено')
  }

  async function saveWeight() {
    const weight = parseDecimalInput(weightValue)
    if (weight == null || weight < 30 || weight > 400) {
      setMessage('Вес — число в кг, например 80')
      return
    }
    await addMeasurement({ weightKg: weight, date: weightDate })
    setWeightValue('')
    setWeightDate(todayLocalDate())
    setShowWeight(false)
    setMessage('Вес записан')
  }

  async function handleExport() {
    const backup = await exportAll()
    const blob = new Blob([serializeBackup(backup)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sport-backup-${todayLocalDate()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  async function handleImport(file: File) {
    try {
      const text = await file.text()
      const backup = parseBackup(JSON.parse(text))
      const measurementsCount = backup.bodyMeasurements.length
      const ok = window.confirm(
        `Импортировать данные?\nПрофиль: ${backup.profile ? 'есть' : 'нет'}\nЗаписей веса: ${measurementsCount}\n\nДанные сольются с текущими.`,
      )
      if (!ok) return
      await importAll(backup)
      setMessage('Данные импортированы')
    } catch {
      setMessage('Не удалось импортировать файл')
    }
  }

  async function handleClear() {
    const ok = window.confirm(
      'Удалить все данные на этом устройстве? Репозиторий это не затронет. Действие необратимо.',
    )
    if (!ok) return
    await db.delete()
    window.location.reload()
  }

  return (
    <Page title="Профиль">
      {message && <p className={styles.message}>{message}</p>}

      <section className={styles.card}>
        <h2 className={styles.name}>{profile.name}</h2>
        <p className={styles.muted}>
          {SEX_LABELS[profile.sex]} · {age} лет · {LEVEL_LABELS[profile.level]}
        </p>
        <p className={styles.bigValue}>{currentWeight != null ? `${currentWeight} кг` : 'вес не указан'}</p>
        <p className={styles.muted}>Рост {profile.heightCm} см · Дата рождения {formatDateRu(profile.birthDate)}</p>
        <Button variant="secondary" full onClick={startEdit}>
          Редактировать данные
        </Button>
      </section>

      <section className={styles.card}>
        <h3 className={styles.sectionTitle}>Оформление</h3>
        <div className={styles.segmented} role="radiogroup" aria-label="Тема">
          {(Object.keys(THEME_LABELS) as ThemeChoice[]).map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={theme === choice}
              className={theme === choice ? `${styles.segment} ${styles.segmentOn}` : styles.segment}
              onClick={() => changeTheme(choice)}
            >
              {THEME_LABELS[choice]}
            </button>
          ))}
        </div>
      </section>

      {editing && editForm && (
        <section className={styles.card}>
          <Field label="Имя">
            <input
              className="formControl"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            />
          </Field>
          <Field label="Пол">
            <select
              className="formControl"
              value={editForm.sex}
              onChange={(e) => setEditForm({ ...editForm, sex: e.target.value as Sex })}
            >
              <option value="male">Мужской</option>
              <option value="female">Женский</option>
            </select>
          </Field>
          <Field label="Дата рождения">
            <input
              type="date"
              className="formControl"
              value={editForm.birthDate}
              onChange={(e) => setEditForm({ ...editForm, birthDate: e.target.value })}
            />
          </Field>
          <Field label="Рост, см">
            <input
              inputMode="numeric"
              className="formControl"
              value={editForm.heightCm}
              onChange={(e) => setEditForm({ ...editForm, heightCm: e.target.value })}
            />
          </Field>
          <Field label="Уровень">
            <select
              className="formControl"
              value={editForm.level}
              onChange={(e) => setEditForm({ ...editForm, level: e.target.value as Level })}
            >
              {(Object.keys(LEVEL_LABELS) as Level[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
          </Field>
          <div className={styles.row}>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Отмена
            </Button>
            <Button onClick={() => void saveEdit()}>Сохранить</Button>
          </div>
        </section>
      )}

      <section className={styles.card}>
        <h3 className={styles.sectionTitle}>Вес</h3>
        {!showWeight ? (
          <Button full variant="secondary" onClick={() => setShowWeight(true)}>
            Записать вес
          </Button>
        ) : (
          <div>
            <Field label="Вес, кг">
              <input
                inputMode="decimal"
                className="formControl"
                value={weightValue}
                onChange={(e) => setWeightValue(e.target.value)}
                placeholder="80"
                autoFocus
              />
            </Field>
            <Field label="Дата">
              <input
                type="date"
                className="formControl"
                value={weightDate}
                onChange={(e) => setWeightDate(e.target.value)}
              />
            </Field>
            <div className={styles.row}>
              <Button variant="secondary" onClick={() => setShowWeight(false)}>
                Отмена
              </Button>
              <Button onClick={() => void saveWeight()}>Сохранить</Button>
            </div>
          </div>
        )}

        <ul className={styles.list}>
          {(measurements ?? []).map((m) => (
            <li key={m.id} className={styles.listItem}>
              <span>{formatDateRu(m.date)}</span>
              <span className={styles.listWeight}>{m.weightKg != null ? `${m.weightKg} кг` : '—'}</span>
              <button
                type="button"
                className={styles.listDelete}
                aria-label="Удалить запись"
                onClick={() => void softDeleteMeasurement(m.id)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.card}>
        <h3 className={styles.sectionTitle}>Данные</h3>
        <div className={styles.actionsColumn}>
          <Button variant="secondary" full onClick={() => void handleExport()}>
            Экспорт в JSON
          </Button>
          <Button variant="secondary" full onClick={() => importRef.current?.click()}>
            Импорт из JSON
          </Button>
          <Button variant="danger" full onClick={() => void handleClear()}>
            Стереть данные на этом устройстве
          </Button>
        </div>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImport(file)
            e.target.value = ''
          }}
        />
      </section>

      <section className={styles.card}>
        <h3 className={styles.sectionTitle}>Синхронизация</h3>
        <SyncSettings />
      </section>
    </Page>
  )
}
