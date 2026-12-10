import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addEntry, softDeleteEntry, updateEntry } from '../../db/repos/foodEntriesRepo'
import { listMyFoods, saveMyFood } from '../../db/repos/myFoodsRepo'
import { parseDecimalInput } from '../../domain/parse'
import { macrosMismatch, per100gFromTotal, scaleFood } from '../../domain/nutrition'
import type { FoodEntry, Meal, MyFood } from '../../domain/types'
import Button from '../../ui/Button'
import Field from '../../ui/Field'
import Sheet from './Sheet'
import styles from './EntrySheet.module.css'

interface EntrySheetProps {
  date: string
  meal: Meal
  mealName: string
  entry?: FoodEntry // передан — режим редактирования
  onClose: () => void
}

type Step = 'pick' | 'portion' | 'manual'

export default function EntrySheet({ date, meal, mealName, entry, onClose }: EntrySheetProps) {
  const [step, setStep] = useState<Step>(entry ? 'manual' : 'pick')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<MyFood | null>(null)
  const [portion, setPortion] = useState('')
  const foods = useLiveQuery(() => listMyFoods(query), [query])

  const title = `${mealName}${entry ? ' · правка' : ''}`

  return (
    <Sheet title={title} onClose={onClose}>
      {step === 'pick' && (
        <div>
          <Field label="Поиск в «Моих продуктах»" htmlFor="food-search">
            <input
              id="food-search"
              className="formControl"
              type="search"
              value={query}
              placeholder="Название"
              onChange={(e) => setQuery(e.target.value)}
            />
          </Field>
          {foods && foods.length === 0 && (
            <p className={styles.muted}>
              {query ? 'Ничего не найдено.' : 'В «Моих продуктах» пока пусто.'}
            </p>
          )}
          <ul className={styles.list}>
            {foods?.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className={styles.foodRow}
                  onClick={() => {
                    setChosen(f)
                    setPortion(String(f.defaultGrams ?? 100))
                    setStep('portion')
                  }}
                >
                  <span>{f.name}</span>
                  <span className={styles.muted}>{Math.round(f.per100g.kcal)} ккал / 100 г</span>
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button variant="secondary" full onClick={() => setStep('manual')}>
              Ввести вручную
            </Button>
            <Button variant="secondary" full disabled title="Скоро">
              Фото · скоро
            </Button>
          </div>
        </div>
      )}

      {step === 'portion' && chosen && (
        <PortionForm
          food={chosen}
          date={date}
          meal={meal}
          portion={portion}
          onPortion={setPortion}
          onBack={() => setStep('pick')}
          onSaved={onClose}
        />
      )}

      {step === 'manual' && (
        <ManualForm date={date} meal={meal} entry={entry} onSaved={onClose} onDeleted={onClose} />
      )}
    </Sheet>
  )
}

function PortionForm({
  food,
  date,
  meal,
  portion,
  onPortion,
  onBack,
  onSaved,
}: {
  food: MyFood
  date: string
  meal: Meal
  portion: string
  onPortion: (v: string) => void
  onBack: () => void
  onSaved: () => void
}) {
  const grams = parseDecimalInput(portion)
  const valid = grams !== null && grams > 0
  const scaled = valid ? scaleFood(food.per100g, grams) : null

  async function save() {
    if (!scaled || !valid) return
    await addEntry({
      date,
      meal,
      name: food.name,
      grams,
      kcal: scaled.kcal,
      proteinG: scaled.proteinG,
      fatG: scaled.fatG,
      carbsG: scaled.carbsG,
      foodId: food.id,
      source: 'my_food',
    })
    onSaved()
  }

  return (
    <div>
      <p className={styles.foodName}>{food.name}</p>
      <Field
        label="Граммы"
        htmlFor="portion"
        error={!valid && portion ? 'Введите граммы больше нуля' : undefined}
      >
        <input
          id="portion"
          className="formControl"
          inputMode="decimal"
          value={portion}
          onChange={(e) => onPortion(e.target.value)}
        />
      </Field>
      {scaled && (
        <p className={styles.preview}>
          {scaled.kcal} ккал · Б {scaled.proteinG} · Ж {scaled.fatG} · У {scaled.carbsG}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" full onClick={onBack}>
          Назад
        </Button>
        <Button full onClick={save} disabled={!valid}>
          Добавить
        </Button>
      </div>
    </div>
  )
}

function ManualForm({
  date,
  meal,
  entry,
  onSaved,
  onDeleted,
}: {
  date: string
  meal: Meal
  entry?: FoodEntry
  onSaved: () => void
  onDeleted: () => void
}) {
  const [name, setName] = useState(entry?.name ?? '')
  const [grams, setGrams] = useState(entry?.grams ? String(entry.grams) : '')
  const [kcal, setKcal] = useState(entry ? String(entry.kcal) : '')
  const [protein, setProtein] = useState(entry ? String(entry.proteinG) : '')
  const [fat, setFat] = useState(entry ? String(entry.fatG) : '')
  const [carbs, setCarbs] = useState(entry ? String(entry.carbsG) : '')
  const [saveToFoods, setSaveToFoods] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const gramsNum = parseDecimalInput(grams)
  const hasGrams = gramsNum !== null && gramsNum > 0
  const kcalNum = parseDecimalInput(kcal)
  const p = parseDecimalInput(protein) ?? 0
  const f = parseDecimalInput(fat) ?? 0
  const c = parseDecimalInput(carbs) ?? 0
  const mismatch = kcalNum !== null && macrosMismatch(kcalNum, p, f, c)

  async function save() {
    setError(null)
    if (!name.trim()) return setError('Введите название.')
    if (kcalNum === null || kcalNum < 0) return setError('Введите калории (число, 0 и больше).')
    if (grams.trim() && !hasGrams) return setError('Граммы должны быть больше нуля или пустыми.')
    const values = {
      name: name.trim(),
      kcal: Math.round(kcalNum),
      proteinG: p,
      fatG: f,
      carbsG: c,
      grams: hasGrams ? gramsNum! : undefined,
    }

    if (entry) {
      await updateEntry(entry.id, { ...values, source: entry.source })
    } else {
      await addEntry({ date, meal, ...values, source: 'manual' })
    }
    if (saveToFoods && hasGrams) {
      await saveMyFood({
        name: values.name,
        per100g: per100gFromTotal(
          { kcal: values.kcal, proteinG: p, fatG: f, carbsG: c },
          gramsNum!,
        ),
        defaultGrams: gramsNum!,
      })
    }
    onSaved()
  }

  async function remove() {
    if (!entry) return
    if (!window.confirm('Удалить запись из дневника?')) return
    await softDeleteEntry(entry.id)
    onDeleted()
  }

  return (
    <div>
      <Field label="Название" htmlFor="m-name">
        <input
          id="m-name"
          className="formControl"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field
        label="Граммы (необязательно)"
        htmlFor="m-grams"
        hint="Нужны, если хотите сохранить продукт в «Мои продукты»"
      >
        <input
          id="m-grams"
          className="formControl"
          inputMode="decimal"
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
        />
      </Field>
      <Field label="Калории, ккал" htmlFor="m-kcal">
        <input
          id="m-kcal"
          className="formControl"
          inputMode="decimal"
          value={kcal}
          onChange={(e) => setKcal(e.target.value)}
        />
      </Field>
      <div className={styles.row}>
        <Field label="Белок, г" htmlFor="m-p">
          <input
            id="m-p"
            className="formControl"
            inputMode="decimal"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
          />
        </Field>
        <Field label="Жиры, г" htmlFor="m-f">
          <input
            id="m-f"
            className="formControl"
            inputMode="decimal"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
          />
        </Field>
        <Field label="Углеводы, г" htmlFor="m-c">
          <input
            id="m-c"
            className="formControl"
            inputMode="decimal"
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
          />
        </Field>
      </div>
      {mismatch && (
        <p className={styles.warn}>
          Калории не сходятся с Б/Ж/У больше чем на 20 %. Можно сохранить.
        </p>
      )}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={saveToFoods && hasGrams}
          disabled={!hasGrams}
          onChange={(e) => setSaveToFoods(e.target.checked)}
        />
        Сохранить в «Мои продукты» (пересчитать на 100 г)
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.actions}>
        {entry && (
          <Button variant="danger" full onClick={remove}>
            Удалить
          </Button>
        )}
        <Button full onClick={save}>
          {entry ? 'Сохранить' : 'Добавить'}
        </Button>
      </div>
    </div>
  )
}
