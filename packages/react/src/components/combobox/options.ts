/**
 * Combobox options: the friendly input shape, the Arabic-tolerant arrangement of a list for one query (which options
 * match, in what order, which characters to highlight) and the split of a text into highlighted parts.
 *
 * Pure: no React, no DOM. All matching is done by `@hayzo/arabic` (createSearchIndex, matchText); this file only
 * decides which of an option's texts is searched and in what order the hits are shown.
 */
import { LENIENT_SEARCH, STRICT_SEARCH, createSearchIndex, matchText, type MatchKind, type SearchHit, type SearchIndex, type SearchOptions } from '@hayzo/arabic'
import { graphemes } from '@hayzo/arabic/text'
import type { Collection } from '@hayzo/headless/collection'
import { cleanQuery, toCollection, type ComboboxMatcher, type HighlightRange, type ItemInput } from '@hayzo/headless/combobox'

export interface ComboboxOption {
  /** Stored value; unique in the list and never empty. */
  value: string
  /** Text shown, searched and written into the input. It is never altered. */
  label: string
  /** Secondary line: a phone number, a code, a city. It is searched too, and its digits follow the display numerals. */
  description?: string
  /** Extra words that find the option without being shown («القاهرة» for «مصر»). */
  keywords?: readonly string[]
  /** Options with the same group are listed together under this heading. */
  group?: string
  disabled?: boolean
}

/** A plain string is both the value and the label. */
export type ComboboxOptionInput = string | ComboboxOption

/**
 * `'arabic'` (default): tolerant matching on label, description and keywords, best match first.
 * `'none'`: the list is already filtered (your server did it); every option is shown, in your order, still highlighted.
 * A function: your own rule, in your order, still highlighted.
 */
export type ComboboxFilter = 'arabic' | 'none' | ((query: string, option: ComboboxOption) => boolean)

/** One stretch of a text; `match` stretches go into a `<mark>`. */
export interface ComboboxTextPart {
  readonly text: string
  readonly match: boolean
}

/**
 * What people type for the same Arabic word: hamza forms, ى/ي, ة/ه, tashkeel, tatweel, digits of every system,
 * Persian-keyboard letters, presentation forms and invisible marks.
 */
export const COMBOBOX_TOLERANCE: SearchOptions = Object.freeze({ ...LENIENT_SEARCH, alefMaqsura: true, taaMarbuta: true })
/** «عبدالرحمن» for «عبد الرحمن»: tried only when nothing else matched the option. */
const JOINED: SearchOptions = { ...COMBOBOX_TOLERANCE, ignoreSpaces: true }
const JOINED_MIN = 4
/** Spelling as written (diacritics and digit systems aside): decides between «علاء» and «علا». */
const AS_WRITTEN: SearchOptions = { ...LENIENT_SEARCH, hamza: false, alefMaqsura: false, taaMarbuta: false }

export function normalizeOptions(inputs: readonly ComboboxOptionInput[], warn: (message: string) => void = () => {}): ComboboxOption[] {
  const seen = new Set<string>()
  const out: ComboboxOption[] = []
  for (const input of inputs) {
    const option = typeof input === 'string' ? { value: input, label: input } : input
    if (option.value === '') {
      warn('[hayzo] Combobox: an option has an empty value, so it was left out. Empty is null, not an option: use `clearable` or give the option a real value. / خيار قيمته فارغة فلم يُعرض. الفراغ قيمته null وليس خيارًا: اترك زر المسح، أو أعطِ الخيار قيمة.')
      continue
    }
    if (seen.has(option.value)) {
      warn(`[hayzo] Combobox: two options share the value "${option.value}"; only the first is shown. Give every option a unique value (labels may repeat). / خياران لهما القيمة نفسها «${option.value}»، فظهر الأول فقط. أعطِ كل خيار قيمة فريدة، ويجوز تكرار النص الظاهر.`)
      continue
    }
    seen.add(option.value)
    out.push(option)
  }
  return out
}

