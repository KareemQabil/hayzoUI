import { describe, expect, test } from 'vitest'
import { createSearchIndex, DEFAULT_SEARCH, HAMZA_SEARCH, matchDigits, matchText, matchTokens, normalizeForSearch, rankMatch, similarNames } from './search'

const NAMES = ['فاطمة الزهراء', 'مصطفى كمال', 'عبد الرحمن فتحي', 'عبدالله سالم', 'أحمد عبد العزيز', 'علي حسن', 'سارة نبيل', 'سالم نجيب']
const find = (query: string) => createSearchIndex(NAMES).search(query).map((hit) => hit.item)

describe('the default search level (ADR 0012)', () => {
  test('SDF-01 with no options at all, the spellings people really type find the stored name', () => {
    for (const [query, stored] of [
      ['فاطمه', 'فاطمة الزهراء'], ['مصطفي', 'مصطفى كمال'], ['عبدالرحمن', 'عبد الرحمن فتحي'], ['عبد الله', 'عبدالله سالم'],
      ['احمد عبدالعزيز', 'أحمد عبد العزيز'], ['على حسن', 'علي حسن'], ['ساره', 'سارة نبيل'], ['عَبْد الرَّحمن', 'عبد الرحمن فتحي'], ['عبـد الرحمن', 'عبد الرحمن فتحي'],
    ] as const) {
      expect(matchText(query, stored).match, query).toBe(true)
      expect(find(query), query).toContain(stored)
      expect(rankMatch(query, stored).kind, query).toMatch(/exact|prefix/)
    }
  })

  test('SDF-02 the name stays in the list at every key press of «عبد الرحمن», spaced or joined', () => {
    for (const full of ['عبد الرحمن', 'عبدالرحمن']) {
      for (const stored of ['عبد الرحمن فتحي', 'عبدالرحمن فتحي']) {
        for (let n = 1; n <= full.length; n++) expect(matchText(full.slice(0, n), stored).match, `${full.slice(0, n)} in ${stored}`).toBe(true)
      }
    }
  })

  test('SDF-03 only «عبد» is joined: a query never matches across two unrelated words', () => {
    expect(matchText('من', 'سالم نجيب').match).toBe(false)
    expect(matchText('سالمنجيب', 'سالم نجيب').match).toBe(false)
    expect(matchText('معبدالله', 'معبد الله').match).toBe(false) // «معبد» is a word of its own
    expect(normalizeForSearch('عبد محمد').text).toBe('عبد محمد') // no «ا» after it
    expect(normalizeForSearch('ولعبد الله وعبد الله').text).toBe('ولعبد الله وعبدالله') // one prefix letter at most
  })

  test('SDF-04 the second half of the name is a word of its own, and the highlight covers what is stored, space included', () => {
    for (const stored of ['عبد الرحمن', 'عبدالرحمن', 'محمد عبد الرحمن']) {
      expect(rankMatch('الرحمن', stored).kind, stored).toBe('word-start')
      expect(rankMatch('رحمن', stored).kind, stored).toBe('word-start')
    }
    expect(matchText('عبدالرحمن', 'محمد عبد الرحمن').ranges).toEqual([[5, 15]])
    expect(matchTokens('عبد الرحمن', 'محمد عبدالرحمن').ranges).toEqual([[5, 14]])
  })

  test('SDF-05 a wider search does not make two people one: the duplicate check still tells علاء from علا', () => {
    expect(similarNames('علا', ['علاء'], (n) => n)).toEqual([])
    expect(similarNames('عبدالرحمن', ['عبد الرحمن'], (n) => n)).toEqual(['عبد الرحمن'])
  })

  test('SDF-06 the narrower level is there by name for a field where ة and ه must differ', () => {
    expect(matchText('فاطمه', 'فاطمة', HAMZA_SEARCH).match).toBe(false)
    expect(matchText('عبدالرحمن', 'عبد الرحمن', { ...DEFAULT_SEARCH, joinAbd: false }).match).toBe(false)
  })

  test('SDF-07 100,000 repeats of a half-written «عبد» stay linear', () => {
    const started = performance.now()
    for (const text of ['عبد '.repeat(100_000), 'ع'.repeat(100_000), `ع${'\u064e'.repeat(100_000)}`, `عبد${' '.repeat(100_000)}ب`]) normalizeForSearch(text)
    expect(performance.now() - started).toBeLessThan(5000)
  })

  test('SDF-08 a phone number pasted with invisible direction marks is still a number', () => {
    for (const query of ['\u200e010 1234\u200f', '\u2066+20 10 1234\u2069', '\u200b٠١٠ ١٢٣٤']) expect(matchDigits(query, '+20 10 1234 5678'), JSON.stringify(query)).toBe(true)
    expect(matchDigits('\u200f010x', '+20 10 1234 5678')).toBe(false)
  })
})
