// Принимает и запятую, и точку (iOS-раскладка; см. 09, п. A8).
export function parseDecimalInput(value: string): number | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const normalized = trimmed.replace(',', '.')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}