/** Same options, field by field, so an array written inline does not rebuild the index on every render. */
export function sameOptions(a: readonly ComboboxOptionInput[] | undefined, b: readonly ComboboxOptionInput[] | undefined): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  return a.every((x, i) => {
    const y = b[i]!
    if (x === y) return true
    if (typeof x === 'string' || typeof y === 'string') return false
    return x.value === y.value && x.label === y.label && x.description === y.description && x.group === y.group && !!x.disabled === !!y.disabled && (x.keywords === y.keywords || (x.keywords?.length === y.keywords?.length && !!x.keywords?.every((word, k) => word === y.keywords?.[k])))
  })
}

interface OptionMarks {
  label: readonly HighlightRange[]
  description: readonly HighlightRange[]
}

/** A list arranged for one query: what the engine navigates and what the view highlights. */
export interface ComboboxArrangement {
  readonly query: string
  readonly collection: Collection<unknown>
  readonly matcher: ComboboxMatcher
  marks(value: string): OptionMarks
}

export interface ComboboxOptionList {
  readonly options: readonly ComboboxOption[]
  get(value: string): ComboboxOption | undefined
  indexOf(value: string): number
  /** Memoised for the empty query and for the latest other one. */
  arrange(query: string): ComboboxArrangement
}

const NO_MARKS: OptionMarks = Object.freeze({ label: Object.freeze([]), description: Object.freeze([]) })
const NO_MATCH = Object.freeze({ match: false, ranges: Object.freeze([]) as readonly HighlightRange[] })
const GROUP_KEY = '\u0000group:'
const KIND_RANK: Record<MatchKind, number> = { exact: 4, prefix: 3, 'word-start': 2, substring: 1 }

/** The query with «ال» written as it is after the preposition ل: «الكتاب» → «للكتاب», «اللغة» → «للغة». */
function withLamArticle(query: string): string | null {
  const out = query.replace(/(^|\s)الل?(?=\p{L}{2})/gu, '$1لل')
  return out === query ? null : out
}

interface Hit {
  index: number
  rank: number
  asWritten: boolean
  score: number
  marks: OptionMarks
}

