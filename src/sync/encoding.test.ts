import { describe, expect, it } from 'vitest'
import { decodeBase64, encodeBase64 } from './encoding'

describe('base64 (UTF-8 через TextEncoder)', () => {
  it('roundtrip с кириллицей и эмодзи', () => {
    const text = 'Привет, мир! Жим лёжа 🏋️ — 100 кг × 12 повторов'
    expect(decodeBase64(encodeBase64(text))).toBe(text)
  })

  it('корректный UTF-8 base64 (не btoa напрямую)', () => {
    // UTF-8 байты «Жим» → D0 96 D0 B8 D0 BC → base64 «0JbQuNC8»
    expect(encodeBase64('Жим')).toBe('0JbQuNC8')
  })
})
