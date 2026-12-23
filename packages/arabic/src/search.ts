/**
 * arabic.search.v1 — tolerant matching that never alters stored text.
 * Normalization produces an index map back to the original string so matches can be highlighted.
 *
 * v1 (unchanged contract): `normalizeForSearch`, `matchText`, `similarNames`, `matchDigits` and the three named
 * levels `STRICT_SEARCH`, `DEFAULT_SEARCH`, `DUPLICATE_CHECK`.
 * Additive: four optional folds on `SearchOptions`, the level `LENIENT_SEARCH`, `matchAll`, `matchTokens`,
 * `rankMatch`, `createSearchIndex` and the collation helpers `compareArabic`, `createArabicCollator`,
 * `arabicSortKey`. This flat module has no folder of its own, so its notes live here and in search.test.ts.
 *
 * Smallest correct usage (test SRX-01 runs exactly this):
 *
 *   import { createSearchIndex } from '@hayzo/arabic'
 *   const people = createSearchIndex(['محمد أحمد', 'أحمد', 'أَحْمَد Khaled', 'سامي الحلبي'])
 *   people.search('احمد')   // أحمد (exact), أَحْمَد Khaled (prefix, ranges [[0, 7]]), محمد أحمد (word-start)
 *   people.search('سامی')   // typed with U+06CC on a Persian layout: still finds «سامي الحلبي»
 *
 * Two corrections to v1, both recorded in search.test.ts:
 *  - `DUPLICATE_CHECK` ignores the twelve bidi control characters, so `similarNames` reports «أحمد» for a name
 *    pasted as «أحمد» + U+200F (corpus fixture names NM-124). The corpus strips the marks at the duplicate-check
 *    level only; strict and default keep them, and so do `STRICT_SEARCH` and `DEFAULT_SEARCH` here.
 *  - `Normalized.map` has one entry per UTF-16 unit of `text`. v1 pushed one entry per code point, which shifted
 *    every highlight range after an emoji or any other astral character.
 *
 * Added in review (search.review.test.ts, SRX-32 to SRX-40): `matchAll` merges occurrences that fall inside one
 * expanded character («ل» twice in «ﷲ») so ranges never repeat; a word start is not taken after the second half
 * of a surrogate pair or after a combining mark; `arabicSortKey` sorts presentation forms as the letters they
 * draw; normalisation and the sort key are linear in the length of the text (a 1.1 MB document took 25–43 s
 * before, about 0.15 s after, in one unrecorded measurement on the review container).
 */
import { normalizeDigits } from './digits'

export interface SearchOptions {
  /** أ إ آ ٱ → ا ، ؤ → و ، ئ → ي ، ء ignored */
  hamza: boolean
  /** ى → ي */
  alefMaqsura: boolean
  /** ة → ه */
  taaMarbuta: boolean
  /** عبد الرحمن ≈ عبدالرحمن */
  ignoreSpaces: boolean
  /**
   * Letters typed on a Persian or Urdu layout for an Arabic word: ک → ك ، ی ے → ي ، ہ ۀ ھ → ه.
   * Off in the v1 levels. Lossy for Persian and Urdu text, where these are the correct letters.
   */
  foldPersian?: boolean
  /**
   * Unicode forms of the same Arabic letter: presentation forms (U+FB50–FDFF, U+FE70–FEFC, e.g. ﻻ → لا) are
   * expanded, and a letter followed by a combining madda or hamza (U+0653–0655) becomes the composed letter
   * (ا + U+0653 → آ), so decomposed and composed spellings compare equal at every level. Off in the v1 levels.
   * Latin letters with combining accents are left as they are.
   */
  foldForms?: boolean
  /** Ignore the twelve bidi controls (U+061C, U+200E, U+200F, U+202A–202E, U+2066–2069). */
  ignoreBidiControls?: boolean
  /**
   * Ignore ZWSP, ZWNJ, ZWJ, WORD JOINER and the soft hyphen. Lossy for Persian, where ZWNJ separates morphemes.
   * U+FEFF is not in the list: it is whitespace at every level, as in v1.
   */
  ignoreZeroWidth?: boolean
}

