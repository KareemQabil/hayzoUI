// arabic.search — the additive layer (every match, tokens, rank, index, collation) and the v1 contract it must
// keep. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import {
  arabicSortKey,
  compareArabic,
  createArabicCollator,
  createSearchIndex,
  DEFAULT_SEARCH,
  HAMZA_SEARCH,
  DUPLICATE_CHECK,
  LENIENT_SEARCH,
  matchAll,
  matchDigits,
  matchText,
  matchTokens,
  normalizeForSearch,
  rankMatch,
  similarNames,
  STRICT_SEARCH,
  type SearchOptions,
} from './search'
import { NAME_GROUPS, NAMES } from './text/fixtures/names.fixture'
import { SEARCH_HARVESTED, SEARCH_PAIRS } from './text/fixtures/search.fixture'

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

/**
 * arabic.search.v1 `normalizeForSearch` as it was before this change, copied verbatim: the naive model.
 * Since the blind-spot correction H3 the module differs from it in one rule, which `withHamzaSeat` applies to the
 * input of the model: «ئ» before «و» reads as «ؤ» at the levels that fold hamza (FIX-04).
 */
function v1Normalize(input: string, opts: SearchOptions): { text: string; map: number[] } {
  const DIACRITICS = /[\u064b-\u065f\u0670\u0640]/
  let text = ''
  const map: number[] = []
  const chars = Array.from(input)
  let offset = 0
  for (const raw of chars) {
    const index = offset
    offset += raw.length
    let ch = raw.toLowerCase()
    if (DIACRITICS.test(ch)) continue
    const code = ch.codePointAt(0)!
    if (code >= 0x0660 && code <= 0x0669) ch = String(code - 0x0660)
    else if (code >= 0x06f0 && code <= 0x06f9) ch = String(code - 0x06f0)
    if (opts.hamza) {
      if ('أإآٱ'.includes(ch)) ch = 'ا'
      else if (ch === 'ؤ') ch = 'و'
      else if (ch === 'ئ') ch = 'ي'
      else if (ch === 'ء') continue
    }
    if (opts.alefMaqsura && ch === 'ى') ch = 'ي'
    if (opts.taaMarbuta && ch === 'ة') ch = 'ه'
    if (/\s/.test(ch)) {
      if (opts.ignoreSpaces) continue
      if (text.endsWith(' ')) continue
      ch = ' '
    }
    for (const c of ch) {
      text += c
      map.push(index)
    }
  }
  return { text, map }
}

const withHamzaSeat = (input: string, opts: SearchOptions): string => (opts.hamza ? input.replace(/ئ(?=[\u064b-\u065f\u0670\u0640]*و)/gu, 'ؤ') : input)

const V1_LEVELS: Record<string, SearchOptions> = {
  strict: { hamza: false, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false },
  default: { hamza: true, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false },
  duplicateCheck: { hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: true },
}

const ALPHABET = [
  ...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي',
  ...'ءآأؤإئةىٱ',
  ...'پچژگکیےہ',
  '\u064e', '\u064f', '\u0650', '\u0651', '\u0652', '\u064b', '\u0670', '\u0640', '\u0653', '\u0654',
  ...'٠١٢٣٩۰۱۲۹0159',
  ...'abcXYZ',
  'İ', 'ß', 'é', 'Σ',
  ' ', ' ', '\t', '\u00a0', '\u202f', '\n',
  '.', '-', '(', ')', '/',
  '😀', '👨\u200d👩\u200d👧', '𐤀',
  '\ufefb', '\ufe8d', '\ufdf2',
  '\u200c', '\u200d', '\u200b', '\u00ad', '\u200f', '\u200e', '\u061c', '\u202e', '\u2067', '\u2069', '\ufeff',
]
const V1_ALPHABET = ALPHABET

function randomString(rand: () => number, alphabet: readonly string[], maxLength: number): string {
  const length = Math.floor(rand() * (maxLength + 1))
  let out = ''
  for (let i = 0; i < length; i++) out += alphabet[Math.floor(rand() * alphabet.length)]
  return out
}

describe('smallest usage', () => {
  test('SRX-01 one import and one call: an index over plain strings finds hamza, tashkeel and Persian-keyboard variants, best match first', () => {
    const people = createSearchIndex(['محمد أحمد', 'أحمد', 'أَحْمَد Khaled', 'سامي الحلبي'])
    const hits = people.search('احمد')
    expect(hits.map((h) => h.item)).toEqual(['أحمد', 'أَحْمَد Khaled', 'محمد أحمد'])
    expect(hits.map((h) => h.kind)).toEqual(['exact', 'prefix', 'word-start'])
    // Ranges point into the ORIGINAL text, marks included: «أَحْمَد» is 7 UTF-16 units.
    expect(hits[1]?.ranges).toEqual([[0, 7]])
    // A query typed on a Persian layout (U+06CC for yaa) still finds the Arabic spelling.
    expect(people.search('سامی').map((h) => h.item)).toEqual(['سامي الحلبي'])
  })
})

