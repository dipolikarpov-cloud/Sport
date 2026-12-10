import { describe, expect, it } from 'vitest'
import {
  bmr,
  goalForDate,
  kcalFromMacros,
  macros,
  macrosMismatch,
  maintenanceKcal,
  per100gFromTotal,
  scaleFood,
  sumDay,
  targetKcal,
} from './nutrition'
import type { NutritionGoal } from './types'

function goal(id: string, effectiveFrom: string, extra: Partial<NutritionGoal> = {}): NutritionGoal {
  return {
    id,
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    effectiveFrom,
    mode: 'maintain',
    activityLevel: 'moderate',
    targetKcal: 2000,
    proteinG: 100,
    fatG: 60,
    carbsG: 200,
    method: 'formula',
    ...extra,
  }
}

describe('bmr (Миффлин–Сан Жеор)', () => {
  it('мужчина 80 кг, 180 см, 30 лет → 1780', () => {
    expect(bmr('male', 80, 180, 30)).toBe(1780)
  })
  it('женщина 60 кг, 165 см, 30 лет → 1320.25', () => {
    expect(bmr('female', 60, 165, 30)).toBeCloseTo(1320.25, 5)
  })
})

describe('maintenanceKcal', () => {
  it('без ручной нормы: BMR × коэффициент активности из конфига', () => {
    const m = maintenanceKcal({ sex: 'male', weightKg: 80, heightCm: 180, age: 30, activityLevel: 'moderate' })
    expect(m).toBeCloseTo(1780 * 1.55, 5)
  })
  it('ручная норма важнее формулы', () => {
    const m = maintenanceKcal({
      sex: 'male',
      weightKg: 80,
      heightCm: 180,
      age: 30,
      activityLevel: 'moderate',
      maintenanceKcalManual: 2600,
    })
    expect(m).toBe(2600)
  })
})

describe('targetKcal', () => {
  it('три режима и округление до 10', () => {
    expect(targetKcal(2000, 'cut')).toBe(1700)
    expect(targetKcal(2000, 'maintain')).toBe(2000)
    expect(targetKcal(2000, 'bulk')).toBe(2200)
    expect(targetKcal(2757, 'maintain')).toBe(2760)
  })
})

describe('macros', () => {
  it('обычный случай: белок и жиры по весу, углеводы — остаток', () => {
    const m = macros(2000, 80, 'maintain')
    expect(m.proteinG).toBe(136) // 1.7 × 80
    expect(m.fatG).toBe(72) // max(0.9×80=72, 0.2×2000/9≈44) = 72
    expect(m.carbsG).toBe(Math.round((2000 - 136 * 4 - 72 * 9) / 4))
    expect(m.carbsClamped).toBe(false)
  })

  it('срабатывает нижняя граница жиров (20 % калорий), когда вес маленький', () => {
    const m = macros(2000, 40, 'maintain')
    expect(m.fatG).toBe(Math.round((0.2 * 2000) / 9)) // 44 > 0.9×40=36
  })

  it('углеводы не уходят в минус: carbsClamped = true', () => {
    const m = macros(1000, 120, 'bulk') // белок 216 г, жир 108 г — ккал не хватает
    expect(m.carbsG).toBe(0)
    expect(m.carbsClamped).toBe(true)
  })
})

describe('kcalFromMacros и macrosMismatch', () => {
  it('kcalFromMacros = Б×4 + Ж×9 + У×4', () => {
    expect(kcalFromMacros(100, 50, 200)).toBe(400 + 450 + 800)
  })
  it('расхождение больше 20 % — mismatch, меньше — нет', () => {
    expect(macrosMismatch(1000, 100, 30, 100)).toBe(false) // 400+270+400=1070, +7 %
    expect(macrosMismatch(1000, 50, 30, 50)).toBe(true) // 200+270+200=670, −33 %
  })
})

describe('scaleFood и per100gFromTotal', () => {
  it('пересчёт на граммы: ккал целые, БЖУ до 0.1', () => {
    const r = scaleFood({ kcal: 165, proteinG: 31, fatG: 3.6, carbsG: 0 }, 150)
    expect(r).toEqual({ kcal: 248, proteinG: 46.5, fatG: 5.4, carbsG: 0 })
  })
  it('обратный пересчёт: итог 150 г → на 100 г', () => {
    const r = per100gFromTotal({ kcal: 248, proteinG: 46.5, fatG: 5.4, carbsG: 0 }, 150)
    expect(r).toEqual({ kcal: 165, proteinG: 31, fatG: 3.6, carbsG: 0 })
  })
})

describe('sumDay', () => {
  it('удалённые записи не считаются', () => {
    const t = sumDay([
      { kcal: 300, proteinG: 20, fatG: 10, carbsG: 30 },
      { kcal: 500, proteinG: 40, fatG: 20, carbsG: 50, deletedAt: '2026-01-01T00:00:00+03:00' },
    ])
    expect(t).toEqual({ kcal: 300, proteinG: 20, fatG: 10, carbsG: 30 })
  })
})

describe('goalForDate', () => {
  it('выбирает норму, действовавшую на дату', () => {
    const goals = [goal('a', '2026-01-01', { targetKcal: 2000 }), goal('b', '2026-03-01', { targetKcal: 2500 })]
    expect(goalForDate(goals, '2026-02-15')?.targetKcal).toBe(2000)
    expect(goalForDate(goals, '2026-03-01')?.targetKcal).toBe(2500)
    expect(goalForDate(goals, '2025-12-31')).toBeUndefined()
  })
  it('удалённые нормы пропускаются', () => {
    const goals = [goal('a', '2026-01-01'), goal('b', '2026-03-01', { deletedAt: '2026-03-02T00:00:00+03:00' })]
    expect(goalForDate(goals, '2026-04-01')?.id).toBe('a')
  })
})
