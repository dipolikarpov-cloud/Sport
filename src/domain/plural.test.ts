import { describe, expect, it } from 'vitest'
import { daysRu, pluralRu } from './plural'

describe('pluralRu', () => {
  it('день / дня / дней', () => {
    expect(daysRu(1)).toBe('1 день')
    expect(daysRu(2)).toBe('2 дня')
    expect(daysRu(4)).toBe('4 дня')
    expect(daysRu(5)).toBe('5 дней')
    expect(daysRu(11)).toBe('11 дней')
    expect(daysRu(12)).toBe('12 дней')
    expect(daysRu(14)).toBe('14 дней')
    expect(daysRu(21)).toBe('21 день')
    expect(daysRu(22)).toBe('22 дня')
    expect(daysRu(0)).toBe('0 дней')
    expect(daysRu(111)).toBe('111 дней')
  })
  it('другие слова', () => {
    expect(pluralRu(3, 'замер', 'замера', 'замеров')).toBe('замера')
  })
})
