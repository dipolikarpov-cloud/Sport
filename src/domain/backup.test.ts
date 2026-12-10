import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION, buildBackup, parseBackup, serializeBackup } from './backup'
import type { BodyMeasurement, Profile } from './types'

function makeProfile(): Profile {
  return {
    id: 'p1',
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    name: 'Дмитрий',
    sex: 'male',
    birthDate: '1990-01-01',
    heightCm: 180,
    level: 'intermediate',
  }
}

function makeMeasurement(id: string, date: string, weightKg: number): BodyMeasurement {
  return {
    id,
    createdAt: '2026-01-01T00:00:00+03:00',
    updatedAt: '2026-01-01T00:00:00+03:00',
    deviceId: 'd',
    date,
    weightKg,
  }
}

describe('backup', () => {
  it('roundtrip сохраняет данные', () => {
    const backup = buildBackup(makeProfile(), [makeMeasurement('m1', '2026-01-01', 80)], [], [], [])
    expect(backup.schemaVersion).toBe(SCHEMA_VERSION)
    const parsed = parseBackup(JSON.parse(serializeBackup(backup)))
    expect(parsed.profile?.name).toBe('Дмитрий')
    expect(parsed.bodyMeasurements).toHaveLength(1)
    expect(parsed.bodyMeasurements[0].weightKg).toBe(80)
  })

  it('отклоняет неверный файл', () => {
    expect(() => parseBackup({ foo: 'bar' })).toThrow()
    expect(() => parseBackup(null)).toThrow()
  })
})
