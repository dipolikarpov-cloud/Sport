import { describe, expect, it } from 'vitest'
import { parseFileContent, resolvePath, serializeFile } from './layout'
import type { BaseRecord } from '../domain/types'

describe('resolvePath', () => {
  it('распознаёт пути всех сущностей, включая питание (расширяемая раскладка)', () => {
    expect(resolvePath('profile.json')).toBeTruthy()
    expect(resolvePath('body/measurements.json')).toBeTruthy()
    expect(resolvePath('exercises/custom.json')).toBeTruthy()
    expect(resolvePath('programs/abc-123.json')).toBeTruthy()
    expect(resolvePath('workouts/2026/2026-12.json')).toBeTruthy()
    expect(resolvePath('nutrition/goals.json')).toBeTruthy()
    expect(resolvePath('nutrition/my-foods.json')).toBeTruthy()
    expect(resolvePath('nutrition/entries/2026/2026-12.json')).toBeTruthy()
  })

  it('игнорирует служебные файлы репозитория', () => {
    expect(resolvePath('README.md')).toBeUndefined()
    expect(resolvePath('meta.json')).toBeUndefined()
  })
})

describe('сериализация файла', () => {
  it('roundtrip и сортировка записей по id', () => {
    const records: BaseRecord[] = [
      { id: 'b', createdAt: 'x', updatedAt: 'x', deviceId: 'd' },
      { id: 'a', createdAt: 'x', updatedAt: 'x', deviceId: 'd' },
    ]
    const text = serializeFile(records)
    const parsed = parseFileContent(text)
    expect(parsed.map((r) => r.id)).toEqual(['a', 'b'])
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'))
  })
})