export const DEFAULT_SEARCH: SearchOptions = { hamza: true, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false }
export const STRICT_SEARCH: SearchOptions = { hamza: false, alefMaqsura: false, taaMarbuta: false, ignoreSpaces: false }
export const DUPLICATE_CHECK: SearchOptions = { hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: true, ignoreBidiControls: true }
/**
 * `DEFAULT_SEARCH` plus the four additive folds: what a search box or combobox wants when the query may come from
 * a Persian keyboard, a paste with invisible marks, or a legacy system that stored presentation forms.
 * The default of `matchAll`, `matchTokens`, `rankMatch` and `createSearchIndex`.
 */
export const LENIENT_SEARCH: SearchOptions = {
  hamza: true,
  alefMaqsura: false,
  taaMarbuta: false,
  ignoreSpaces: false,
  foldPersian: true,
  foldForms: true,
  ignoreBidiControls: true,
  ignoreZeroWidth: true,
}

const DIACRITICS = /[\u064b-\u065f\u0670\u0640]/ // tashkeel, superscript alef, tatweel

export interface Normalized {
  text: string
  /** map[i] = index in the original string of the character that produced UTF-16 unit i of `text` */
  map: number[]
}

function isSearchSpace(cp: number): boolean {
  // The set JavaScript's \s matches, which is what v1 tested with.
  return (
    cp === 0x20 ||
    (cp >= 0x09 && cp <= 0x0d) ||
    cp === 0xa0 ||
    cp === 0x1680 ||
    (cp >= 0x2000 && cp <= 0x200a) ||
    cp === 0x2028 ||
    cp === 0x2029 ||
    cp === 0x202f ||
    cp === 0x205f ||
    cp === 0x3000 ||
    cp === 0xfeff
  )
}

function isBidiControl(cp: number): boolean {
  return cp === 0x200e || cp === 0x200f || cp === 0x061c || (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069)
}

function isZeroWidth(cp: number): boolean {
  return cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0x2060 || cp === 0x00ad
}

function isPresentationForm(cp: number): boolean {
  return (cp >= 0xfb50 && cp <= 0xfdcf) || (cp >= 0xfdf0 && cp <= 0xfdff) || (cp >= 0xfe70 && cp <= 0xfefc)
}

/** Combining madda and hamza: `foldForms` composes them with the letter before them. */
function isComposingMark(cp: number): boolean {
  return cp >= 0x0653 && cp <= 0x0655
}

function foldPersianLetter(cp: number): number {
  switch (cp) {
    case 0x06a9: // ک KEHEH
      return 0x0643
    case 0x06cc: // ی FARSI YEH
    case 0x06d2: // ے YEH BARREE
      return 0x064a
    case 0x06c1: // ہ HEH GOAL
    case 0x06c0: // ۀ HEH WITH YEH ABOVE
    case 0x06be: // ھ HEH DOACHASHMEE
      return 0x0647
    default:
      return cp
  }
}

