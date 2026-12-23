/**
 * arabic.list.v1 — "أ وب وج": lists joined the way the language joins them, each item isolated.
 *
 * Patterns are Unicode CLDR `listPatterns` (type `standard` → conjunction, `or` → disjunction, long width):
 *   ar — corpus data/language/ar/list-patterns.json (CLDR 49.0.0, confidence: verified, corpus commit b833d48);
 *   en — CLDR main/en/listPatterns.json (not in the corpus; checked against Intl.ListFormat in list.test.ts).
 * The patterns are short enough to be transcribed here; the tests compare every output with Intl.ListFormat when
 * the runtime has it. CLDR data: Unicode License v3 (Unicode-3.0).
 *
 * `ar` and `en` always use the built-in patterns, so the result is the same in every runtime. Other languages go
 * through Intl.ListFormat when the runtime supports them and are reported as unsupported otherwise.
 */
import { isolateValue } from './isolate'
import { intlTag, languageOf } from './locale'

export type ListType = 'conjunction' | 'disjunction'

export interface ListOptions {
  /** BCP 47 tag. Default `'ar'`. Region subtags are accepted and ignored: CLDR has one pattern set per language here. */
  locale?: string
  /** `conjunction` (و / and) or `disjunction` (أو / or). Default `conjunction`. */
  type?: ListType
  /** Wrap each item in FSI…PDI so a Latin name, a code or a number cannot scramble the list. Default `true`. */
  isolate?: boolean
}

export interface ListPart {
  type: 'element' | 'literal'
  /** For `element`: the item exactly as given (not isolated). For `literal`: the joining text. */
  value: string
}

export type ListErrorCode = 'unsupported-locale' | 'invalid-item' | 'invalid-type'

/** Thrown for developer mistakes. `code` is stable; `message` (English) and `messageAr` say what is wrong and how to fix it. */
export class ListError extends Error {
  readonly code: ListErrorCode
  readonly fix: string
  readonly messageAr: string
  constructor(code: ListErrorCode, what: string, fix: string, messageAr: string) {
    super(`[hayzo/list:${code}] ${what} ${fix}`)
    this.name = 'ListError'
    this.code = code
    this.fix = fix
    this.messageAr = messageAr
  }
}

interface ListPattern {
  two: string
  start: string
  middle: string
  end: string
}

/** CLDR listPatterns, long width. `{0}` and `{1}` are the two slots; everything else is literal text. */
const PATTERNS: Record<'ar' | 'en', Record<ListType, ListPattern>> = {
  ar: {
    // The conjunction «و» is written attached to the word that follows it, with no space: «أ وب وج».
    conjunction: { two: '{0} و{1}', start: '{0} و{1}', middle: '{0} و{1}', end: '{0} و{1}' },
    disjunction: { two: '{0} أو {1}', start: '{0} أو {1}', middle: '{0} أو {1}', end: '{0} أو {1}' },
  },
  en: {
    conjunction: { two: '{0} and {1}', start: '{0}, {1}', middle: '{0}, {1}', end: '{0}, and {1}' },
    disjunction: { two: '{0} or {1}', start: '{0}, {1}', middle: '{0}, {1}', end: '{0}, or {1}' },
  },
}

/** Languages whose patterns are built in (identical in every runtime). */
export const LIST_BUILT_IN_LANGUAGES = ['ar', 'en'] as const

/**
 * The three literals of a pattern: before `{0}`, between the slots, after `{1}`. Every built-in pattern has `{0}`
 * first (LST-04 and LST-19 compare the result with Intl.ListFormat), so the reversed order CLDR allows is not handled.
 */
function literals(pattern: string): readonly [string, string, string] {
  const a = pattern.indexOf('{0}')
  const b = pattern.indexOf('{1}')
  return [pattern.slice(0, a), pattern.slice(a + 3, b), pattern.slice(b + 3)]
}

/**
 * UTS #35 nests the patterns — start(0, middle(1, … end(n-2, n-1))). With `{0}` first in each, the nesting unrolls
 * into one left-to-right pass; building it by nesting arrays copied the tail at every step, which is quadratic
 * (16,000 items took five seconds).
 */
