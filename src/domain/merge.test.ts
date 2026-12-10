import { describe, expect, it } from 'vitest'
import { mergeRecords, pickNewer } from './merge'
import type { BaseRecord } from './types'

function rec(id: string, updatedAt: string, deviceId = 'a', deletedAt?: string): BaseRecord {
  return { id, createdAt: updatedAt, updatedAt, deviceId, deletedAt }
}

describe('pickNewer', () => {
  it('выбирает большее updatedAt', () => {
    const a = rec('x', '2026-01-01T00:00:00Z')
    const b = rec('x', '2026-01-02T00:00:00Z')
    expect(pickNewer(a, b)).toBe(b)
  })

  it('при равенстве updatedAt выбирает больший deviceId', () => {
    const a = rec('x', '2026-01-01T00:00:00Z', 'a')
    const b = rec('x', '2026-01-01T00:00:00Z', 'b')
    expect(pickNewer(a, b)).toBe(b)
  })

  it('сравнивает реальный момент времени, а не строку (часовые пояса)', () => {
    const moscow = rec('x', '2026-12-10T11:05:00.000+03:00') // 08:05 UTC
    const london = rec('x', '2026-12-10T11:05:00.000+00:00') // 11:05 UTC
    expect(pickNewer(moscow, london)).toBe(london)
  })
})

describe('mergeRecords', () => {
  it('объединяет записи с двух сторон', () => {
    const a = [rec('1', '2026-01-01T00:00:00Z'), rec('2', '2026-01-01T00:00:00Z')]
    const b = [rec('2', '2026-01-02T00:00:00Z'), rec('3', '2026-01-03T00:00:00Z')]
    const merged = mergeRecords(a, b)
    expect(merged.map((r) => r.id)).toEqual(['1', '2', '3'])
    expect(merged.find((r) => r.id === '2')!.updatedAt).toBe('2026-01-02T00:00:00Z')
  })

  it('правка побеждает удаление при большем updatedAt', () => {
    const deleted = rec('1', '2026-01-01T00:00:00Z', 'a', '2026-01-01T00:00:00Z')
    const edited = rec('1', '2026-01-02T00:00:00Z')
    expect(mergeRecords([deleted], [edited])[0].deletedAt).toBeUndefined()
  })

  it('повторное слияние даёт тот же результат', () => {
    const a = [rec('1', '2026-01-01T00:00:00Z'), rec('2', '2026-01-02T00:00:00Z')]
    const b = [rec('2', '2026-01-03T00:00:00Z'), rec('3', '2026-01-04T00:00:00Z')]
    const once = mergeRecords(a, b)
    const twice = mergeRecords(once, mergeRecords(b, a))
    expect(twice).toEqual(once)
  })

  it('порядок аргументов не важен', () => {
    const a = [rec('1', '2026-01-01T00:00:00Z')]
    const b = [rec('1', '2026-01-02T00:00:00Z')]
    expect(mergeRecords(a, b)).toEqual(mergeRecords(b, a))
  })
})
