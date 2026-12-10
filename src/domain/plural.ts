// Русское склонение по числу: 1 день, 2–4 дня, 5+ дней, 11–14 дней, 21 день.
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(n))
  const mod10 = abs % 10
  const mod100 = abs % 100
  if (mod100 >= 11 && mod100 <= 14) return many
  if (mod10 === 1) return one
  if (mod10 >= 2 && mod10 <= 4) return few
  return many
}

// Число со словом: countRu(2, 'день', 'дня', 'дней') → «2 дня».
export function countRu(n: number, one: string, few: string, many: string): string {
  return `${n} ${pluralRu(n, one, few, many)}`
}

export const daysRu = (n: number) => countRu(n, 'день', 'дня', 'дней')