describe('arabic.search.v1 is kept', () => {
  test('SRX-02 corpus search-pairs (needs-review): 40 pairs give the recorded verdict at strict, default and duplicate-check', () => {
    expect(SEARCH_PAIRS).toHaveLength(40)
    for (const [id, query, target, strict, def, duplicate] of SEARCH_PAIRS) {
      expect(matchText(query, target, STRICT_SEARCH).match, `${id} strict`).toBe(strict)
      expect(matchText(query, target, HAMZA_SEARCH).match, `${id} default`).toBe(def)
      expect(matchText(query, target, DUPLICATE_CHECK).match, `${id} duplicateCheck`).toBe(duplicate)
    }
  })

  test('SRX-03 corpus search-harvested (verified): the 7 cases of the owner prototype still hold, ranges included', () => {
    expect(SEARCH_HARVESTED).toHaveLength(7)
    for (const c of SEARCH_HARVESTED) {
      if (c.operation === 'matchText') {
        const r = matchText(c.query, c.target, c.tolerance === 'strict' ? STRICT_SEARCH : HAMZA_SEARCH)
        expect(r.match, c.id).toBe(c.match)
        if (c.ranges) expect(r.ranges, c.id).toEqual(c.ranges)
      } else if (c.operation === 'matchDigits') {
        expect(c.queries.map((q) => matchDigits(q, c.target)), c.id).toEqual(c.match)
      } else {
        expect(similarNames(c.name, [...c.records], (r) => r), c.id).toEqual(c.similar)
      }
    }
  })

  test('SRX-04 corpus names (needs-review): the search key of all 102 names at the three levels, NM-124 included', () => {
    expect(NAMES).toHaveLength(102)
    for (const c of NAMES) {
      expect(normalizeForSearch(c.text, STRICT_SEARCH).text.trim(), `${c.id} strict`).toBe(c.strict)
      expect(normalizeForSearch(c.text, HAMZA_SEARCH).text.trim(), `${c.id} default`).toBe(c.default)
      expect(normalizeForSearch(c.text, DUPLICATE_CHECK).text.trim(), `${c.id} duplicateCheck`).toBe(c.duplicateCheck)
    }
    for (const [group, [members, duplicateKeys, defaultKeys]] of Object.entries(NAME_GROUPS)) {
      const cases = members.map((id) => NAMES.find((c) => c.id === id)!)
      expect(new Set(cases.map((c) => normalizeForSearch(c.text, DUPLICATE_CHECK).text.trim())).size, group).toBe(duplicateKeys)
      expect(new Set(cases.map((c) => normalizeForSearch(c.text, HAMZA_SEARCH).text.trim())).size, group).toBe(defaultKeys)
    }
  })

  test('SRX-05 property (seed 20261223, 2000 strings): at the three v1 levels the text equals the v1 implementation with «ئو» read as «ؤو», and the map differs only by one entry per astral character', () => {
    const rand = mulberry32(20261223)
    for (let n = 0; n < 2000; n++) {
      const input = randomString(rand, V1_ALPHABET, 24)
      for (const [level, opts] of Object.entries(V1_LEVELS)) {
        const model = v1Normalize(withHamzaSeat(input, opts), opts)
        const got = normalizeForSearch(input, opts)
        expect(got.text, `${level} ${JSON.stringify(input)}`).toBe(model.text)
        expect(got.map).toHaveLength(got.text.length)
        // v1 pushed one entry per code point: collapse ours the same way and they are the same list.
        const perCodePoint: number[] = []
        let unit = 0
        for (const ch of got.text) {
          perCodePoint.push(got.map[unit] as number)
          unit += ch.length
        }
        expect(perCodePoint, `${level} map ${JSON.stringify(input)}`).toEqual(model.map)
      }
    }
  })

  test('SRX-06 HAMZA_SEARCH and STRICT_SEARCH are the v1 objects; DUPLICATE_CHECK gains only ignoreBidiControls', () => {
    expect(STRICT_SEARCH).toEqual({ hamza: false, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false })
    expect(HAMZA_SEARCH).toEqual({ hamza: true, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false })
    expect(DUPLICATE_CHECK).toEqual({ hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: true, ignoreBidiControls: true })
  })
})

