// Пути файлов в репозитории данных (03, п. 3).
export const PROFILE_PATH = 'profile.json'
export const BODY_MEASUREMENTS_PATH = 'body/measurements.json'
export const CUSTOM_EXERCISES_PATH = 'exercises/custom.json'

// Каждая своя программа — отдельный файл (03, п. 3).
export function programPath(programId: string): string {
  return `programs/${programId}.json`
}