/** Shared by every entry point. `map` is filled only when asked for: the index keeps text alone. */
function fold(input: string, opts: SearchOptions, wantMap: boolean): Normalized {
  let text = ''
  const map: number[] = []
  const { hamza, alefMaqsura, taaMarbuta, ignoreSpaces } = opts
  const persian = opts.foldPersian === true
  const forms = opts.foldForms === true
  const noBidi = opts.ignoreBidiControls === true
  const noZeroWidth = opts.ignoreZeroWidth === true
  const n = input.length

  // Whether `text` ends with a space is tracked here: reading the last unit of a string that is being built by
  // concatenation makes the engine flatten it every time, which is quadratic on a long document.
  let endsWithSpace = false
  const emit = (s: string, index: number): void => {
    text += s
    if (s !== '') endsWithSpace = false
    if (wantMap) for (let k = 0; k < s.length; k++) map.push(index)
  }
  const space = (index: number): void => {
    if (ignoreSpaces) return
    if (endsWithSpace) return
    emit(' ', index)
    endsWithSpace = true
  }
  /** One code point through the v1 pipeline. */
  const one = (cpIn: number, index: number): void => {
    let cp = cpIn
    if (cp < 0x80) {
      if (cp === 0x20 || (cp >= 0x09 && cp <= 0x0d)) space(index)
      else emit(String.fromCharCode(cp >= 0x41 && cp <= 0x5a ? cp + 32 : cp), index)
      return
    }
    if (cp >= 0x0600 && cp <= 0x06ff) {
      // The Arabic block has no letter case.
      if ((cp >= 0x064b && cp <= 0x065f) || cp === 0x0670 || cp === 0x0640) return
      if (cp >= 0x0660 && cp <= 0x0669) return emit(String.fromCharCode(0x30 + cp - 0x0660), index)
      if (cp >= 0x06f0 && cp <= 0x06f9) return emit(String.fromCharCode(0x30 + cp - 0x06f0), index)
      if (persian) cp = foldPersianLetter(cp)
      if (hamza) {
        if (cp === 0x0623 || cp === 0x0625 || cp === 0x0622 || cp === 0x0671) cp = 0x0627
        else if (cp === 0x0624) cp = 0x0648
        else if (cp === 0x0626) cp = 0x064a
        else if (cp === 0x0621) return
      }
      if (alefMaqsura && cp === 0x0649) cp = 0x064a
      if (taaMarbuta && cp === 0x0629) cp = 0x0647
      emit(String.fromCharCode(cp), index)
      return
    }
    if (isSearchSpace(cp)) return space(index)
    emit(String.fromCodePoint(cp).toLowerCase(), index)
  }

  let i = 0
  while (i < n) {
    let cp = input.codePointAt(i) as number
    const index = i
    i += cp > 0xffff ? 2 : 1
    if (cp < 0x80) {
      one(cp, index)
      continue
    }
    if (noBidi && isBidiControl(cp)) continue
    if (noZeroWidth && isZeroWidth(cp)) continue
    if (forms) {
      if (isPresentationForm(cp)) {
        const expanded = String.fromCodePoint(cp).normalize('NFKC')
        // U+FE70–FE7F are spacing forms of marks: NFKC writes them as a space plus the mark.
        const dropSpaces = cp >= 0xfe70 && cp <= 0xfe7f
        for (const part of expanded) {
          const partCp = part.codePointAt(0) as number
          if (dropSpaces && partCp === 0x20) continue
          one(partCp, index)
        }
        continue
      }
      // A madda or hamza mark composes with the letter even when harakat stand between them (in NFD the shadda
      // of «ئّ» comes first). Nothing is consumed here: every mark is dropped later by the v1 pipeline.
      let j = i
      while (j < n) {
        const next = input.charCodeAt(j)
        if (isComposingMark(next)) {
          const composed = (String.fromCodePoint(cp) + input.charAt(j)).normalize('NFC')
          const composedCp = composed.codePointAt(0) as number
          if (composed.length === (composedCp > 0xffff ? 2 : 1)) cp = composedCp
          break
        }
        if (!((next >= 0x064b && next <= 0x0652) || next === 0x0670)) break
        j++
      }
    }
    one(cp, index)
  }
  return { text, map }
}

export function normalizeForSearch(input: string, opts: SearchOptions): Normalized {
  return fold(input, opts, true)
}

export interface MatchResult {
  match: boolean
  /** [start, end) ranges in the original string */
  ranges: Array<[number, number]>
}

export function matchText(query: string, target: string, opts: SearchOptions): MatchResult {
  const q = normalizeForSearch(query, opts).text.trim()
  if (!q) return { match: true, ranges: [] }
  const t = normalizeForSearch(target, opts)
  const at = t.text.indexOf(q)
  if (at < 0) return { match: false, ranges: [] }
  const start = t.map[at] ?? 0
  const lastIdx = t.map[at + q.length - 1] ?? start
  // extend end past the last matched char and any trailing combining marks
  let end = lastIdx + ((target.codePointAt(lastIdx) ?? 0) > 0xffff ? 2 : 1)
  while (end < target.length && DIACRITICS.test(target.charAt(end))) end++
  return { match: true, ranges: [[start, end]] }
}

