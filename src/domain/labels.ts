import type { ActivityLevel, ExerciseTag, Level, NutritionMode, Sex } from './types'

export const SEX_LABELS: Record<Sex, string> = {
  male: 'Мужской',
  female: 'Женский',
}

export const LEVEL_LABELS: Record<Level, string> = {
  beginner: 'Начинающий',
  intermediate: 'Средний',
  advanced: 'Продвинутый',
  pro: 'Профессиональный',
}

export const MODE_LABELS: Record<NutritionMode, string> = {
  cut: 'Сушка',
  maintain: 'Поддержание',
  bulk: 'Набор',
}

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Сидячий образ жизни',
  light: 'Лёгкая активность',
  moderate: 'Средняя',
  high: 'Высокая',
  very_high: 'Очень высокая',
}

export const EXERCISE_TAG_LABELS: Record<ExerciseTag, string> = {
  up: 'Повысить',
  keep: 'Оставить',
  down: 'Снизить',
  technique: 'Техника',
}

export const EXERCISE_TAG_ORDER: ExerciseTag[] = ['up', 'keep', 'down', 'technique']
