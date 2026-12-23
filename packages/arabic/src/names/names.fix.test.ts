// @hayzo/arabic/names — defects found by the blind-spot catalogue. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { DUPLICATE_CHECK } from '../search'
import { initials, normalizeNameForMatch, splitName } from './index'

const same = (a: string, b: string) => normalizeNameForMatch(a) === normalizeNameForMatch(b)

describe('names — blind-spot regressions', () => {
  test('FIX-40 N4: آل سعود is a family and السعود is another name: their keys differ, with a first name before them too', () => {
    expect(same('آل سعود', 'السعود')).toBe(false)
    expect(same('سالم آل حمدان', 'سالم الحمدان')).toBe(false)
    expect(same('آل سعود', 'آل سعود')).toBe(true)
    expect(same('السعود', 'السعود')).toBe(true)
    // The same family in its other spellings: marks, spaces, a decomposed madda, the madda left out.
    for (const spelling of ['آلِ سعود', 'آل  سَعُود', 'ا\u0653ل سعود', 'ال سعود', '\u200fآل سعود']) expect(same('آل سعود', spelling), JSON.stringify(spelling)).toBe(true)
    // The words around it still join as before.
    expect(same('عبد الله آل سعود', 'عبدالله آل سعود')).toBe(true)
    expect(normalizeNameForMatch('شركة آل سعود', { kind: 'business' })).toBe(normalizeNameForMatch('آل سعود'))
  })

  test('FIX-41 N4: the key is a fixed point around آل, wherever it stands and whatever follows it', () => {
    for (const name of ['آل سعود', 'محمد سالم آل حمدان', 'آل', 'محمد آل', 'آل آل سعود', 'محمد آل ء', 'آل - سعود', 'آل ١ سعود', '(آل سعود)', 'محمد آل ـ']) {
      const key = normalizeNameForMatch(name)
      expect(normalizeNameForMatch(key), name).toBe(key)
    }
    // Asked for the plain arabic.search.v1 key, it is still that key.
    expect(normalizeNameForMatch('آل سعود', { search: DUPLICATE_CHECK })).toBe('السعود')
  })

  test('FIX-42 N8: «الشيخ» without a slash is part of the name, because it is a family name as well; dotted and slashed abbreviations are still titles', () => {
    const rest = (name: string) => name.slice(splitName(name).parts[0]?.start ?? 0)
    expect(rest('الشيخ زايد')).toBe('الشيخ زايد')
    expect(rest('د. أحمد علي')).toBe('أحمد علي')
    expect(rest('م/ سارة')).toBe('سارة')
    expect(rest('أ.د. منى')).toBe('منى')
    expect(splitName('الشيخ/ ناصر').honorifics.map((p) => p.text)).toEqual(['الشيخ/'])
    expect(splitName('د. الشيخ زايد').parts.map((p) => p.text)).toEqual(['الشيخ', 'زايد'])
    expect(initials('الشيخ زايد', { separator: ' ' })).toBe('ش ز')
    // An application that wants it skipped says so.
    expect(splitName('الشيخ زايد', { honorifics: ['الشيخ'] }).first).toBe('زايد')
  })
})

describe('names — blind-spot regressions, review', () => {
  test('FIX-43 N4: آل is still the family inside quotes or brackets, after an invisible mark, and in presentation forms', () => {
    for (const family of ['«آل سعود»', '(آل سعود)', '\u200f"آل سعود"', '\ufe81\ufede سعود', '\ufe81\ufedd \ufeb3\ufecc\ufeee\ufea9']) {
      expect(same(family, 'السعود'), JSON.stringify(family)).toBe(false)
      expect(same(family, 'آل سعود'), JSON.stringify(family)).toBe(true)
    }
    expect(same('شركة (آل سعود)', 'شركة السعود')).toBe(false)
    // The article is still joined, in brackets too.
    expect(same('(السعود)', 'السعود')).toBe(true)
  })
})
