import { describe, expect, it } from 'vitest'
import exercises from './exercises.json'

describe('exercises.json', () => {
  it('импортируется и содержит пустой массив упражнений', () => {
    expect(exercises.schemaVersion).toBe(1)
    expect(Array.isArray(exercises.exercises)).toBe(true)
    expect(exercises.exercises).toEqual([])
  })
})
