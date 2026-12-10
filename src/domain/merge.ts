import type { BaseRecord } from './types'

// Правила слияния 05, п. 5.3: по id; побеждает реально более позднее updatedAt
// (Date.parse — учитывает часовые пояса, а не сравнивает строки);
// при равенстве момента времени — лексикографически больший deviceId (детерминированно).
export function pickNewer<T extends BaseRecord>(a: T, b: T): T {
  const ta = Date.parse(a.updatedAt)
  const tb = Date.parse(b.updatedAt)
  if (ta > tb) return a
  if (tb > ta) return b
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
