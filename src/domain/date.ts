// Локальная дата дня: "YYYY-MM-DD" по локальному времени пользователя (НЕ UTC).

export function toLocalDateString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayLocalDate(): string {
  return toLocalDateString(new Date())
}

export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

// "YYYY-MM-DD" → "ДД.ММ.ГГГГ" для показа в интерфейсе (хранение не меняется).
export function formatDateRu(dateStr: string): string {
  const [y, m, d] = dateStr.split('-')
  return `${d}.${m}.${y}`
}

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

// "YYYY-MM-DD" → «12 дек» (год — только если не текущий: «12 дек 2025»).
export function formatDateShortRu(dateStr: string, today = todayLocalDate()): string {
  const [y, m, d] = dateStr.split('-')
  const base = `${Number(d)} ${MONTHS_SHORT[Number(m) - 1] ?? m}`
  return y === today.slice(0, 4) ? base : `${base} ${y}`
}

// Полных лет на дату atDate (по умолчанию — сегодня, по локальному времени).
export function ageOn(birthDate: string, atDate?: string): number {
  const birth = parseLocalDate(birthDate)
  const at = atDate ? parseLocalDate(atDate) : parseLocalDate(todayLocalDate())
  let age = at.getFullYear() - birth.getFullYear()
  const monthDiff = at.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && at.getDate() < birth.getDate())) age -= 1
  return age
}

export const MIN_AGE = 10
export const MAX_AGE = 100

// Проверка разумного диапазона (10–100 лет) — требование 01, п. 3.1.
export function isReasonableBirthDate(birthDate: string, today?: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false
  const age = ageOn(birthDate, today)
  return Number.isFinite(age) && age >= MIN_AGE && age <= MAX_AGE
}

// Сдвиг даты "YYYY-MM-DD" на n дней (локальный календарь, без UTC-сдвигов).
export function addDays(dateStr: string, n: number): string {
  const d = parseLocalDate(dateStr)
  d.setDate(d.getDate() + n)
  return toLocalDateString(d)
}
