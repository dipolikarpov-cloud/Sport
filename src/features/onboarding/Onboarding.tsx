import { useRef, useState } from 'react'
import { db } from '../../db/db'
import { upsertProfile } from '../../db/repos/profileRepo'
import { addMeasurement } from '../../db/repos/bodyMeasurementsRepo'
import { importAll } from '../../db/importExport'
import { parseBackup } from '../../domain/backup'
import { isReasonableBirthDate, todayLocalDate } from '../../domain/date'
import { parseDecimalInput } from '../../domain/parse'
import { LEVEL_LABELS, SEX_LABELS } from '../../domain/labels'
import { saveSyncConfig } from '../../sync/secrets'
import { pullOnly } from '../../sync/controller'
import type { Level, Sex } from '../../domain/types'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import styles from './Onboarding.module.css'

interface FormState {
  name: string
  sex: Sex | null
  birthDate: string
  heightCm: string
  weightKg: string
  level: Level
}

const DATA_STEPS = 5

function validateStep(step: number, f: FormState): string | null {
  switch (step) {
    case 1:
      return f.name.trim() ? null : 'Введите имя'
    case 2:
      return f.sex ? null : 'Выберите пол'
    case 3:
      if (!f.birthDate) return 'Укажите дату рождения'
      if (!isReasonableBirthDate(f.birthDate)) return 'Возраст должен быть от 10 до 100 лет'
      return null
    case 4: {
      const height = parseDecimalInput(f.heightCm)
      const weight = parseDecimalInput(f.weightKg)
      if (height == null || height < 100 || height > 250) return 'Рост — число в см, например 180'
      if (weight == null || weight < 30 || weight > 400) return 'Вес — число в кг, например 80'
      return null
    }
    default:
      return null
  }
}