/**
 * Similar identities to show as a warning before adding a record. Never merges anything.
 * Compared at the duplicate-check level, which ignores bidi controls: a name pasted with a trailing U+200F is the
 * same name. Pass `opts` to compare at another level.
 */
export function similarNames<T>(name: string, records: T[], getName: (r: T) => string, opts: SearchOptions = DUPLICATE_CHECK): T[] {
  const n = fold(name, opts, false).text.trim()
  if (n.length < 3) return []
  return records.filter((r) => fold(getName(r), opts, false).text.trim() === n)
}

/**
 * Digits-only matching for phone numbers and codes: the query matches when its digits, in any numeral
 * system, appear in the target's digits, ignoring spaces, «+» and dashes. At least 3 digits, so a single
 * digit does not match every record. For Egypt, «010…» matches «+20 10 …» because the digits of the
 * international form are «2» followed by the national number.
 */
export function matchDigits(query: string, target: string, minDigits = 3): boolean {
  const q = normalizeDigits(query).text.replace(/\D/g, '')
  if (q.length < minDigits || /[^\d\s+\-()\u00a0\u202f]/.test(normalizeDigits(query).text)) return false
  return normalizeDigits(target).text.replace(/\D/g, '').includes(q)
}

// ------------------------------------------------------------------------------------------------------------
// Every match, tokens, rank
// ------------------------------------------------------------------------------------------------------------

const MARK = /\p{M}/u

/** [start, end) in the original for `len` normalised units at `at`; the end takes the marks of the last letter. */
function rangeAt(t: Normalized, target: string, at: number, len: number): [number, number] {
  const start = t.map[at] ?? 0
  const lastIdx = t.map[at + len - 1] ?? start
  let end = lastIdx + ((target.codePointAt(lastIdx) ?? 0) > 0xffff ? 2 : 1)
  while (end < target.length) {
    const ch = target.charAt(end)
    if (!DIACRITICS.test(ch) && !MARK.test(ch)) break
    end++
  }
  return [start, end]
}

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length < 2) return ranges
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const out: Array<[number, number]> = []
  for (const r of ranges) {
    const last = out[out.length - 1]
    if (last && r[0] <= last[1]) {
      if (r[1] > last[1]) last[1] = r[1]
    } else out.push([r[0], r[1]])
  }
  return out
}

/** Query words after normalisation, in query order, without repeats. */
function queryTokens(query: string, opts: SearchOptions): string[] {
  const out: string[] = []
  for (const raw of query.split(/\s+/u)) {
    if (!raw) continue
    const token = fold(raw, opts, false).text.trim()
    if (token && !out.includes(token)) out.push(token)
  }
  return out
}

/**
 * Every occurrence of the query in the target, left to right and not overlapping, as [start, end) ranges in the
 * ORIGINAL target string: one range per occurrence, so two occurrences that touch stay two ranges. Occurrences
 * that fall inside the same original character (a ligature the folds expand) share one range.
 * The query is one phrase; for word-by-word matching use `matchTokens`.
 * An empty query matches with no ranges, like `matchText`.
 */
export function matchAll(query: string, target: string, opts: SearchOptions = LENIENT_SEARCH): MatchResult {
  const q = fold(query, opts, false).text.trim()
  if (!q) return { match: true, ranges: [] }
  const t = fold(target, opts, true)
  const ranges: Array<[number, number]> = []
  let from = 0
  for (;;) {
    const at = t.text.indexOf(q, from)
    if (at < 0) break
    const range = rangeAt(t, target, at, q.length)
    const last = ranges[ranges.length - 1]
    // Two occurrences inside one expanded character («ل» twice in «ﷲ») are one stretch of the original.
    if (last && range[0] < last[1]) {
      if (range[1] > last[1]) last[1] = range[1]
    } else ranges.push(range)
    from = at + q.length
  }
  return { match: ranges.length > 0, ranges }
}

/**
 * Word-by-word matching for search boxes: every word of the query must occur in the target, in any order.
 * «الحلبي سامي» finds «سامي الحلبي». Ranges cover every occurrence of every word, merged and sorted.
 */
