import type { BuiltinExercise, Exercise, MuscleGroup } from './types'

export type CatalogExercise = BuiltinExercise | Exercise

// Общий каталог упражнений: встроенные + свои, без архивных, по имени.
export function combineExercises(builtin: BuiltinExercise[], custom: Exercise[]): CatalogExercise[] {
  const all: CatalogExercise[] = [
    ...builtin.filter((e) => !e.archived),
    ...custom.filter((e) => !e.archived),
  ]
  return all.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export function exercisesForGroup(list: CatalogExercise[], groupId: string): CatalogExercise[] {
  return list.filter(
    (e) => e.primaryMuscles.includes(groupId) || e.secondaryMuscles.includes(groupId),
  )
}

export function groupName(groups: MuscleGroup[], id: string): string {
  return groups.find((g) => g.id === id)?.name ?? id
}

export function exerciseName(list: CatalogExercise[], id: string): string {
  return list.find((e) => e.id === id)?.name ?? id
}