describe('the two corrections', () => {
  test('SRX-07 similarNames ignores bidi marks: «أحمد» + U+200F is the same name as «أحمد» (corpus NM-124), for each of the twelve controls', () => {
    const records = ['أحمد', 'أحمد علي', 'محمد']
    expect(similarNames('أحمد\u200f', records, (r) => r)).toEqual(['أحمد'])
    expect(similarNames('أحمد', ['أحمد\u200f', '\u202bأحمد\u202c'], (r) => r)).toEqual(['أحمد\u200f', '\u202bأحمد\u202c'])
    for (const control of ['\u061c', '\u200e', '\u200f', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069']) {
      expect(similarNames(`اح${control}مد`, records, (r) => r), control.codePointAt(0)!.toString(16)).toEqual(['أحمد'])
    }
    // The corpus keeps the mark in the strict and default keys, and so do the v1 levels: only duplicate-check drops it.
    expect(normalizeForSearch('أحمد\u200f', HAMZA_SEARCH).text).toBe('احمد\u200f')
    expect(normalizeForSearch('أحمد\u200f', STRICT_SEARCH).text).toBe('أحمد\u200f')
    // Another level can be asked for; the stored names are returned untouched.
    expect(similarNames('أحمد\u200f', records, (r) => r, HAMZA_SEARCH)).toEqual([])
  })

  test('SRX-08 the index map has one entry per UTF-16 unit, so a highlight after an emoji lands on the right letters', () => {
    const target = '😀 أحمد'
    const r = matchText('احمد', target, DEFAULT_SEARCH)
    expect(r.ranges).toEqual([[3, 7]])
    expect(target.slice(3, 7)).toBe('أحمد')
    const n = normalizeForSearch('a😀b', DEFAULT_SEARCH)
    expect(n.text).toBe('a😀b')
    expect(n.map).toEqual([0, 1, 1, 3])
  })
})

describe('matchAll', () => {
  test('SRX-09 every occurrence is returned as a range in the original string, tashkeel and tatweel included', () => {
    const target = 'مُحَمَّد أحمد حمـدي'
    const r = matchAll('حمد', target)
    expect(r.match).toBe(true)
    expect(r.ranges.map(([s, e]) => target.slice(s, e))).toEqual(['حَمَّد', 'حمد', 'حمـد'])
    expect(matchText('حمد', target, DEFAULT_SEARCH).ranges[0]).toEqual(r.ranges[0])
  })

  test('SRX-10 occurrences do not overlap, touching ones stay separate, an empty query matches with no ranges, a miss has none', () => {
    expect(matchAll('اا', 'ااااا').ranges).toEqual([
      [0, 2],
      [2, 4],
    ])
    expect(matchAll('', 'أحمد')).toEqual({ match: true, ranges: [] })
    expect(matchAll('   ', 'أحمد')).toEqual({ match: true, ranges: [] })
    expect(matchAll('سعيد', 'أحمد')).toEqual({ match: false, ranges: [] })
    expect(matchAll('احمد', '')).toEqual({ match: false, ranges: [] })
  })

  test('SRX-11 property (seed 7, 1500 pairs): the count equals a naive scan of the normalised text and every range normalises back to the query', () => {
    const rand = mulberry32(7)
    const alphabet = [...'ابحمدسيل', 'أ', 'إ', 'ة', 'ى', '\u064e', '\u0651', '\u0640', ' ', 'a', 'B', '٣', '3', '😀', '\u200f', '\u200c', 'ی', 'ک']
    let withMatches = 0
    for (let n = 0; n < 1500; n++) {
      const target = randomString(rand, alphabet, 30)
      const query = randomString(rand, alphabet, 3)
      for (const opts of [DEFAULT_SEARCH, LENIENT_SEARCH, DUPLICATE_CHECK]) {
        const q = normalizeForSearch(query, opts).text.trim()
        const got = matchAll(query, target, opts)
        if (!q) {
          // Nothing but tatweel is a query for tatweel (FIX-07); anything else that folds to nothing is empty.
          if (query.includes('\u0640')) expect(got.match, JSON.stringify([query, target])).toBe(target.includes('\u0640'))
          else expect(got).toEqual({ match: true, ranges: [] })
          continue
        }
        const text = normalizeForSearch(target, opts).text
        let count = 0
        for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) count++
        expect(got.ranges.length, `${JSON.stringify(query)} in ${JSON.stringify(target)}`).toBe(count)
        expect(got.match).toBe(count > 0)
        let previousEnd = 0
        for (const [start, end] of got.ranges) {
          expect(start).toBeGreaterThanOrEqual(previousEnd)
          expect(end).toBeGreaterThan(start)
          expect(normalizeForSearch(target.slice(start, end), opts).text.trim()).toBe(q)
          previousEnd = end
        }
        if (count > 0) withMatches++
      }
    }
    expect(withMatches).toBeGreaterThan(300)
  })

  test('SRX-12 a range never ends between a letter and its marks, also for marks the normalisation does not remove', () => {
    // U+06E1 (Quranic small high dotless head of khah) is dropped by the fold, like every other Arabic mark (FIX-03).
    const target = 'قُل\u06e1 هُوَ'
    const r = matchAll('هو', target, DEFAULT_SEARCH)
    expect(r.ranges.map(([s, e]) => target.slice(s, e))).toEqual(['هُوَ'])
    const cut = matchAll('ق', target, DEFAULT_SEARCH)
    expect(target.slice(...(cut.ranges[0] as [number, number]))).toBe('قُ')
  })
})

describe('matchTokens and rankMatch', () => {
  test('SRX-13 every query word must match, in any order, and the ranges are merged and sorted', () => {
    const target = 'د. سامي الحلبي'
    const r = matchTokens('الحلبي سامي', target)
    expect(r.match).toBe(true)
    expect(r.ranges.map(([s, e]) => target.slice(s, e))).toEqual(['سامي', 'الحلبي'])
    expect(matchTokens('سامي حداد', target)).toEqual({ match: false, ranges: [] })
    expect(matchAll('الحلبي سامي', target).match).toBe(false)
    // Overlapping and repeated words give one range.
    expect(matchTokens('سام سامي سامي', target).ranges).toEqual([[3, 7]])
    expect(matchTokens('', target)).toEqual({ match: true, ranges: [] })
  })

  test('SRX-14 rank: exact > prefix > word-start > substring, and a shorter target first inside a class', () => {
    const rank = (target: string) => rankMatch('حمد', target)
    expect(rank('حمد').kind).toBe('exact')
    expect(rank('حمدي').kind).toBe('prefix')
    expect(rank('علي حمدي').kind).toBe('word-start')
    expect(rank('محمد').kind).toBe('substring')
    expect(rank('سعيد')).toEqual({ match: false, ranges: [], kind: null, score: 0 })
    expect(rankMatch('', 'أحمد')).toEqual({ match: true, ranges: [], kind: null, score: 0 })
    const ordered = ['محمد', 'علي حمدي', 'حمدي', 'حمد', 'محمد عبد الله', 'حمدي عبد الله'].sort((a, b) => rank(b).score - rank(a).score)
    expect(ordered).toEqual(['حمد', 'حمدي', 'حمدي عبد الله', 'علي حمدي', 'محمد', 'محمد عبد الله'])
  })

  test('SRX-15 a word after the definite article counts as a word start: «سيد» ranks «السيد» above «مسيدة»', () => {
    expect(rankMatch('سيد', 'محمد السيد').kind).toBe('word-start')
    expect(rankMatch('سيد', 'محمد مسيدة').kind).toBe('substring')
    // «ال» in the middle of a word is not an article.
    expect(rankMatch('ي', 'خالي').kind).toBe('substring')
    // Punctuation starts a word too: «(Mido)», «Al-Halabi», «د.سامي».
    expect(rankMatch('mido', 'محمد (Mido) السيد').kind).toBe('word-start')
    expect(rankMatch('halabi', 'Sami Al-Halabi').kind).toBe('word-start')
    expect(rankMatch('سامي', 'د.سامي').kind).toBe('word-start')
  })

  test('SRX-16 with several words: all at word starts is word-start, one inside a word is substring, the phrase at the start is prefix', () => {
    expect(rankMatch('عبد الله', 'عبد الله محمد').kind).toBe('prefix')
    expect(rankMatch('محمد عبد', 'عبد الله محمد').kind).toBe('word-start')
    expect(rankMatch('حمد عبد', 'عبد الله محمد').kind).toBe('substring')
    expect(rankMatch('عبد  الله', 'عبد الله').kind).toBe('exact')
  })
})