export function matchTokens(query: string, target: string, opts: SearchOptions = LENIENT_SEARCH): MatchResult {
  const tokens = queryTokens(query, opts)
  if (tokens.length === 0) return { match: true, ranges: [] }
  const t = fold(target, opts, true)
  const ranges: Array<[number, number]> = []
  for (const token of tokens) {
    let from = 0
    let found = false
    for (;;) {
      const at = t.text.indexOf(token, from)
      if (at < 0) break
      found = true
      ranges.push(rangeAt(t, target, at, token.length))
      from = at + token.length
    }
    if (!found) return { match: false, ranges: [] }
  }
  return { match: true, ranges: mergeRanges(ranges) }
}

export type MatchKind = 'exact' | 'prefix' | 'word-start' | 'substring'

export interface RankedMatch extends MatchResult {
  /** Best class the match reaches; null when it does not match or the query is empty. */
  kind: MatchKind | null
  /**
   * Higher is better; 0 when there is no match or no query. Classes never overlap
   * (exact > prefix > word-start > substring) and inside a class a shorter target scores higher.
   * Compare scores; do not read meaning into the number.
   */
  score: number
}

const KIND_BY_CLASS: readonly (MatchKind | null)[] = [null, 'substring', 'word-start', 'prefix', 'exact']
const CLASS_STEP = 1_000_000

/** Marks count: in «café» typed as e + U+0301 the «s» of «cafés» is not at a word start. */
const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u

function isWordUnit(text: string, at: number): boolean {
  const code = text.charCodeAt(at)
  if (code < 0x80) return (code >= 0x61 && code <= 0x7a) || (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a)
  // The second half of a surrogate pair stands for its whole character.
  if (code >= 0xdc00 && code <= 0xdfff && at > 0) return WORD_CHAR.test(String.fromCodePoint(text.codePointAt(at - 1) as number))
  return WORD_CHAR.test(text.charAt(at))
}

/**
 * True when `at` starts a word of the normalised text: the first unit, after a non-word unit, or right after a
 * word-initial definite article «ال» — an Arabic reader looks for «السيد» under «سيد».
 */
function isWordStart(text: string, at: number): boolean {
  if (at === 0 || !isWordUnit(text, at - 1)) return true
  if (at >= 2 && text.charCodeAt(at - 1) === 0x0644 && text.charCodeAt(at - 2) === 0x0627) return at === 2 || !isWordUnit(text, at - 3)
  return false
}

/** 0 no match, 1 substring, 2 word-start, 3 prefix, 4 exact. `text` is normalised and trimmed. */
function classify(tokens: readonly string[], phrase: string, text: string): number {
  if (text === phrase) return 4
  if (text.startsWith(phrase)) return 3
  let cls = 2
  for (const token of tokens) {
    let at = text.indexOf(token)
    if (at < 0) return 0
    if (cls === 2) {
      let wordStart = false
      while (at >= 0) {
        if (isWordStart(text, at)) {
          wordStart = true
          break
        }
        at = text.indexOf(token, at + 1)
      }
      if (!wordStart) cls = 1
    }
  }
  return cls
}

function scoreOf(cls: number, length: number): number {
  return cls === 0 ? 0 : cls * CLASS_STEP - Math.min(length, CLASS_STEP - 1)
}

/**
 * `matchTokens` plus a rank for ordering results in a combobox or a search list:
 * exact > prefix > word-start > substring, and a shorter target first inside each class.
 */
export function rankMatch(query: string, target: string, opts: SearchOptions = LENIENT_SEARCH): RankedMatch {
  const tokens = queryTokens(query, opts)
  if (tokens.length === 0) return { match: true, ranges: [], kind: null, score: 0 }
  const text = fold(target, opts, false).text.trim()
  const cls = classify(tokens, tokens.join(opts.ignoreSpaces ? '' : ' '), text)
  if (cls === 0) return { match: false, ranges: [], kind: null, score: 0 }
  return { match: true, ranges: matchTokens(query, target, opts).ranges, kind: KIND_BY_CLASS[cls] ?? null, score: scoreOf(cls, text.length) }
}

// ------------------------------------------------------------------------------------------------------------
// Precomputed index
// ------------------------------------------------------------------------------------------------------------

