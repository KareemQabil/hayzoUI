// arabic.search — adversarial cases added in review: expanded characters, astral letters, long documents,
// empty input. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import {
  arabicSortKey,
  createArabicCollator,
  createSearchIndex,
  DEFAULT_SEARCH,
  DUPLICATE_CHECK,
  LENIENT_SEARCH,
  matchAll,
  matchText,
  matchTokens,
  normalizeForSearch,
  rankMatch,
  similarNames,
  STRICT_SEARCH,
} from './search'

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

const LEVELS = [
  ['lenient', LENIENT_SEARCH],
  ['default', DEFAULT_SEARCH],
  ['duplicate', DUPLICATE_CHECK],
  ['strict', STRICT_SEARCH],
] as const

describe('search — review', () => {
  test('SRX-32 two occurrences inside one expanded character are one range: «ل» in «ﷲ», «ﷺ» and «ﻻ» never repeats or overlaps a range', () => {
    // U+FDF2 is «الله»: the query occurs twice in the normalised text and once in the original.
    expect(matchAll('ل', '\ufdf2')).toEqual({ match: true, ranges: [[0, 1]] })
    expect(matchAll('ل', 'a\ufdfab')).toEqual({ match: true, ranges: [[1, 2]] })
    // Two lam-alef ligatures side by side are two characters: two touching ranges stay two.
    expect(matchAll('لا', '\ufefb\ufefb')).toEqual({ match: true, ranges: [[0, 1], [1, 2]] })
    expect(matchAll('ل', '\ufdf2 ل \ufdf2').ranges).toEqual([[0, 1], [2, 3], [4, 5]])
    // The first range is still what matchText reports.
    expect(matchText('ل', '\ufdf2', LENIENT_SEARCH).ranges).toEqual([[0, 1]])
  })

  test('SRX-33 property (seed 99, 3000 pairs with presentation forms, astral characters and invisible marks): ranges are in bounds, ascending, never overlapping, never inside a surrogate pair, and the four entry points agree on match', () => {
    const rand = mulberry32(99)
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T
    const queryParts = ['ا', 'أ', 'ل', 'لا', 'م', 'ح', 'مد', 'a', 'B', '1', '٢', '۳', ' ', 'ي', 'ی', 'ك', 'ک']
    const targetParts = [...queryParts, '\ufefb', '\ufdf2', '\ufdfa', '\u064e', '\u0651', '\u0640', '\u200c', '\u200f', '😀', '\ufeb3', 'ء', 'ة', 'ى', '\u0653', '\u0654', 'İ', '\u00a0', '𝒜']
    let cases = 0
    for (let n = 0; n < 3000; n++) {
      let query = ''
      let target = ''
      for (let k = 0, len = 1 + Math.floor(rand() * 3); k < len; k++) query += pick(queryParts)
      for (let k = 0, len = Math.floor(rand() * 12); k < len; k++) target += pick(targetParts)
      for (const [name, opts] of LEVELS) {
        const all = matchAll(query, target, opts)
        const tokens = matchTokens(query, target, opts)
        const where = `${name} ${JSON.stringify(query)} in ${JSON.stringify(target)}`
        expect(matchText(query, target, opts).match, where).toBe(all.match)
        expect(rankMatch(query, target, opts).match, where).toBe(tokens.match)
        // A phrase that occurs has all its words.
        if (all.match) expect(tokens.match, where).toBe(true)
        for (const result of [all, tokens]) {
          let previousEnd = -1
          for (const [start, end] of result.ranges) {
            expect(start >= 0 && end > start && end <= target.length, where).toBe(true)
            expect(start >= previousEnd, where).toBe(true)
            previousEnd = end
            const first = target.charCodeAt(start)
            const last = target.charCodeAt(end - 1)
            expect(first >= 0xdc00 && first <= 0xdfff, where).toBe(false)
            expect(last >= 0xd800 && last <= 0xdbff, where).toBe(false)
          }
        }
        cases++
      }
    }
    expect(cases).toBe(12000)
  })

  test('SRX-34 a word start is not inside a word: the letter after an astral letter or after a combining mark ranks as substring, the letter after an emoji as word-start', () => {
    // U+1D49C MATHEMATICAL SCRIPT CAPITAL A is a letter written with a surrogate pair.
    expect(rankMatch('bc', '𝒜bc').kind).toBe('substring')
    // «cafés» typed as e + U+0301: the «s» follows a mark that belongs to the letter before it.
    expect(rankMatch('s', 'cafe\u0301s').kind).toBe('substring')
    expect(rankMatch('bc', '😀bc').kind).toBe('word-start')
    expect(rankMatch('bc', 'a bc').kind).toBe('word-start')
    // And the order a combobox shows follows from it.
    const hits = createSearchIndex(['𝒜bc', 'x bc', 'bcd']).search('bc')
    expect(hits.map((h) => h.item)).toEqual(['bcd', 'x bc', '𝒜bc'])
  })

  test('SRX-35 the fallback key sorts presentation forms with the letters they draw, where ICU puts them', () => {
    const words = ['لب', '\ufefb', 'لأ', 'سلب', '\ufeb3\ufefc\ufee1', 'الم', '\ufdf2', 'سلا']
    const fallback = createArabicCollator({ engine: 'fallback' })
    expect(fallback.engine).toBe('fallback')
    const sorted = [...words].sort(fallback.compare)
    // «ﷲ» is «الله», «ﺳﻼﻡ» is «سلام», «ﻻ» is «لا».
    expect(sorted).toEqual(['\ufdf2', 'الم', 'سلا', '\ufeb3\ufefc\ufee1', 'سلب', 'لأ', '\ufefb', 'لب'])
    const icu = createArabicCollator({ engine: 'intl' })
    if (icu.engine === 'intl') expect([...words].sort(icu.compare)).toEqual(sorted)
    // Different strings still never share a key, and the key keeps the original.
    expect(arabicSortKey('\ufefb')).not.toBe(arabicSortKey('لا'))
    expect(arabicSortKey('\ufefb').endsWith('\ufefb')).toBe(true)
  })

  test('SRX-36 budget: a document of 1.1 million characters is normalised, searched for every occurrence and keyed in linear time — each under 5 s', () => {
    // 50 000 repetitions; before the fix the same calls took 25 to 43 seconds on this container.
    const document = 'مُحَمَّدٌ رَسُولُ اللهِ '.repeat(50000)
    let t0 = performance.now()
    const normalised = normalizeForSearch(document, LENIENT_SEARCH)
    expect(performance.now() - t0).toBeLessThan(5000)
    expect(normalised.map.length).toBe(normalised.text.length)
    expect(normalised.text.startsWith('محمد رسول الله محمد')).toBe(true)

    t0 = performance.now()
    const found = matchAll('محمد', document)
    expect(performance.now() - t0).toBeLessThan(5000)
    expect(found.ranges.length).toBe(50000)
    expect(document.slice(...(found.ranges[49999] as [number, number]))).toBe('مُحَمَّدٌ')

    t0 = performance.now()
    const key = arabicSortKey(document)
    expect(performance.now() - t0).toBeLessThan(5000)
    expect(key.endsWith(document)).toBe(true)
  })

  test('SRX-37 similarNames ignores a bidi control wherever it stands — before, inside, after, as an embedding — returns the stored records untouched, and reports nothing for a name under three letters', () => {
    const records = ['أحمد', '\u200fأحمد', 'أح\u200eمد', '\u202bأحمد\u202c', '\u2067احمد\u2069', 'أحمد\u061c', 'محمد']
    const copy = [...records]
    const similar = similarNames('أحمد', records, (r) => r)
    expect(similar).toEqual(records.slice(0, 6))
    expect(records).toEqual(copy)
    // The same from the other side: the typed name carries the marks.
    expect(similarNames('\u200f\u202bأَحْمَد\u202c', ['احمد'], (r) => r)).toEqual(['احمد'])
    // Too short to compare, also when padding or marks make the string longer than three units.
    expect(similarNames('مي', ['مي', 'مى'], (r) => r)).toEqual([])
    expect(similarNames('\u200fمي\u200f ', ['مي'], (r) => r)).toEqual([])
    expect(similarNames('', [''], (r) => r)).toEqual([])
    expect(similarNames('   ', ['   '], (r) => r)).toEqual([])
  })

  test('SRX-38 empty, whitespace-only and invisible-only queries match with no ranges at every entry point; the index returns every item', () => {
    for (const query of ['', '   ', '\t\n', '\u00a0', '\u200f', '\u200c\u200d', '\u064e']) { // tatweel alone is a real query: FIX-07
      expect(matchAll(query, 'أحمد Ahmed'), JSON.stringify(query)).toEqual({ match: true, ranges: [] })
      expect(matchTokens(query, 'أحمد Ahmed'), JSON.stringify(query)).toEqual({ match: true, ranges: [] })
      expect(rankMatch(query, 'أحمد Ahmed'), JSON.stringify(query)).toEqual({ match: true, ranges: [], kind: null, score: 0 })
      expect(createSearchIndex(['ب', 'أ']).search(query).map((h) => h.item), JSON.stringify(query)).toEqual(['ب', 'أ'])
    }
    // An empty target matches only an empty query.
    expect(matchAll('أ', '')).toEqual({ match: false, ranges: [] })
    expect(matchAll('', '')).toEqual({ match: true, ranges: [] })
    expect(createSearchIndex([]).search('أ')).toEqual([])
  })

  test('SRX-39 digits of the three systems are one alphabet: a query in any of them finds and highlights the number written in any other', () => {
    const target = 'فاتورة ١٢٣ و ۱۲۳ و 123'
    for (const query of ['123', '١٢٣', '۱۲۳', '1٢۳']) {
      const found = matchAll(query, target)
      expect(found.ranges.map(([s, e]) => target.slice(s, e)), query).toEqual(['١٢٣', '۱۲۳', '123'])
    }
    // The stored text is what comes back: no digit was rewritten.
    expect(createSearchIndex([target]).search('۱۲۳')[0]?.item).toBe(target)
  })

  test('SRX-40 normalisation is idempotent at every level: normalising the normalised text changes nothing (seed 5, 1500 strings)', () => {
    const rand = mulberry32(5)
    const parts = ['أ', 'إ', 'آ', 'ا', 'ى', 'ي', 'ة', 'ه', 'ء', 'ؤ', 'ئ', 'ک', 'ی', '\ufefb', '\ufdf2', '\u064e', '\u0651', '\u0640', ' ', '  ', '\u00a0', '\u200f', '\u200c', 'A', 'b', '٣', '۴', '5', '😀', '\u0653', 'İ']
    for (let n = 0; n < 1500; n++) {
      let text = ''
      for (let k = 0, len = Math.floor(rand() * 14); k < len; k++) text += parts[Math.floor(rand() * parts.length)] as string
      for (const [name, opts] of LEVELS) {
        const once = normalizeForSearch(text, opts)
        expect(once.map.length, `${name} ${JSON.stringify(text)}`).toBe(once.text.length)
        expect(normalizeForSearch(once.text, opts).text, `${name} ${JSON.stringify(text)}`).toBe(once.text)
      }
    }
  })
})
