import type { Level, Sex } from './types'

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