export interface SearchIndexOptions {
  /** Tolerance level. Default `LENIENT_SEARCH`. */
  search?: SearchOptions
  /**
   * Also match a digits-only query of at least three digits against the digits of the text, in any numeral
   * system and through spaces, «+» and dashes (the `matchDigits` rule). Default true.
   */
  digits?: boolean
}

export interface SearchQueryOptions {
  /** Keep only the best `limit` hits. Default: all. */
  limit?: number
  /** Compute highlight ranges for the returned hits. Default true; turn off when the list does not highlight. */
  ranges?: boolean
}

export interface SearchHit<T> {
  item: T
  /** Position of the item in the array the index was built from. */
  index: number
  /** null for an empty query (every item is returned in its original order). */
  kind: MatchKind | null
  score: number
  /** [start, end) ranges in the item's ORIGINAL text. */
  ranges: Array<[number, number]>
}

export interface SearchIndex<T> {
  /** Number of items. */
  readonly size: number
  /** The tolerance level the index was built with. */
  readonly options: SearchOptions
  /** Best hits first: by score, then by original position. */
  search(query: string, options?: SearchQueryOptions): SearchHit<T>[]
}

function digitsOf(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (c >= 0x30 && c <= 0x39) out += text.charAt(i)
    else if (c >= 0x0660 && c <= 0x0669) out += String.fromCharCode(0x30 + c - 0x0660)
    else if (c >= 0x06f0 && c <= 0x06f9) out += String.fromCharCode(0x30 + c - 0x06f0)
  }
  return out
}

/** Range from the first to the last digit of the first occurrence of `digits` in the digits of `text`. */
function digitRange(text: string, digits: string): Array<[number, number]> {
  let all = ''
  const at: number[] = []
  for (let i = 0; i < text.length; i++) {
    const d = digitsOf(text.charAt(i))
    if (d) {
      all += d
      at.push(i)
    }
  }
  const found = all.indexOf(digits)
  if (found < 0) return []
  const start = at[found] ?? 0
  const end = (at[found + digits.length - 1] ?? start) + 1
  return [[start, end]]
}

/**
 * Normalises every item once so that each query is a plain substring scan: build it when the list arrives, call
 * `search` on every keystroke. The items array is read at build time; later changes to it are not seen.
 * The text of an item is never changed: hits carry the original item and ranges into its original text.
 */
export function createSearchIndex<T extends string>(items: readonly T[], getText?: (item: T) => string, options?: SearchIndexOptions): SearchIndex<T>
export function createSearchIndex<T>(items: readonly T[], getText: (item: T) => string, options?: SearchIndexOptions): SearchIndex<T>
export function createSearchIndex<T>(items: readonly T[], getText?: (item: T) => string, options: SearchIndexOptions = {}): SearchIndex<T> {
  const opts = options.search ?? LENIENT_SEARCH
  const withDigits = options.digits !== false
  const textOf = getText ?? ((item: T) => String(item))
  const size = items.length
  const list = items.slice()
  const keys: string[] = new Array<string>(size)
  for (let i = 0; i < size; i++) keys[i] = fold(textOf(list[i] as T), opts, false).text.trim()
  let digitKeys: string[] | null = null

  const hit = (index: number, cls: number, score: number, query: string, wantRanges: boolean, digits: string | null): SearchHit<T> => {
    const item = list[index] as T
    let ranges: Array<[number, number]> = []
    if (wantRanges && cls > 0) {
      const original = textOf(item)
      ranges = matchTokens(query, original, opts).ranges
      if (ranges.length === 0 && digits) ranges = digitRange(original, digits)
    }
    return { item, index, kind: KIND_BY_CLASS[cls] ?? null, score, ranges }
  }

  return {
    size,
    options: opts,
    search(query, queryOptions = {}) {
      const limit = queryOptions.limit === undefined ? size : Math.max(0, Math.floor(queryOptions.limit))
      const wantRanges = queryOptions.ranges !== false
      const tokens = queryTokens(query, opts)
      if (tokens.length === 0) {
        const all: SearchHit<T>[] = []
        for (let i = 0; i < size && all.length < limit; i++) all.push(hit(i, 0, 0, query, false, null))
        return all
      }
      const phrase = tokens.join(opts.ignoreSpaces ? '' : ' ')
      let digits: string | null = null
      if (withDigits) {
        const plain = normalizeDigits(query).text
        const d = plain.replace(/\D/g, '')
        if (d.length >= 3 && !/[^\d\s+\-()\u00a0\u202f]/.test(plain)) digits = d
      }
      if (digits && !digitKeys) {
        digitKeys = new Array<string>(size)
        for (let i = 0; i < size; i++) digitKeys[i] = digitsOf(textOf(list[i] as T))
      }
      const found: number[] = []
      const scores: number[] = []
      const classes: number[] = []
      for (let i = 0; i < size; i++) {
        const key = keys[i] as string
        let cls = classify(tokens, phrase, key)
        if (cls === 0 && digits && digitKeys && (digitKeys[i] as string).includes(digits)) cls = 1
        if (cls === 0) continue
        found.push(found.length)
        scores.push(scoreOf(cls, key.length))
        classes.push(i * 8 + cls)
      }
      // `found` holds positions into scores/classes; ties keep the original order because positions ascend.
      found.sort((a, b) => (scores[b] as number) - (scores[a] as number) || a - b)
      const out: SearchHit<T>[] = []
      for (let k = 0; k < found.length && out.length < limit; k++) {
        const pos = found[k] as number
        const packed = classes[pos] as number
        out.push(hit(Math.floor(packed / 8), packed % 8, scores[pos] as number, query, wantRanges, digits))
      }
      return out
    },
  }
}

