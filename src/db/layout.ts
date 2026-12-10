// Пути файлов в репозитории данных (03, п. 3).
export const PROFILE_PATH = 'profile.json'
export const BODY_MEASUREMENTS_PATH = 'body/measurements.json'
export const CUSTOM_EXERCISES_PATH = 'exercises/custom.json'

// Каждая своя программа — отдельный файл (03, п. 3).
export function programPath(programId: string): string {
  return `programs/${programId}.json`
}

// Тренировки раскладываются по месяцам по локальной дате (03, п. 3).
export function workoutPath(date: string): string {
  const [y, m] = date.split('-')
  return `workouts/${y}/${y}-${m}.json`
}

// Питание (03, п. 3): цели и «Мои продукты» — одним файлом; записи дня — по месяцам.
export const NUTRITION_GOALS_PATH = 'nutrition/goals.json'
export const NUTRITION_MY_FOODS_PATH = 'nutrition/my-foods.json'

export function foodEntriesPath(date: string): string {
  const [y, m] = date.split('-')
  return `nutrition/entries/${y}/${y}-${m}.json`
}
