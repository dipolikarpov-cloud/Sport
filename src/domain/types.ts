// Все сущности данных по 03-Модель-данных.md.

export interface BaseRecord {
  id: string // crypto.randomUUID(), никогда не меняется
  createdAt: string // ISO 8601 с часовым поясом
  updatedAt: string // обновляется при каждом изменении
  deletedAt?: string // «мягкое» удаление (tombstone)
  deviceId: string // какое устройство последним меняло запись
}

export type Sex = 'male' | 'female'
export type Level = 'beginner' | 'intermediate' | 'advanced' | 'pro'

export interface Profile extends BaseRecord {
  name: string
  sex: Sex
  birthDate: string // "YYYY-MM-DD", обязательна
  heightCm: number
  level: Level
  activeProgramId?: string
  meals?: MealSlot[] // приёмы пищи; нет поля = стандартные четыре
}

export interface BodyMeasurement extends BaseRecord {
  date: string // "YYYY-MM-DD"
  weightKg?: number
}

export interface MuscleGroup {
  id: string
  name: string
  view: ('front' | 'back')[]
  svgPathIds: string[]
  parentId?: string
}

export type ExerciseMetric = 'weight_reps' | 'bodyweight_reps' | 'time' | 'distance_time'
export type Equipment = 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'cable' | 'bodyweight' | string

export interface Exercise extends BaseRecord {
  source: 'builtin' | 'custom'
  name: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  metric: ExerciseMetric
  equipment?: Equipment
  description?: string
  mediaUrl?: string
  archived?: boolean
}

// Встроенное упражнение из src/content/exercises.json — без полей BaseRecord.
export interface BuiltinExercise {
  id: string
  source: 'builtin'
  name: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  metric: ExerciseMetric
  equipment?: Equipment
  description?: string
  mediaUrl?: string
  archived?: boolean
}

// Разминочный подход в плане: отдых после него.
export interface ProgramWarmup {
  restSec: number
}

// Интервальный режим: раунды «работа / отдых» (например, 30 с / 30 с × 10 = 10 мин).
export interface IntervalPlan {
  workSec: number
  restSec: number
  rounds: number
}

export interface ProgramExercise {
  id: string
  exerciseId: string
  warmups?: ProgramWarmup[] // разминочные подходы перед рабочими
  sets: number // рабочие подходы
  repsMin: number
  repsMax: number
  restSec: number
  targetWeightKg?: number
  durationSec?: number
  interval?: IntervalPlan // есть = упражнение интервальное (подходы не используются)
  note?: string
}

export interface ProgramDay {
  id: string
  name: string
  exercises: ProgramExercise[]
}

export interface Program extends BaseRecord {
  source: 'builtin' | 'custom'
  basedOnProgramId?: string
  name: string
  description?: string
  days: ProgramDay[]
  archived?: boolean
}

// Встроенная программа из src/content/programs.json — без полей BaseRecord.
export interface BuiltinProgram {
  id: string
  source: 'builtin'
  name: string
  description?: string
  days: ProgramDay[]
}

export interface PerformedSet {
  id: string
  index: number
  weightKg?: number
  reps?: number
  durationSec?: number
  restSecActual?: number
  completedAt?: string // нет = подход ещё не выполнен (черновик/плановая строка)
  isExtra: boolean // добавлен сверх плана («+ Подход») — в подсказки следующих тренировок не идёт
  isWarmup?: boolean
  setNo?: number // номер основного подхода (рабочего или разминочного) по плану; у дополнительных нет
  restSecPlanned?: number // отдых после этого подхода по программе
  rpe?: number
}

// Быстрые метки «на следующий раз». up/keep/down взаимоисключающие, technique — отдельно.
export type ExerciseTag = 'up' | 'keep' | 'down' | 'technique'

export interface SessionExercise {
  id: string
  exerciseId: string
  exerciseNameSnapshot: string
  plan?: {
    warmupSets?: number
    sets: number
    repsMin: number
    repsMax: number
    restSec: number
    targetWeightKg?: number
  }
  interval?: IntervalPlan // есть = интервальное: sets — раунды, durationSec — время работы
  sets: PerformedSet[]
  skipped?: boolean
  replacedExerciseId?: string
  note?: string // заметка себе к упражнению — видна на следующей тренировке
  tags?: ExerciseTag[]
}

export interface WorkoutSession extends BaseRecord {
  date: string
  startedAt: string
  finishedAt?: string
  programId?: string
  programDayId?: string
  programNameSnapshot?: string
  dayNameSnapshot?: string
  exerciseIds: string[] // денормализовано для мульти-индекса Dexie (*exerciseIds)
  exercises: SessionExercise[]
  note?: string
}

export type NutritionMode = 'cut' | 'maintain' | 'bulk'

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'high' | 'very_high'
// Приём пищи: id приёма из настроек (стандартные — breakfast, lunch, dinner, snack; свои — meal-…).
export type Meal = string

export interface MealSlot {
  id: string
  name: string
}

export interface NutritionGoal extends BaseRecord {
  effectiveFrom: string
  mode: NutritionMode
  activityLevel: ActivityLevel
  maintenanceKcalManual?: number
  targetKcal: number
  proteinG: number
  fatG: number
  carbsG: number
  method: 'manual_maintenance' | 'formula'
  basedOnWeightKg?: number // вес, по которому посчитана норма (для баннера «пересчитать»)
}

export interface FoodEntry extends BaseRecord {
  date: string
  meal: Meal
  name: string
  grams?: number
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  foodId?: string
  source: 'manual' | 'my_food' | 'photo' | 'copy'
  photoMeta?: { model: string; confidence?: number }
}

export interface MyFood extends BaseRecord {
  name: string
  per100g: { kcal: number; proteinG: number; fatG: number; carbsG: number }
  defaultGrams?: number
  barcode?: string
}

// Настройки (не секретные): таблица key → value. Форма уточнится на этапах 4+.
export interface Settings {
  key: string
  value: unknown
}
