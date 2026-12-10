import { useState } from 'react'
import { muscleGroups } from '../../content'
import { createCustomExercise, updateCustomExercise } from '../../db/repos/customExercisesRepo'
import type { CustomExerciseInput } from '../../db/repos/customExercisesRepo'
import type { Equipment, Exercise, ExerciseMetric } from '../../domain/types'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import styles from './ExerciseEditor.module.css'

const METRIC_LABELS: Record<ExerciseMetric, string> = {
  weight_reps: 'Вес × повторы',
  bodyweight_reps: 'Свой вес × повторы',
  time: 'Время',
  distance_time: 'Дистанция + время',
}

const EQUIPMENT_OPTIONS: Equipment[] = ['bodyweight', 'barbell', 'dumbbell', 'kettlebell', 'machine', 'cable']
const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'Штанга',
  dumbbell: 'Гантели',
  kettlebell: 'Гиря',
  machine: 'Тренажёр',
  cable: 'Блок / кроссовер',
  bodyweight: 'Свой вес',
}

interface ExerciseEditorProps {
  initial?: Exercise
  onSaved: (exercise: Exercise) => void
  onClose: () => void
}

export default function ExerciseEditor({ initial, onSaved, onClose }: ExerciseEditorProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [primary, setPrimary] = useState<string[]>(initial?.primaryMuscles ?? [])
  const [secondary, setSecondary] = useState<string[]>(initial?.secondaryMuscles ?? [])
  const [metric, setMetric] = useState<ExerciseMetric>(initial?.metric ?? 'weight_reps')
  const [equipment, setEquipment] = useState<Equipment | ''>(initial?.equipment ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function toggle(list: string[], value: string, setList: (v: string[]) => void) {
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value])
  }

  async function save() {
    if (!name.trim()) {
      setError('Введите название')
      return
    }
    if (primary.length === 0) {
      setError('Выберите хотя бы одну основную мышцу')
      return
    }
    const input: CustomExerciseInput = {
      name,
      primaryMuscles: primary,
      secondaryMuscles: secondary,
      metric,
      equipment: equipment || undefined,
      description: description.trim() || undefined,
    }
    setBusy(true)
    try {
      const saved = initial
        ? await updateCustomExercise(initial.id, input)
        : await createCustomExercise(input)
      onSaved(saved)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.wrap}>
      <Field label="Название">
        <input
          className="formControl"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Жим лёжа"
          autoFocus
        />
      </Field>

      <Field label="Основные мышцы">
        <div className={styles.chips}>
          {muscleGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={primary.includes(g.id) ? `${styles.chip} ${styles.chipOn}` : styles.chip}
              onClick={() => toggle(primary, g.id, setPrimary)}
            >
              {g.name}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Вспомогательные мышцы">
        <div className={styles.chips}>
          {muscleGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={secondary.includes(g.id) ? `${styles.chip} ${styles.chipOn}` : styles.chip}
              onClick={() => toggle(secondary, g.id, setSecondary)}
            >
              {g.name}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Тип">
        <select className="formControl" value={metric} onChange={(e) => setMetric(e.target.value as ExerciseMetric)}>
          {(Object.keys(METRIC_LABELS) as ExerciseMetric[]).map((m) => (
            <option key={m} value={m}>
              {METRIC_LABELS[m]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Оборудование">
        <select className="formControl" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment | '')}>
          <option value="">Не указано</option>
          {EQUIPMENT_OPTIONS.map((eq) => (
            <option key={eq} value={eq}>
              {EQUIPMENT_LABELS[eq]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Описание">
        <textarea
          className="formControl"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Техника, подсказки"
        />
      </Field>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.row}>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Отмена
        </Button>
        <Button onClick={() => void save()} disabled={busy}>
          Сохранить
        </Button>
      </div>
    </div>
  )
}