describe('the additive folds', () => {
  test('SRX-17 LENIENT_SEARCH closes the corpus v1-gap pairs (Farsi yeh, keheh, decomposed madda, lam-alef form); the v1 levels still record the gap', () => {
    const gaps = SEARCH_PAIRS.filter((p) => p[6].split(',').includes('v1-gap'))
    expect(gaps.map((p) => p[0])).toEqual(['SP-036', 'SP-037', 'SP-038', 'SP-039'])
    for (const [id, query, target] of gaps) {
      expect(matchText(query, target, LENIENT_SEARCH).match, id).toBe(true)
      expect(matchText(target, query, LENIENT_SEARCH).match, `${id} reversed`).toBe(true)
    }
    // Out-of-scope pairs stay unmatched: lenient is not fuzzy.
    for (const [id, query, target, , , , tags] of SEARCH_PAIRS) if (tags.split(',').includes('out-of-scope')) expect(matchText(query, target, LENIENT_SEARCH).match, id).toBe(false)
  })

  test('SRX-18 each fold alone: Persian and Urdu letters, presentation forms, bidi controls, zero-width characters', () => {
    const only = (extra: Partial<SearchOptions>): SearchOptions => ({ ...STRICT_SEARCH, ...extra })
    expect(normalizeForSearch('کریم ہے ۀ ھ', only({ foldPersian: true })).text).toBe('كريم هي ه ه')
    expect(normalizeForSearch('کریم', STRICT_SEARCH).text).toBe('کریم')
    expect(normalizeForSearch('\ufefb \ufef7 \ufdf2', only({ foldForms: true })).text).toBe('لا لأ الله')
    expect(normalizeForSearch('ا\u0653 و\u0654 ي\u0654 ا\u0655', only({ foldForms: true })).text).toBe('آ ؤ ئ إ')
    // The spacing form of a mark (U+FE70) is a mark, not a letter and a space.
    expect(normalizeForSearch('ب\ufe70ت', only({ foldForms: true })).text).toBe('بت')
    expect(normalizeForSearch('\u202bأحمد\u202c\u200f', only({ ignoreBidiControls: true })).text).toBe('أحمد')
    expect(normalizeForSearch('علی\u200cرضا عبد\u00adالله \u200bx\u2060y\u200d', only({ ignoreZeroWidth: true })).text).toBe('علیرضا عبدالله xy')
    // The map still points at the original characters.
    const n = normalizeForSearch('\u200fسلا\ufefbم', LENIENT_SEARCH)
    expect(n.text).toBe('سلالام')
    expect(n.map).toEqual([1, 2, 3, 4, 4, 5])
    const target = 'قال \ufefb ثم'
    expect(matchAll('لا', target).ranges).toEqual([[4, 5]])
  })

  test('SRX-19 property (seed 99, 1000 Arabic strings): with foldForms the NFD spelling matches the NFC spelling at every level, both ways (corpus rule R-SRCH-005, needs-review)', () => {
    const rand = mulberry32(99)
    const alphabet = [...'ابتحدرسعلمنهوي', 'آ', 'أ', 'ؤ', 'إ', 'ئ', 'ة', 'ى', ' ', '\u064e', '\u0651']
    let decomposable = 0
    for (let n = 0; n < 1000; n++) {
      const x = randomString(rand, alphabet, 12).trim()
      if (!x) continue
      const nfd = x.normalize('NFD')
      if (nfd !== x) decomposable++
      for (const level of [STRICT_SEARCH, DEFAULT_SEARCH, DUPLICATE_CHECK]) {
        const opts = { ...level, foldForms: true }
        expect(matchText(nfd, x, opts).match, JSON.stringify(x)).toBe(true)
        expect(matchText(x, nfd, opts).match, JSON.stringify(x)).toBe(true)
        expect(normalizeForSearch(nfd, opts).text).toBe(normalizeForSearch(x, opts).text)
      }
    }
    expect(decomposable).toBeGreaterThan(500)
  })

  test('SRX-20 property (seed 314, 3000 pairs): tolerance only adds matches — strict ⇒ default ⇒ lenient, and default ⇒ duplicate-check', () => {
    const rand = mulberry32(314)
    // «د ا» cut out of «عبد الله» is the one thing `joinAbd` loses: it is not where a person starts typing (FIX-73).
    const NO_JOIN: SearchOptions = { ...DEFAULT_SEARCH, joinAbd: false }
    let strictHits = 0
    for (let n = 0; n < 3000; n++) {
      const target = randomString(rand, ALPHABET, 14)
      // Half of the queries are cut from the target, so that matches are common.
      let query = randomString(rand, ALPHABET, 3)
      if (rand() < 0.5 && target.length > 2) {
        const units = Array.from(target)
        const from = Math.floor(rand() * units.length)
        query = units.slice(from, from + 1 + Math.floor(rand() * 3)).join('')
      }
      const strict = matchText(query, target, STRICT_SEARCH).match
      const def = matchText(query, target, HAMZA_SEARCH).match
      const lenient = matchText(query, target, NO_JOIN).match
      const duplicate = matchText(query, target, DUPLICATE_CHECK).match
      const where = `${JSON.stringify(query)} in ${JSON.stringify(target)}`
      if (strict) {
        strictHits++
        expect(def, `strict ⇒ default: ${where}`).toBe(true)
      }
      if (def) {
        expect(lenient, `default ⇒ lenient: ${where}`).toBe(true)
        expect(duplicate, `default ⇒ duplicate-check: ${where}`).toBe(true)
      }
    }
    expect(strictHits).toBeGreaterThan(500)
  })

  test('SRX-21 normalisation is a view: the input strings and the items of an index are returned as they were', () => {
    const name = 'مُحَمَّد\u200f عبد\u00a0الله'
    const copy = String(name)
    normalizeForSearch(name, LENIENT_SEARCH)
    matchAll('محمد', name)
    rankMatch('محمد', name)
    expect(name).toBe(copy)
    const records = [{ id: 1, name }]
    const index = createSearchIndex(records, (r) => r.name)
    const hit = index.search('محمد عبد')[0]
    expect(hit?.item).toBe(records[0])
    expect(hit?.item.name).toBe(copy)
    expect(name.slice(...(hit?.ranges[0] as [number, number]))).toBe('مُحَمَّد')
  })
})