export function createOptionList(options: readonly ComboboxOption[], filter: ComboboxFilter): ComboboxOptionList {
  const byValue = new Map(options.map((option, index) => [option.value, index]))
  const index = (text: (option: ComboboxOption) => string, search: SearchOptions): SearchIndex<ComboboxOption> => createSearchIndex(options, text, { search })
  // Each index folds every option once; the later ones are only built when a query needs them.
  const lazy = <T>(make: () => T): (() => T) => {
    let made: { value: T } | undefined
    return () => (made ??= { value: make() }).value
  }
  const labels = lazy(() => index((o) => o.label, COMBOBOX_TOLERANCE))
  const descriptions = lazy(() => index((o) => o.description ?? '', COMBOBOX_TOLERANCE))
  const keywords = lazy(() => index((o) => o.keywords?.join(' \n ') ?? '', COMBOBOX_TOLERANCE))
  const joined = lazy(() => index((o) => o.label, JOINED))
  const has = { description: options.some((o) => o.description), keywords: options.some((o) => o.keywords?.length) }

  const search = (raw: string): Map<number, Hit> => {
    const hits = new Map<number, Hit>()
    const query = cleanQuery(raw).trim()
    const put = (hit: SearchHit<ComboboxOption>, field: 'label' | 'description' | null, tier: number, asWritten = false) => {
      const seen = hits.get(hit.index)
      const marks = { ...(seen?.marks ?? NO_MARKS), ...(field && hit.ranges.length ? { [field]: hit.ranges } : {}) }
      if (seen) seen.marks = marks
      else hits.set(hit.index, { index: hit.index, rank: tier + (hit.kind ? KIND_RANK[hit.kind] : 0), asWritten, score: hit.score, marks })
    }
    const byLabel = labels().search(query)
    // A query that folds to nothing (a lone «ء») would match every option: compare it as written instead.
    if (byLabel.length > 0 && byLabel[0]!.kind === null) {
      options.forEach((option, i) => {
        const found = matchText(query, option.label, STRICT_SEARCH)
        if (found.match) hits.set(i, { index: i, rank: 0, asWritten: true, score: 0, marks: { label: found.ranges, description: [] } })
      })
      return hits
    }
    for (const hit of byLabel) put(hit, 'label', 100, matchText(query, hit.item.label, AS_WRITTEN).match)
    if (has.description) for (const hit of descriptions().search(query)) put(hit, 'description', 50)
    if (has.keywords) for (const hit of keywords().search(query, { ranges: false })) put(hit, null, 40)
    const lam = withLamArticle(query)
    if (lam !== null) for (const hit of labels().search(lam)) put(hit, 'label', 20)
    if (query.length >= JOINED_MIN) for (const hit of joined().search(query)) if (!hits.has(hit.index)) put(hit, 'label', 10)
    return hits
  }

  /** Options in the given order as engine items; grouped ones go under their group, at its first appearance. */
  const toItems = (order: readonly number[]): ItemInput[] => {
    const items: ItemInput[] = []
    const groups = new Map<string, ItemInput[]>()
    for (const i of order) {
      const { value, label, group, disabled } = options[i]!
      const item: ItemInput = { key: value, textValue: label, ...(disabled ? { disabled } : {}) }
      if (group === undefined || group === '') {
        items.push(item)
        continue
      }
      let children = groups.get(group)
      if (!children) {
        children = []
        groups.set(group, children)
        items.push({ key: GROUP_KEY + group, textValue: group, children })
      }
      children.push(item)
    }
    return items
  }
  const all = options.map((_, i) => i)

  const base = lazy(() => toCollection(toItems(all)))
  const plain = lazy((): ComboboxArrangement => ({ query: '', collection: base(), matcher: () => ({ match: true, ranges: [] }), marks: () => NO_MARKS }))

  const arrangeFor = (query: string): ComboboxArrangement => {
    const hits = search(query)
    const marks = (value: string) => hits.get(byValue.get(value) ?? -1)?.marks ?? NO_MARKS
    if (filter === 'none') return { query, collection: base(), marks, matcher: (_, __, key) => ({ match: true, ranges: marks(key).label }) }
    if (typeof filter === 'function') {
      return { query, collection: base(), marks, matcher: (_, __, key) => {
        const option = options[byValue.get(key) ?? -1]
        return option && filter(query, option) ? { match: true, ranges: marks(key).label } : NO_MATCH
      } }
    }
    const best = [...hits.values()].sort((a, b) => b.rank - a.rank || Number(b.asWritten) - Number(a.asWritten) || b.score - a.score || a.index - b.index).map((hit) => hit.index)
    // The options that do not match stay in the collection (behind the hits, never shown): the engine compares free
    // text and blur text against the whole list.
    const order = [...best, ...all.filter((i) => !hits.has(i))]
    return { query, collection: toCollection(toItems(order)), marks, matcher: (_, __, key) => (hits.has(byValue.get(key) ?? -1) ? { match: true, ranges: marks(key).label } : NO_MATCH) }
  }

  let latest: ComboboxArrangement | null = null
  return {
    options,
    get: (value) => options[byValue.get(value) ?? -1],
    indexOf: (value) => byValue.get(value) ?? -1,
    arrange(query) {
      if (cleanQuery(query).trim() === '') return plain()
      if (latest?.query !== query) latest = arrangeFor(query)
      return latest!
    },
  }
}

const LAM = /^ل/
const ALEF = /^[اأإآٱ]/

/**
 * Splits a text into plain and highlighted stretches. Ranges are widened to whole grapheme clusters, and «لا» is kept
 * whole because it is drawn as one glyph; so a highlight never separates a letter from its tashkeel or its ligature.
 * Joining the parts gives back the text.
 */
export function comboboxTextParts(text: string, ranges: readonly HighlightRange[]): ComboboxTextPart[] {
  if (text === '') return []
  if (ranges.length === 0) return [{ text, match: false }]
  const parts: { text: string; match: boolean }[] = []
  const push = (piece: string, match: boolean) => {
    const last = parts[parts.length - 1]
    if (last && last.match === match) last.text += piece
    else parts.push({ text: piece, match })
  }
  const clusters = graphemes(text)
  let at = 0
  for (let i = 0; i < clusters.length; i++) {
    let cluster = clusters[i]!
    if (LAM.test(cluster) && ALEF.test(clusters[i + 1] ?? '')) cluster += clusters[++i]!
    const end = at + cluster.length
    push(cluster, ranges.some(([from, to]) => from < end && to > at))
    at = end
  }
  return parts
}
