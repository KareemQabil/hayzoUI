// @hayzo/arabic/text — defects found by the blind-spot catalogue. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { detectDirection, graphemeLength, graphemes, truncate } from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('text — blind-spot regressions', () => {
  test('FIX-30 T5: with no ellipsis truncate is a plain limit by grapheme clusters, and «لا» is two of them; with an ellipsis lam-alef is still never cut', () => {
    expect(truncate('لا', 1, { ellipsis: '' })).toBe('ل')
    expect(truncate('مُحَمَّد', 3, { ellipsis: '' })).toBe('مُحَمَّ')
    expect(truncate('مُحَمَّد', 4, { ellipsis: '' })).toBe('مُحَمَّد')
    expect(truncate('سلام', 10, { ellipsis: '' })).toBe('سلام')
    expect(truncate('سلام', 2, { ellipsis: '' })).toBe('سل')
    expect(truncate('سلام', 2, { ellipsis: '', position: 'start' })).toBe('ام')
    expect(truncate('سلام عليكم', 3)).toBe('س…')
  })

  test('FIX-31 property (seed 31, 800 strings of Arabic, marks, emoji and Latin): with ellipsis "" the result is exactly the first clusters, spaces at the cut dropped', () => {
    const rand = mulberry32(31)
    const alphabet = [...'ابتحسلم', 'لا', 'لأ', '\u064e', '\u0651', '\u0640', ' ', '😀', '👨\u200d👩\u200d👧', 'a', '٢']
    let cut = 0
    for (let n = 0; n < 800; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 20); k > 0; k--) text += alphabet[Math.floor(rand() * alphabet.length)] as string
      const max = Math.floor(rand() * 12)
      const clusters = graphemes(text)
      const expected = clusters.length <= max ? text : clusters.slice(0, max).join('').replace(/ +$/, '')
      const out = truncate(text, max, { ellipsis: '' })
      expect(out, JSON.stringify([text, max])).toBe(expected)
      expect(graphemeLength(out)).toBeLessThanOrEqual(max)
      if (out !== text) cut++
    }
    expect(cut).toBeGreaterThan(300)
  })

  test('FIX-32 tatweel alone gives no direction, so the text inherits its line', () => {
    expect(detectDirection('ـــ')).toBeNull()
    expect(detectDirection('ـــ abc')).toBe('ltr')
    expect(detectDirection('ســلام')).toBe('rtl')
  })
})