describe('createSearchIndex', () => {
  const PEOPLE = NAMES.map((c) => c.text)

  test('SRX-22 property (seed 2718, 600 queries over the 102 corpus names): the index returns what a naive rankMatch scan and sort returns', () => {
    const rand = mulberry32(2718)
    const index = createSearchIndex(PEOPLE, undefined, { digits: false })
    expect(index.size).toBe(102)
    expect(index.options).toBe(LENIENT_SEARCH)
    let nonEmpty = 0
    for (let n = 0; n < 600; n++) {
      // Queries are pieces of the names, sometimes two pieces, sometimes with the hamza dropped.
      const pick = (): string => {
        const words = (PEOPLE[Math.floor(rand() * PEOPLE.length)] as string).split(/\s+/).filter(Boolean)
        const word = Array.from(words[Math.floor(rand() * words.length)] ?? '')
        const from = Math.floor(rand() * Math.max(1, word.length - 1))
        return word.slice(from, from + 1 + Math.floor(rand() * 4)).join('').replace(/[أإآ]/g, rand() < 0.5 ? 'ا' : '$&')
      }
      const query = rand() < 0.3 ? `${pick()} ${pick()}` : pick()
      if (!normalizeForSearch(query, LENIENT_SEARCH).text.trim()) continue
      const naive = PEOPLE.map((item, i) => ({ item, index: i, ...rankMatch(query, item) }))
        .filter((r) => r.match)
        .sort((a, b) => b.score - a.score || a.index - b.index)
      const got = index.search(query)
      expect(got.map((h) => [h.index, h.kind, h.score, h.ranges]), JSON.stringify(query)).toEqual(naive.map((r) => [r.index, r.kind, r.score, r.ranges]))
      expect(index.search(query, { limit: 5 }).map((h) => h.index)).toEqual(naive.slice(0, 5).map((r) => r.index))
      if (got.length > 0) nonEmpty++
    }
    expect(nonEmpty).toBeGreaterThan(400)
  })

  test('SRX-23 an empty query returns every item in its original order; limit and ranges are honoured', () => {
    const index = createSearchIndex(['ب', 'ا', 'ج'])
    expect(index.search('').map((h) => h.item)).toEqual(['ب', 'ا', 'ج'])
    expect(index.search('  ', { limit: 2 }).map((h) => [h.item, h.kind, h.score, h.ranges])).toEqual([
      ['ب', null, 0, []],
      ['ا', null, 0, []],
    ])
    expect(index.search('ا', { limit: 0 })).toEqual([])
    expect(index.search('ا', { ranges: false })[0]).toEqual({ item: 'ا', index: 1, kind: 'exact', score: 3999999, ranges: [] })
    expect(index.search('غ')).toEqual([])
  })

  test('SRX-24 a digits-only query of three digits or more finds a phone in any numeral system and through its spaces; two digits or a query with letters do not use digit matching', () => {
    const contacts = [
      { name: 'أحمد', phone: '+20 10 1234 5678' },
      { name: 'سارة', phone: '٠١١ ٢٢٢٢ ٣٣٣٣' },
    ]
    const index = createSearchIndex(contacts, (c) => `${c.name} ${c.phone}`)
    const byLocal = index.search('٠١٠١')
    expect(byLocal.map((h) => h.item.name)).toEqual(['أحمد'])
    const text = `${contacts[0]!.name} ${contacts[0]!.phone}`
    expect(text.slice(...(byLocal[0]!.ranges[0] as [number, number]))).toBe('0 10 1')
    expect(index.search('0112222').map((h) => h.item.name)).toEqual(['سارة'])
    // Two digits are an ordinary text query: they match «٠١١» as written, not «+20 10» through its space.
    expect(index.search('01').map((h) => h.item.name)).toEqual(['سارة'])
    expect(index.search('احمد 0101')).toEqual([])
    expect(createSearchIndex(contacts, (c) => `${c.name} ${c.phone}`, { digits: false }).search('0101')).toEqual([])
  })

  test('SRX-25 the level is a choice: a strict index does not fold hamza, a duplicate-check index ignores spaces', () => {
    const items = ['أحمد', 'عبد الله']
    expect(createSearchIndex(items, undefined, { search: STRICT_SEARCH }).search('احمد')).toEqual([])
    expect(createSearchIndex(items, undefined, { search: DUPLICATE_CHECK }).search('عبدالله').map((h) => [h.item, h.kind, h.ranges])).toEqual([['عبد الله', 'exact', [[0, 8]]]])
    // The index reads the array once: later changes are not seen.
    const live = ['أحمد']
    const index = createSearchIndex(live)
    live.push('أحمد علي')
    expect(index.search('احمد')).toHaveLength(1)
  })

  test('SRX-26 budget: 100 000 rows are indexed once and each keystroke is a scan — build under 5 s, a search with limit 50 under 1 s', () => {
    const first = ['أحمد', 'محمد', 'محمود', 'عبد الله', 'عبد الرحمن', 'فاطمة', 'سارة', 'إيمان', 'خالد', 'يوسف', 'Khaled', 'Sara']
    const rows: string[] = []
    for (let i = 0; i < 100_000; i++) rows.push(`${first[i % 12]} ${first[(i * 7 + 3) % 12]} ${first[(i * 5 + 1) % 12]} ${i}`)
    let t0 = performance.now()
    const index = createSearchIndex(rows)
    const build = performance.now() - t0
    expect(index.size).toBe(100_000)
    expect(build).toBeLessThan(5000)
    for (const query of ['احمد', 'ا', 'عبد الرحمن', 'خالد يوسف', '99999', 'khaled sara', 'لا يوجد']) {
      t0 = performance.now()
      const hits = index.search(query, { limit: 50 })
      const took = performance.now() - t0
      expect(took, query).toBeLessThan(1000)
      expect(hits.length).toBeLessThanOrEqual(50)
    }
    expect(index.search('99999', { limit: 50 }).map((h) => h.item)).toEqual([rows[99999]])
  })
})

