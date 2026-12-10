import type { BaseRecord } from './types'

// Правила слияния 05, п. 5.3: по id; побеждает большее updatedAt;
// при равенстве — лексикографически больший deviceId (детерминированно).
export function pickNewer<T extends BaseRecord>(a: T, b: T): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  return a.deviceId > b.deviceId ? a : b
}

// Результат детерминирован и не зависит от порядка аргументов (сортировка по id).
export function mergeRecords<T extends BaseRecord>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>()
  for (const record of a) map.set(record.id, record)
  for (const record of b) {
    const existing = map.get(record.id)
    map.set(record.id, existing ? pickNewer(existing, record) : record)
  }
  return [...map.values()].sort((x, y) => x.id.localeCompare(y.id))
}
