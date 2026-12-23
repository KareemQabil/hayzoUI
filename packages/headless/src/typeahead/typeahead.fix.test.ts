// Typeahead — defects found by the blind-spot catalogue. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { createTypeahead, normalizeTypeaheadText } from './index'

function typing(labels: readonly string[]) {
  let t = 0
  const engine = createTypeahead({ now: () => (t += 10) })
  const textOf = (key: string) => key
  let at: string | null = null
  return (keys: string): (string | null)[] =>
    Array.from(keys).map((ch) => {
      const hit = engine.search(ch, labels, textOf, at)
      if (hit !== null) at = hit
      return hit
    })
}

describe('typeahead — blind-spot regressions', () => {
  test('FIX-60 invisible marks at the start of a label, or inside it, do not hide it from type-to-select', () => {
    for (const mark of ['\u200f', '\u200e', '\u061c', '\u202b', '\u2067', '\u2068', '\u200b', '\u200c', '\u200d', '\u2060', '\u00ad', '\ufeff', '\u200f \u200e']) {
      expect(typing(['سارة', `${mark}أحمد`])('ا'), JSON.stringify(mark)).toEqual([`${mark}أحمد`])
      // U+FEFF is whitespace to JavaScript and to the search, so inside a word it is a space.
      if (mark.length === 1 && mark !== '\ufeff') expect(typing(['سارة', `أح${mark}مد`])('احمد')[3], JSON.stringify(mark)).toBe(`أح${mark}مد`)
    }
    expect(normalizeTypeaheadText('\u200f\u202bأحمد\u202c')).toBe('احمد')
  })

  test('FIX-61 an invisible mark typed on its own adds nothing: it neither starts a buffer nor breaks one', () => {
    expect(typing(['سارة', 'أحمد'])('\u200f')).toEqual([null])
    expect(typing(['أمل', 'أحمد'])('ا\u200fح')).toEqual(['أمل', 'أمل', 'أحمد'])
  })

  test('FIX-62 H3: «مسئول» and «مسؤول» are reached by either spelling, typed letter by letter, without losing the option on the way', () => {
    const labels = ['مدير', 'مسئول', 'سعاد']
    expect(typing(labels)('مسئول')).toEqual(['مدير', 'مسئول', 'مسئول', 'مسئول', 'مسئول'])
    expect(typing(labels)('مسؤول').slice(-2)).toEqual(['مسئول', 'مسئول'])
    expect(typing(['مدير', 'مسؤول'])('مسئول').slice(-2)).toEqual(['مسؤول', 'مسؤول'])
    // «ئو» is two letters, not one letter pressed twice.
    expect(typing(['وليد', 'ئوز'])('ئو')).toEqual(['ئوز', 'ئوز'])
  })
})
