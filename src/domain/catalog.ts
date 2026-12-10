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

// Категории каталога по оборудованию.
export type ExerciseCategory = 'bodyweight' | 'free' | 'kettlebell' | 'machines' | 'other'

export const CATEGORY_ORDER: ExerciseCategory[] = ['bodyweight', 'free', 'kettlebell', 'machines', 'other']

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  bodyweight: 'Собственный вес',
  free: 'Свободный вес',
  kettlebell: 'Гиря',
  machines: 'Тренажёры',
  other: 'Другое',
}

export const MACHINES_NOTE =
  'Тренажёры везде разные, унифицировать сложно, поэтому здесь только типовые: блоки, кроссовер, платформа. Свои тренажёры добавьте сами.'

export function exerciseCategory(e: { equipment?: string }): ExerciseCategory {
  switch (e.equipment) {
    case 'bodyweight':
      return 'bodyweight'
    case 'barbell':
    case 'dumbbell':
      return 'free'
    case 'kettlebell':
      return 'kettlebell'
    case 'machine':
    case 'cable':
      return 'machines'
    default:
      return 'other'
  }
}

export function groupByCategory<T extends { equipment?: string }>(
  list: T[],
): { category: ExerciseCategory; items: T[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: list.filter((e) => exerciseCategory(e) === category),
  })).filter((g) => g.items.length > 0 || g.category === 'machines')
}
