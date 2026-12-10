import { describe, expect, it } from 'vitest'
import { ageOn, formatDateRu, isReasonableBirthDate, toLocalDateString } from './date'

describe('formatDateRu', () => {
  it('преобразует YYYY-MM-DD в ДД.ММ.ГГГГ', () => {
    expect(formatDateRu('1990-06-15')).toBe('15.06.1990')
    expect(formatDateRu('2026-01-02')).toBe('02.01.2026')
  })
})

describe('toLocalDateString', () => {
  it('формирует локальную дату из компонентов', () => {
    const d = new Date(2026, 0, 15, 23, 30)
    expect(toLocalDateString(d)).toBe('2026-01-15')
  })
})

describe('ageOn', () => {
  it('считает полные годы', () => {
    expect(ageOn('1990-06-15', '2026-06-15')).toBe(36)
    expect(ageOn('1990-06-15', '2026-06-14')).toBe(35)
    expect(ageOn('1990-06-15', '2026-06-16')).toBe(36)
  })

  it('учитывает день рождения 29 февраля', () => {
    expect(ageOn('2000-02-29', '2026-02-28')).toBe(25)
    expect(ageOn('2000-02-29', '2026-03-01')).toBe(26)
  })
})

describe('isReasonableBirthDate', () => {
  it('пропускает возраст 10–100 лет', () => {
    expect(isReasonableBirthDate('2000-01-01', '2026-01-01')).toBe(true)
    expect(isReasonableBirthDate('2016-01-01', '2026-01-01')).toBe(true)
    expect(isReasonableBirthDate('1990-01-01', '2026-01-01')).toBe(true)
  })

  it('отклоняет слишком молодой и слишком старый возраст', () => {
    expect(isReasonableBirthDate('2020-01-01', '2026-01-01')).toBe(false)
    expect(isReasonableBirthDate('1900-01-01', '2026-01-01')).toBe(false)
  })

  it('отклоняет неверный формат', () => {
    expect(isReasonableBirthDate('01-01-2000', '2026-01-01')).toBe(false)
  })
})