// ------------------------------------------------------------------------------------------------------------
// Collation
// ------------------------------------------------------------------------------------------------------------

/**
 * Primary alphabet of the fallback key, in the order ICU's `ar` collation gives these letters (probed on
 * ICU 78.3 / CLDR 48): hamza forms sort with alef, taa marbuta with taa, alef maqsura and Farsi yeh with yaa.
 */
const SORT_ALPHABET = 'اٱبپتثجچحخدذرزژسشصضطظعغفڤقكکگلمنهوي'
const SORT_FOLD: Readonly<Record<string, string>> = { ء: 'ا', أ: 'ا', ؤ: 'ا', إ: 'ا', ئ: 'ا', آ: 'اا', ة: 'ت', ى: 'ي', ی: 'ي' }
const SORT_WEIGHT_BASE = 0x41

let sortWeights: Map<string, string> | null = null

function weightOf(letter: string): string | undefined {
  if (!sortWeights) {
    sortWeights = new Map()
    let rank = 0
    for (const ch of SORT_ALPHABET) sortWeights.set(ch, String.fromCharCode(SORT_WEIGHT_BASE + rank++))
    for (const [from, to] of Object.entries(SORT_FOLD)) {
      let w = ''
      for (const ch of to) w += sortWeights.get(ch) ?? ''
      sortWeights.set(from, w)
    }
  }
  return sortWeights.get(letter)
}

const PRESENTATION_FORMS = /[\ufb50-\ufdcf\ufdf0-\ufdff\ufe70-\ufefc]/
const PRESENTATION_FORMS_ALL = /[\ufb50-\ufdcf\ufdf0-\ufdff\ufe70-\ufefc]/g

function expandPresentationForm(ch: string): string {
  const expanded = ch.normalize('NFKC')
  // U+FE70–FE7F are spacing forms of marks: NFKC writes them as a space plus the mark.
  const cp = ch.charCodeAt(0)
  return cp >= 0xfe70 && cp <= 0xfe7f ? expanded.replace(/ /g, '') : expanded
}

const PUNCT_OR_SYMBOL = /[\p{P}\p{S}]/u
const LATIN_LETTER = /\p{Script=Latin}/u
const ARABIC_LETTER = /\p{Script=Arabic}/u

/**
 * A sort key that orders Arabic text sensibly under plain string comparison (`a < b`), for places where
 * `Intl.Collator` is not available: a database column, a worker without ICU data, a build step.
 *
 * Order: whitespace, punctuation and symbols, numbers by value (any numeral system), Arabic letters in alphabet
 * order, Latin letters without case, everything else by code point. Tashkeel, tatweel, bidi controls and
 * zero-width characters are ignored at the first level. Ties are broken by the original string, so two different
 * strings never get the same key. The key is longer than the text and is not meant to be shown.
 */