describe('collation', () => {
  test('SRX-27 names.sort(compareArabic): alphabet order, hamza forms with alef, numbers by value in any numeral system', () => {
    expect(['وليد', 'أحمد', 'ب', 'إبراهيم', 'يوسف', 'ثامر'].sort(compareArabic)).toEqual(['إبراهيم', 'أحمد', 'ب', 'ثامر', 'وليد', 'يوسف'])
    expect(['ملف ١٠', 'ملف 9', 'ملف ٢', 'ملف 100'].sort(compareArabic)).toEqual(['ملف ٢', 'ملف 9', 'ملف ١٠', 'ملف 100'])
    // Never 0 for two different strings, so the order of a list is reproducible.
    expect(compareArabic('أحمد', 'احمد')).not.toBe(0)
    expect(compareArabic('أحمد', 'أحمد')).toBe(0)
    expect(compareArabic('١٠', '10')).not.toBe(0)
  })

  test('SRX-28 the fallback key sorts the same lists the same way without Intl', () => {
    const fallback = createArabicCollator({ engine: 'fallback' })
    expect(fallback.engine).toBe('fallback')
    expect(createArabicCollator().engine).toBe('intl')
    expect(['وليد', 'أحمد', 'ب', 'إبراهيم', 'يوسف', 'ثامر'].sort(fallback.compare)).toEqual(['إبراهيم', 'أحمد', 'ب', 'ثامر', 'وليد', 'يوسف'])
    expect(['ملف ١٠', 'ملف 9', 'ملف ٢', 'ملف 100'].sort(fallback.compare)).toEqual(['ملف ٢', 'ملف 9', 'ملف ١٠', 'ملف 100'])
    // Plain string comparison of the keys is the whole algorithm: usable in a database column.
    const keyed = ['ملف ١٠', 'ملف 9', 'آدم', 'ادم', 'Zed', 'أحمد', '12', '٣'].map((s) => [arabicSortKey(s), s] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    // «آ» sorts as two alefs, as in ICU's Arabic collation: «آدم» comes before «أحمد» and «ادم».
    expect(keyed.map((k) => k[1])).toEqual(['٣', '12', 'آدم', 'أحمد', 'ادم', 'ملف 9', 'ملف ١٠', 'Zed'])
    expect(['آدم', 'ادم', 'أحمد'].sort(compareArabic)).toEqual(['آدم', 'أحمد', 'ادم'])
  })

  test('SRX-29 the key ignores tashkeel, tatweel, bidi controls and zero-width characters at the first level, and different strings never share a key', () => {
    const first = (s: string) => arabicSortKey(s).split('\u0001')[0]
    expect(first('مُحَمَّد')).toBe(first('محمد'))
    expect(first('مـحـمد\u200f')).toBe(first('محمد'))
    expect(first('علی\u200cرضا')).toBe(first('عليرضا'))
    expect(first('  أحمد   علي ')).toBe(first('احمد علي'))
    expect(first('هبة')).toBe(first('هبت'))
    expect(first('ABC')).toBe(first('abc'))
    expect(arabicSortKey('مُحَمَّد')).not.toBe(arabicSortKey('محمد'))
    // Marked spelling after the bare one, both before the next word.
    expect(['محمود', 'مُحَمَّد', 'محمد'].sort(createArabicCollator({ engine: 'fallback' }).compare)).toEqual(['محمد', 'مُحَمَّد', 'محمود'])
  })

  test('SRX-30 property (seed 1234, 2000 pairs of words over the alphabet): wherever ICU sees a first-level difference, the fallback orders the pair the same way', () => {
    const rand = mulberry32(1234)
    const letters = [...'ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي']
    const icu = new Intl.Collator('ar', { sensitivity: 'base' })
    const fallback = createArabicCollator({ engine: 'fallback' })
    let decided = 0
    for (let n = 0; n < 2000; n++) {
      const a = randomString(rand, letters, 5) || 'ا'
      const b = randomString(rand, letters, 5) || 'ب'
      const expected = Math.sign(icu.compare(a, b))
      if (expected === 0) continue
      decided++
      expect(Math.sign(fallback.compare(a, b)), `${a} ? ${b}`).toBe(expected)
    }
    expect(decided).toBeGreaterThan(1500)
  })

  test('SRX-31 failure cases: an unknown locale falls back instead of throwing, and engine "fallback" never touches Intl', () => {
    const odd = createArabicCollator({ locale: 'zz-invalid-locale-tag-that-is-not-bcp47-!!' })
    expect(odd.engine).toBe('fallback')
    expect(['ب', 'ا'].sort(odd.compare)).toEqual(['ا', 'ب'])
    expect(createArabicCollator({ numeric: false }).compare('ملف 9', 'ملف 10')).toBeGreaterThan(0)
  })
})

// Defects found by running the blind-spot catalogue (docs/arabic/BLIND_SPOTS.md, section (c)) against this module.
describe('blind-spot regressions', () => {
  const key = (text: string, opts: SearchOptions) => normalizeForSearch(text, opts).text
  /** The matching key with the hamza left alone. */
  const CLEAN: SearchOptions = { ...LENIENT_SEARCH, hamza: false, alefMaqsura: false, taaMarbuta: false }

  test('FIX-01 E2: a hamza above typed on ى or on Farsi yeh is «ئ» in the matching key, with harakat in between too, and the stored spelling matches «فائز» both ways', () => {
    for (const spelling of ['فاى\u0654ز', 'فای\u0654ز', 'فاي\u0654ز', 'فاى\u0650\u0654ز']) {
      expect(key(spelling, CLEAN), JSON.stringify(spelling)).toBe('فائز')
      expect(matchAll('فائز', spelling).match).toBe(true)
      expect(matchAll(spelling, 'فائز').match).toBe(true)
    }
    // The bare letters are still themselves.
    expect(key('على', CLEAN)).toBe('على')
    // A query typed without the mark finds the stored text, as it did before the repair.
    expect(matchText('فاىز', 'فاى\u0654ز', LENIENT_SEARCH).match).toBe(true)
  })

  test('FIX-02 E5: ک ی ہ ە ۂ fold to ك ي ه ه ه in lenient search and stay as written in the v1 levels', () => {
    expect(['کریم', 'علی', 'مہا', 'فاطمە', 'فاطمہ\u0654'].map((s) => key(s, CLEAN))).toEqual(['كريم', 'علي', 'مها', 'فاطمه', 'فاطمه'])
    expect(matchAll('كريم', 'کریم').match).toBe(true)
    expect(matchAll('علی', 'علي').match).toBe(true)
    expect(key('فاطمە', HAMZA_SEARCH)).toBe('فاطمە')
  })

  test('FIX-03 T3: Quranic marks — small high signs, U+0615, U+06E1 as sukun, open tanween U+08F0, the small waw and yeh after a letter — never block a match, at any level', () => {
    expect(['لۡحَمۡد', 'قا\u0615ل', 'كتاب\u08f0', 'لَهُۥ مَا'].map((s) => key(s, STRICT_SEARCH))).toEqual(['لحمد', 'قال', 'كتاب', 'له ما'])
    for (const opts of [STRICT_SEARCH, DEFAULT_SEARCH, LENIENT_SEARCH, DUPLICATE_CHECK]) {
      expect(matchText('لحمد', 'ٱلۡحَمۡدُ لِلَّهِ', opts).match).toBe(true)
      expect(matchText('لۡحَمۡد', 'الحمد', opts).match).toBe(true)
    }
    // The highlight takes the mark of its last letter.
    const target = 'قُلۡ هُوَ'
    expect(matchText('قل', target, DEFAULT_SEARCH).ranges).toEqual([[0, 4]])
    // Every nonspacing mark of the Arabic blocks is covered, and no letter or digit is dropped with them.
    for (let cp = 0x0600; cp <= 0x08ff; cp++) {
      const ch = String.fromCodePoint(cp)
      if (!/\p{Script=Arabic}|\p{Script=Inherited}/u.test(ch) || (cp > 0x06ff && cp < 0x0890)) continue
      const kept = key(`ب${ch}ت`, STRICT_SEARCH)
      if (/\p{Mn}/u.test(ch)) expect(kept, cp.toString(16)).toBe('بت')
      else if (/[\p{Lo}\p{Nd}]/u.test(ch)) expect(kept.length, cp.toString(16)).toBe(3)
    }
  })

  test('FIX-04 H3: مسؤول finds مسئول and شؤون finds شئون, both ways, at every level that folds hamza; the seat spellings with و and ي still match', () => {
    const pairs = [['مسؤول', 'مسئول'], ['شؤون', 'شئون'], ['مَسْؤُول', 'مَسْئُول'], ['رؤوف', 'رئوف']] as const
    for (const opts of [DEFAULT_SEARCH, LENIENT_SEARCH, DUPLICATE_CHECK]) {
      for (const [a, b] of pairs) {
        expect(key(a, opts), `${a} ${b}`).toBe(key(b, opts))
        expect(matchText(a, `قسم ${b} الطلاب`, opts).match, `${a} in ${b}`).toBe(true)
        expect(matchText(b, `قسم ${a} الطلاب`, opts).match, `${b} in ${a}`).toBe(true)
      }
      expect(key('فائز', opts)).toBe(key('فايز', opts))
      expect(key('مسؤول', opts)).toBe(key('مسوول', opts))
    }
    expect(key('مسؤول', STRICT_SEARCH)).not.toBe(key('مسئول', STRICT_SEARCH))
    expect(createSearchIndex(['الطلاب', 'شئون الطلاب']).search('شؤون').map((h) => [h.item, h.kind, h.ranges])).toEqual([['شئون الطلاب', 'prefix', [[0, 4]]]])
    expect(rankMatch('مسؤول', 'مسئول').kind).toBe('exact')
    // Only this pair of spellings: words that differ in their letters stay apart, and so does a word boundary.
    for (const [a, b] of [['سماء', 'سمك'], ['بئر', 'بؤر'], ['لئيم', 'لؤيم'], ['سئل', 'سؤل']] as const) expect(key(a, DEFAULT_SEARCH), `${a} ${b}`).not.toBe(key(b, DEFAULT_SEARCH))
    expect(key('هانئ وليد', DEFAULT_SEARCH)).toBe('هاني وليد')
    expect(key('هانئ وليد', DUPLICATE_CHECK)).toBe('هانيوليد')
  })

  test('FIX-05 H3: typing مسئول letter by letter finds it at every keystroke, and what v1 found (مسيول) is still found, by every entry point', () => {
    const target = 'رقم المسئول'
    const index = createSearchIndex([target])
    for (const query of ['م', 'مس', 'مسئ', 'مسئو', 'مسئول', 'مسيول', 'مسوول', 'مسؤول', 'المسئ']) {
      expect(matchText(query, target, DEFAULT_SEARCH).match, query).toBe(true)
      expect(matchAll(query, target).match, query).toBe(true)
      expect(matchTokens(`${query} رقم`, target).match, query).toBe(true)
      expect(rankMatch(query, target).kind, query).toBe('word-start')
      const [start, end] = index.search(query)[0]?.ranges[0] as [number, number]
      expect(end - start, query).toBe(query.length)
    }
  })

  test('FIX-06 property (seed 20261224, 3000 pairs over و ؤ ئ ي ء and letters): whatever arabic.search.v1 matched is still matched, by matchText and by the index', () => {
    const rand = mulberry32(20261224)
    const alphabet = [...'وؤئيمسل', 'ئو', 'ؤو', 'ء', ' ', '\u064f', '\u0640']
    let v1Hits = 0
    let more = 0
    for (let n = 0; n < 3000; n++) {
      const target = randomString(rand, alphabet, 10)
      const query = randomString(rand, alphabet, 3)
      for (const opts of [DEFAULT_SEARCH, DUPLICATE_CHECK]) {
        const q = v1Normalize(query, opts).text.trim()
        if (!q) continue
        const v1 = v1Normalize(target, opts).text.includes(q)
        const now = matchText(query, target, opts).match
        if (v1) {
          v1Hits++
          expect(now, `${query} in ${target}`).toBe(true)
          expect(createSearchIndex([target], undefined, { search: opts }).search(query).length, `${query} in ${target}`).toBe(1)
        } else if (now) more++
      }
    }
    expect(v1Hits).toBeGreaterThan(500)
    expect(more).toBeGreaterThan(10)
  })

  test('FIX-07 a query of only «ء» or only tatweel is a query for that character: it finds the texts that contain it and nothing else', () => {
    const names = ['علاء', 'علا', 'محـمد', 'محمد', 'هناء سماء', 'Ahmed']
    for (const opts of [DEFAULT_SEARCH, LENIENT_SEARCH, DUPLICATE_CHECK]) {
      expect(names.filter((n) => matchText('ء', n, opts).match)).toEqual(['علاء', 'هناء سماء'])
      expect(names.filter((n) => matchText('ـ', n, opts).match)).toEqual(['محـمد'])
      expect(names.filter((n) => rankMatch('ء', n, opts).match)).toEqual(['علاء', 'هناء سماء'])
    }
    expect(names.filter((n) => matchText('ـ', n, STRICT_SEARCH).match)).toEqual(['محـمد'])
    expect(matchAll('ء', 'هناء سماء').ranges).toEqual([[3, 4], [8, 9]])
    expect(matchAll('ـ', 'محـــمد').ranges).toEqual([[2, 5]])
    expect(matchTokens(' ء ', 'هناء سماء').ranges).toEqual([[3, 4], [8, 9]])
    const index = createSearchIndex(names)
    expect(index.search('ء').map((h) => h.item)).toEqual(['علاء', 'هناء سماء'])
    expect(index.search('ــ').map((h) => h.item)).toEqual(['محـمد'])
    expect(index.search('ﺀ').map((h) => h.item)).toEqual(['علاء', 'هناء سماء'])
    // Next to letters both are still ignored, and an empty query still returns everything.
    expect(matchText('شيء', 'شي', DEFAULT_SEARCH).match).toBe(true)
    expect(index.search('محـمد')).toHaveLength(2)
    expect(index.search('')).toHaveLength(6)
  })

  test('FIX-08 ZWNJ, RLM and Quranic marks inside the query or the text do not block a match, and the range covers the original characters', () => {
    for (const [query, target] of [['محمد', 'مح\u200fمد'], ['مح\u200cمد', 'محمد'], ['عليرضا', 'علی\u200cرضا'], ['الحمد', 'ٱلۡحَمۡدُ']] as const) {
      expect(matchAll(query, target).ranges, JSON.stringify([query, target])).toEqual([[0, target.length]])
      expect(createSearchIndex([target]).search(query)).toHaveLength(1)
    }
  })

  test('FIX-09 H4 and N4: similarNames does not warn about علاء for علا, هناء for هنا or آل سعود for السعود, and still warns for the spellings of one name', () => {
    const similar = (name: string, records: string[]) => similarNames(name, records, (r) => r)
    expect(similar('علاء', ['علا', 'علاء', 'عَلاء'])).toEqual(['علاء', 'عَلاء'])
    expect(similar('هنا', ['هناء'])).toEqual([])
    expect(similar('آل سعود', ['السعود', 'آل سعود', 'ال سعود', 'آلِ  سعود'])).toEqual(['آل سعود', 'ال سعود', 'آلِ  سعود'])
    expect(similar('سالم الحمدان', ['سالم آل حمدان', 'سالم الحمدان'])).toEqual(['سالم الحمدان'])
    expect(similar('مؤمن علي', ['مومن على'])).toEqual(['مومن على'])
    expect(similar('عبد الرءوف', ['عبدالرءوف'])).toEqual(['عبدالرءوف'])
    expect(similar('عبد الرؤوف', ['عبدالرئوف'])).toEqual(['عبدالرئوف'])
  })

  test('FIX-23 H3: a query with two readings highlights every spelling in the text, whichever comes first', () => {
    expect(matchAll('مسئول', 'مسيول مسوول مسئول').ranges).toEqual([[0, 5], [6, 11], [12, 17]])
    expect(matchText('مسئول', 'مسيول مسوول', LENIENT_SEARCH).ranges).toEqual([[0, 5]])
  })
})
