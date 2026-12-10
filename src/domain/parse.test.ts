import { describe, expect, it } from 'vitest'
import { parseDecimalInput } from './parse'

describe('parseDecimalInput', () => {
  it('парсит и точку, и запятую', () => {
    expect(parseDecimalInput('72.5')).toBe(72.5)
    expect(parseDecimalInput('72,5')).toBe(72.5)
    expect(parseDecimalInput('80')).toBe(80)
  })

  it('возвращает null на пустое и мусор', () => {
    expect(parseDecimalInput('')).toBeNull()
    expect(parseDecimalInput('   ')).toBeNull()
    expect(parseDecimalInput('abc')).toBeNull()
    expect(parseDecimalInput('12,34,5')).toBeNull()
  })
})
