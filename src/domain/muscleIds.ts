// Переименованные/объединённые группы мышц: старый id → актуальный.
// Нужен для своих упражнений, созданных до объединения (в т.ч. пришедших из синхронизации).
export const MUSCLE_ID_ALIASES: Record<string, string> = {
  upper_back: 'lats', // «Середина спины» объединена с «Широчайшими»
}

export function normalizeMuscleIds(ids: string[]): string[] {
  return [...new Set(ids.map((id) => MUSCLE_ID_ALIASES[id] ?? id))]
}

export function normalizeExerciseMuscles<
  T extends { primaryMuscles: string[]; secondaryMuscles: string[] },
>(e: T): T {
  const primary = normalizeMuscleIds(e.primaryMuscles)
  const secondary = normalizeMuscleIds(e.secondaryMuscles).filter((id) => !primary.includes(id))
  const same =
    primary.length === e.primaryMuscles.length &&
    primary.every((id, i) => id === e.primaryMuscles[i]) &&
    secondary.length === e.secondaryMuscles.length &&
    secondary.every((id, i) => id === e.secondaryMuscles[i])
  return same ? e : { ...e, primaryMuscles: primary, secondaryMuscles: secondary }
}