export default function Onboarding() {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<FormState>({
    name: '',
    sex: null,
    birthDate: '',
    heightCm: '',
    weightKg: '',
    level: 'beginner',
  })
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const [restoring, setRestoring] = useState(false)
  const [syncToken, setSyncToken] = useState('')
  const [syncOwner, setSyncOwner] = useState('')
  const [syncRepo, setSyncRepo] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleRestore() {
    if (!syncToken.trim() || !syncOwner.trim() || !syncRepo.trim()) {
      setError('Введите токен, владельца и имя репозитория')
      return
    }
    setError(null)
    setSyncBusy(true)
    try {
      await saveSyncConfig({ token: syncToken.trim(), owner: syncOwner, repo: syncRepo, branch: 'main' })
      const ok = await pullOnly()
      if (!ok) {
        setError('Не удалось восстановить данные. Проверьте токен и имя репозитория.')
      } else if ((await db.profile.toCollection().first()) == null) {
        setError('В репозитории нет данных (нет profile.json).')
      }
      // при успехе профиль появится — онбординг сам сменится на вкладки
    } finally {
      setSyncBusy(false)
    }
  }

  async function finish() {
    const height = parseDecimalInput(form.heightCm)
    const weight = parseDecimalInput(form.weightKg)
    if (height == null || weight == null || !form.sex) return
    try {
      await upsertProfile({
        name: form.name.trim(),
        sex: form.sex,
        birthDate: form.birthDate,
        heightCm: height,
        level: form.level,
      })
      await addMeasurement({ weightKg: weight, date: todayLocalDate() })
    } catch {
      setError('Не удалось сохранить данные. Попробуйте ещё раз.')
    }
  }

  function next() {
    setError(null)
    const err = validateStep(step, form)
    if (err) {
      setError(err)
      return
    }
    if (step === DATA_STEPS) {
      void finish()
      return
    }
    setStep((s) => s + 1)
  }

  function back() {
    setError(null)
    setStep((s) => Math.max(0, s - 1))
  }

  async function handleImportFile(file: File) {
    try {
      const text = await file.text()
      const backup = parseBackup(JSON.parse(text))
      await importAll(backup)
    } catch {
      setError('Не удалось импортировать файл. Проверьте, что это резервная копия «Спорт».')
    }
  }

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <span className={styles.brand}>Спорт</span>
        {step > 0 && <span className={styles.step}>Шаг {step} из {DATA_STEPS}</span>}
      </header>

      <div className={styles.body}>
        {step === 0 && (
          <div className={styles.welcome}>
            {restoring ? (
              <>
                <h1 className={styles.title}>Восстановить из репозитория</h1>
                <p className={styles.subtitle}>
                  Введите токен и адрес репозитория данных — приложение скачает и восстановит ваши данные.
                </p>
                <Field label="Токен">
                  <input
                    type="password"
                    className="formControl"
                    value={syncToken}
                    onChange={(e) => setSyncToken(e.target.value)}
                    placeholder="github_pat_…"
                    autoComplete="off"
                    autoFocus
                  />
                </Field>
                <Field label="Владелец">
                  <input
                    className="formControl"
                    value={syncOwner}
                    onChange={(e) => setSyncOwner(e.target.value)}
                    placeholder="dipolikarpov-cloud"
                  />
                </Field>
                <Field label="Репозиторий">
                  <input
                    className="formControl"
                    value={syncRepo}
                    onChange={(e) => setSyncRepo(e.target.value)}
                    placeholder="Sport-Data"
                  />
                </Field>
                <Button full onClick={() => void handleRestore()} disabled={syncBusy}>
                  Восстановить
                </Button>
                <Button full variant="secondary" onClick={() => setRestoring(false)}>
                  Назад
                </Button>
              </>
            ) : (
              <>
                <h1 className={styles.title}>Добро пожаловать</h1>
                <p className={styles.subtitle}>
                  Личный дневник тренировок и питания. Начнём с пары вопросов.
                </p>
                <Button full onClick={() => setStep(1)}>Начать</Button>
                <Button full variant="secondary" onClick={() => fileRef.current?.click()}>
                  Импортировать из файла
                </Button>
                <Button full variant="secondary" onClick={() => setRestoring(true)}>
                  Восстановить из репозитория
                </Button>
              </>
            )}
          </div>
        )}

        {step === 1 && (
          <>
            <h2 className={styles.title}>Как вас зовут?</h2>
            <Field label="Имя">
              <input
                className="formControl"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder="Ваше имя"
                autoFocus
              />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className={styles.title}>Ваш пол</h2>
            <div className={styles.options}>
              {(['male', 'female'] as Sex[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`${styles.option} ${form.sex === s ? styles.optionActive : ''}`}
                  onClick={() => setField('sex', s)}
                >
                  {SEX_LABELS[s]}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className={styles.title}>Дата рождения</h2>
            <p className={styles.subtitle}>Нужна, чтобы считать возраст и норму калорий.</p>
            <Field label="Дата рождения">
              <input
                type="date"
                className="formControl"
                value={form.birthDate}
                onChange={(e) => setField('birthDate', e.target.value)}
              />
            </Field>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className={styles.title}>Рост и вес</h2>
            <Field label="Рост, см">
              <input
                inputMode="numeric"
                className="formControl"
                value={form.heightCm}
                onChange={(e) => setField('heightCm', e.target.value)}
                placeholder="180"
              />
            </Field>
            <Field label="Вес, кг">
              <input
                inputMode="decimal"
                className="formControl"
                value={form.weightKg}
                onChange={(e) => setField('weightKg', e.target.value)}
                placeholder="80"
              />
            </Field>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className={styles.title}>Уровень подготовки</h2>
            <p className={styles.subtitle}>Можно поменять позже в профиле.</p>
            <div className={styles.options}>
              {(Object.keys(LEVEL_LABELS) as Level[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`${styles.option} ${form.level === l ? styles.optionActive : ''}`}
                  onClick={() => setField('level', l)}
                >
                  {LEVEL_LABELS[l]}
                </button>
              ))}
            </div>
          </>
        )}

        {error && <p className={styles.error}>{error}</p>}
      </div>

      {step > 0 && (
        <div className={styles.actions}>
          <Button variant="secondary" onClick={back}>Назад</Button>
          <Button onClick={next}>{step === DATA_STEPS ? 'Готово' : 'Далее'}</Button>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void handleImportFile(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}