function builtInParts(items: readonly string[], pattern: ListPattern): ListPart[] {
  const count = items.length
  const out: ListPart[] = []
  const text = (value: string) => {
    if (value !== '') out.push({ type: 'literal', value })
  }
  const element = (index: number) => {
    out.push({ type: 'element', value: items[index] as string })
  }
  if (count === 0) return out
  if (count === 1) {
    element(0)
    return out
  }
  if (count === 2) {
    const two = literals(pattern.two)
    text(two[0])
    element(0)
    text(two[1])
    element(1)
    text(two[2])
    return out
  }
  const start = literals(pattern.start)
  const middle = literals(pattern.middle)
  const end = literals(pattern.end)
  text(start[0])
  element(0)
  text(start[1])
  for (let i = 1; i <= count - 3; i++) {
    text(middle[0])
    element(i)
    text(middle[1])
  }
  text(end[0])
  element(count - 2)
  text(end[1])
  element(count - 1)
  text(end[2])
  for (let i = 1; i <= count - 3; i++) text(middle[2])
  text(start[2])
  return out
}

const intlCache = new Map<string, Intl.ListFormat>()

function intlParts(items: readonly string[], locale: string, type: ListType): ListPart[] | null {
  if (typeof Intl === 'undefined' || typeof Intl.ListFormat !== 'function') return null
  const tag = intlTag(locale)
  const key = `${tag}|${type}`
  let formatter = intlCache.get(key)
  if (!formatter) {
    try {
      if (Intl.ListFormat.supportedLocalesOf([tag]).length === 0) return null
      formatter = new Intl.ListFormat(tag, { type, style: 'long' })
    } catch {
      return null
    }
    intlCache.set(key, formatter)
  }
  return formatter.formatToParts(items as string[]).map((part) => ({ type: part.type, value: part.value }))
}

/**
 * The list as parts, for renderers that isolate with markup (`<bdi>`) instead of control characters.
 * `element` parts carry the items untouched; `literal` parts carry the joining text.
 */
export function listParts(items: readonly string[], options: Omit<ListOptions, 'isolate'> = {}): ListPart[] {
  const { locale = 'ar', type = 'conjunction' } = options ?? {}
  if (type !== 'conjunction' && type !== 'disjunction') {
    throw new ListError(
      'invalid-type',
      `List type ${JSON.stringify(type)} is not supported.`,
      `Use type: 'conjunction' or type: 'disjunction'.`,
      `نوع القائمة ${JSON.stringify(type)} غير مدعوم. الأنواع المتاحة: 'conjunction' للعطف و'disjunction' للتخيير.`,
    )
  }
  if (!Array.isArray(items)) {
    const got = items === null ? 'null' : typeof items
    throw new ListError(
      'invalid-item',
      `The items are ${got}, not an array of strings.`,
      `Pass an array: formatList(['أحمد', 'منى']). Spread a Set or another iterable first: formatList([...names]).`,
      `العناصر الممرَّرة ليست مصفوفة نصوص. الاستدعاء الصحيح: formatList(['أحمد', 'منى'])، وتُحوَّل المجموعات الأخرى إلى مصفوفة أولًا: formatList([...names]).`,
    )
  }
  // An index loop, not forEach: forEach skips the holes of a sparse array and they would reach the pattern as undefined.
  for (let index = 0; index < items.length; index++) {
    const item: unknown = items[index]
    if (typeof item !== 'string') {
      throw new ListError(
        'invalid-item',
        `List item ${index} is ${item === null ? 'null' : typeof item}, not a string.`,
        'Format numbers and dates first, drop empty entries, then pass strings.',
        `العنصر رقم ${index} في القائمة ليس نصًّا. تُنسَّق الأرقام والتواريخ أولًا وتُحذف العناصر الفارغة، ثم تُمرَّر نصوصًا.`,
      )
    }
  }
  const language = languageOf(locale)
  if (language === 'ar' || language === 'en') return builtInParts(items, PATTERNS[language][type])
  const parts = language === null ? null : intlParts(items, locale, type)
  if (parts) return parts
  throw new ListError(
    'unsupported-locale',
    `No list patterns for locale ${JSON.stringify(locale)}: it is not built in and this runtime's Intl.ListFormat does not support it.`,
    `Use 'ar' or 'en' (built in), or a locale your runtime's Intl.ListFormat supports.`,
    `لا توجد أنماط قوائم للغة ${JSON.stringify(locale)}: ليست ضمن اللغات المضمَّنة ولا تدعمها Intl.ListFormat في هذه البيئة. اللغتان المضمَّنتان: 'ar' و'en'.`,
  )
}

/**
 * Joins items the way the language does: `formatList(['أحمد', 'منى', 'سارة'])` → «أحمد ومنى وسارة».
 * Arabic by default, each item isolated (FSI…PDI) so «React وVue وC++» keeps its order in any line.
 */
export function formatList(items: readonly string[], options: ListOptions = {}): string {
  const wrap = options?.isolate !== false
  return listParts(items, options ?? {})
    .map((part) => (part.type === 'element' && wrap ? isolateValue(part.value) : part.value))
    .join('')
}
