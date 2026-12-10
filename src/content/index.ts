import muscleGroupsJson from './muscle-groups.json'
import exercisesJson from './exercises.json'
import programsJson from './programs.json'
import type { BuiltinExercise, BuiltinProgram, MuscleGroup } from '../domain/types'

// Типизированный доступ к встроенным справочникам (JSON-схема шире, чем типы).
export const muscleGroups: MuscleGroup[] = muscleGroupsJson.muscleGroups as unknown as MuscleGroup[]

export const builtinExercises: BuiltinExercise[] = exercisesJson.exercises as unknown as BuiltinExercise[]

export const builtinPrograms: BuiltinProgram[] = programsJson.programs as unknown as BuiltinProgram[]
