import { z } from 'zod'

// ISO 8601 с часовым поясом (Z или ±hh:mm), миллисекунды необязательны.
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/)
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const base = {
  id: z.string().min(1),
  createdAt: iso,
  updatedAt: iso,
  deletedAt: iso.optional(),
  deviceId: z.string().min(1),
}

export const profileSchema = z.object({
  ...base,
  name: z.string().min(1),
  sex: z.enum(['male', 'female']),
  birthDate: dateStr,
  heightCm: z.number().positive(),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'pro']),
  activeProgramId: z.string().min(1).optional(),
  meals: z.array(z.object({ id: z.string().min(1), name: z.string().min(1).max(40) })).optional(),
})

export const bodyMeasurementSchema = z.object({
  ...base,
  date: dateStr,
  weightKg: z.number().positive().optional(),
})

export const muscleGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  view: z.array(z.enum(['front', 'back'])),
  svgPathIds: z.array(z.string()),
  parentId: z.string().optional(),
})

export const exerciseSchema = z.object({
  ...base,
  source: z.enum(['builtin', 'custom']),
  name: z.string().min(1),
  primaryMuscles: z.array(z.string()),
  secondaryMuscles: z.array(z.string()),
  metric: z.enum(['weight_reps', 'bodyweight_reps', 'time', 'distance_time']),
  equipment: z.string().optional(),
  description: z.string().optional(),
  mediaUrl: z.string().optional(),
  archived: z.boolean().optional(),
})

export const intervalPlanSchema = z.object({
  workSec: z.number().int().positive(),
  restSec: z.number().int().nonnegative(),
  rounds: z.number().int().positive(),
})

export const programExerciseSchema = z
  .object({
    id: z.string().min(1),
    exerciseId: z.string().min(1),
    warmups: z.array(z.object({ restSec: z.number().int().nonnegative() })).optional(),
    sets: z.number().int().nonnegative(),
    repsMin: z.number().int().nonnegative(),
    repsMax: z.number().int().nonnegative(),
    restSec: z.number().int().nonnegative(),
    targetWeightKg: z.number().positive().optional(),
    durationSec: z.number().int().nonnegative().optional(),
    interval: intervalPlanSchema.optional(),
    note: z.string().optional(),
  })
  .refine((e) => e.repsMin <= e.repsMax, {
    message: 'repsMin должен быть ≤ repsMax',
    path: ['repsMax'],
  })

export const programDaySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  exercises: z.array(programExerciseSchema),
})

export const programSchema = z.object({
  ...base,
  source: z.enum(['builtin', 'custom']),
  basedOnProgramId: z.string().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  days: z.array(programDaySchema),
  archived: z.boolean().optional(),
})

export const performedSetSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  weightKg: z.number().positive().optional(),
  reps: z.number().int().nonnegative().optional(),
  durationSec: z.number().int().nonnegative().optional(),
  restSecActual: z.number().int().nonnegative().optional(),
  completedAt: iso.optional(),
  isExtra: z.boolean(),
  isWarmup: z.boolean().optional(),
  setNo: z.number().int().positive().optional(),
  restSecPlanned: z.number().int().nonnegative().optional(),
  rpe: z.number().optional(),
})

export const sessionExerciseSchema = z.object({
  id: z.string().min(1),
  exerciseId: z.string().min(1),
  exerciseNameSnapshot: z.string(),
  plan: z
    .object({
      warmupSets: z.number().int().nonnegative().optional(),
      sets: z.number().int().nonnegative(),
      repsMin: z.number().int().nonnegative(),
      repsMax: z.number().int().nonnegative(),
      restSec: z.number().int().nonnegative(),
      targetWeightKg: z.number().positive().optional(),
    })
    .optional(),
  interval: intervalPlanSchema.optional(),
  sets: z.array(performedSetSchema),
  skipped: z.boolean().optional(),
  replacedExerciseId: z.string().optional(),
  note: z.string().optional(),
  tags: z.array(z.enum(['up', 'keep', 'down', 'technique'])).optional(),
})

export const workoutSessionSchema = z.object({
  ...base,
  date: dateStr,
  startedAt: iso,
  finishedAt: iso.optional(),
  programId: z.string().optional(),
  programDayId: z.string().optional(),
  programNameSnapshot: z.string().optional(),
  dayNameSnapshot: z.string().optional(),
  exerciseIds: z.array(z.string()),
  exercises: z.array(sessionExerciseSchema),
  note: z.string().optional(),
})

export const nutritionGoalSchema = z.object({
  ...base,
  effectiveFrom: dateStr,
  mode: z.enum(['cut', 'maintain', 'bulk']),
  // Старые записи без поля читаются как «умеренная активность».
  activityLevel: z
    .enum(['sedentary', 'light', 'moderate', 'high', 'very_high'])
    .default('moderate'),
  maintenanceKcalManual: z.number().positive().optional(),
  targetKcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  method: z.enum(['manual_maintenance', 'formula']),
  basedOnWeightKg: z.number().positive().optional(),
})

export const foodEntrySchema = z.object({
  ...base,
  date: dateStr,
  meal: z.string().min(1),
  name: z.string().min(1),
  grams: z.number().positive().optional(),
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  foodId: z.string().optional(),
  source: z.enum(['manual', 'my_food', 'photo', 'copy']),
  photoMeta: z.object({ model: z.string(), confidence: z.number().optional() }).optional(),
})

export const myFoodSchema = z.object({
  ...base,
  name: z.string().min(1),
  per100g: z.object({
    kcal: z.number().nonnegative(),
    proteinG: z.number().nonnegative(),
    fatG: z.number().nonnegative(),
    carbsG: z.number().nonnegative(),
  }),
  defaultGrams: z.number().positive().optional(),
  barcode: z.string().optional(),
})

export const settingsSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
})
