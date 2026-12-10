import { describe, expect, it } from 'vitest'
import { bodyMeasurementSchema, profileSchema } from './schemas'

const base = {
  id: '1',
  createdAt: '2026-01-01T00:00:00+03:00',
  updatedAt: '2026-01-01T00:00:00+03:00',
  deviceId: 'd',
}

describe('profileSchema', () => {
  it('пропускает валидный профиль', () => {
    const r = profileSchema.safeParse({
      ...base,
      name: 'Иван',
      sex: 'male',
      birthDate: '1990-01-01',
      heightCm: 180,
      level: 'beginner',
    })
    expect(r.success).toBe(true)
  })

  it('отклоняет пустое имя, неверный пол и неверную дату', () => {
    expect(
      profileSchema.safeParse({ ...base, name: '', sex: 'male', birthDate: '1990-01-01', heightCm: 180, level: 'beginner' })
        .success,
    ).toBe(false)
    expect(
      profileSchema.safeParse({ ...base, name: 'Иван', sex: 'x', birthDate: '1990-01-01', heightCm: 180, level: 'beginner' })
        .success,
    ).toBe(false)
    expect(
      profileSchema.safeParse({ ...base, name: 'Иван', sex: 'male', birthDate: '01-01-1990', heightCm: 180, level: 'beginner' })
        .success,
    ).toBe(false)
  })
})

describe('bodyMeasurementSchema', () => {
  it('отклоняет отрицательный вес', () => {
    expect(bodyMeasurementSchema.safeParse({ ...base, date: '2026-01-01', weightKg: -5 }).success).toBe(false)
  })
})