export function arabicSortKey(original: string): string {
  let key = ''
  // Presentation forms sort as the letters they draw («ﻻ» with «لا»), as they do in ICU.
  const text = PRESENTATION_FORMS.test(original) ? original.replace(PRESENTATION_FORMS_ALL, expandPresentationForm) : original
  const n = text.length
  // Tracked instead of reading the last unit of the growing key, which is quadratic on a long text.
  let keyEndsWithSpace = false
  let i = 0
  while (i < n) {
    const cp = text.codePointAt(i) as number
    const ch = String.fromCodePoint(cp)
    i += ch.length
    if (isSearchSpace(cp)) {
      if (cp === 0xfeff) continue
      if (!keyEndsWithSpace) key += ' '
      keyEndsWithSpace = true
      continue
    }
    if (isBidiControl(cp) || isZeroWidth(cp) || DIACRITICS.test(ch) || MARK.test(ch)) continue
    keyEndsWithSpace = false
    const digit = digitsOf(ch)
    if (digit) {
      let run = digit
      while (i < n) {
        const d = digitsOf(text.charAt(i))
        if (!d) break
        run += d
        i++
      }
      const value = run.replace(/^0+(?=\d)/, '')
      // Length first, so that 9 < 10 < 100; runs longer than 60000 digits are not expected in a list.
      key += '0' + String.fromCharCode(0x30 + Math.min(value.length, 60000)) + value
      continue
    }
    const weight = weightOf(ch)
    if (weight !== undefined) key += weight
    else if (ARABIC_LETTER.test(ch)) key += '\u007e' + ch
    else if (LATIN_LETTER.test(ch)) key += '\u0080' + ch.toLowerCase()
    else if (PUNCT_OR_SYMBOL.test(ch)) key += '!' + ch
    else key += '\u0090' + ch
  }
  return key.trim() + '\u0001' + original
}

export interface ArabicCollatorOptions {
  /** BCP 47 tag for `Intl.Collator`. Default 'ar'. */
  locale?: string
  /** Compare digit runs by value («ملف ٩» before «ملف ١٠»). Default true. */
  numeric?: boolean
  /** 'auto' uses `Intl.Collator` when the runtime has Arabic collation data and the fallback key otherwise. */
  engine?: 'auto' | 'intl' | 'fallback'
}

export interface ArabicCollator {
  /** For `Array.prototype.sort`. Never returns 0 for two different strings. */
  compare(a: string, b: string): number
  /** What was used: the platform's collator or the `arabicSortKey` fallback. */
  readonly engine: 'intl' | 'fallback'
}

function binaryCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function createArabicCollator(options: ArabicCollatorOptions = {}): ArabicCollator {
  const locale = options.locale ?? 'ar'
  const wanted = options.engine ?? 'auto'
  let collator: Intl.Collator | null = null
  if (wanted !== 'fallback') {
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Collator === 'function' && Intl.Collator.supportedLocalesOf([locale]).length > 0) {
        collator = new Intl.Collator(locale, { numeric: options.numeric !== false, usage: 'sort' })
      }
    } catch {
      collator = null
    }
  }
  if (collator) {
    const intl = collator
    return { engine: 'intl', compare: (a, b) => intl.compare(a, b) || binaryCompare(a, b) }
  }
  const cache = new Map<string, string>()
  const keyOf = (s: string): string => {
    let k = cache.get(s)
    if (k === undefined) {
      k = arabicSortKey(s)
      if (cache.size < 50_000) cache.set(s, k)
    }
    return k
  }
  return { engine: 'fallback', compare: (a, b) => binaryCompare(keyOf(a), keyOf(b)) }
}

let sharedCollator: ArabicCollator | null = null

/** `names.sort(compareArabic)` — Arabic alphabet order, numbers by value, deterministic for different strings. */
export function compareArabic(a: string, b: string): number {
  return (sharedCollator ??= createArabicCollator()).compare(a, b)
}
