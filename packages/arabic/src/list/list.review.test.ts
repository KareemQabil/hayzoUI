/**
 * arabic.list.v1 — adversarial tests added by the independent review: long lists, inputs that are not arrays,
 * a runtime without Intl.ListFormat, items that look like pattern slots, nesting and idempotence. Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { ListError, formatList, listParts, type ListPart, type ListType } from './index'
import { isolateValue, splitIsolates, stripIsolates } from './isolate'

const FSI = '\u2068'
const PDI = '\u2069'
const hasIntl = typeof Intl !== 'undefined' && typeof Intl.ListFormat === 'function'
const TYPES: readonly ListType[] = ['conjunction', 'disjunction']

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

function caught(run: () => unknown): ListError {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(ListError)
    return error as ListError
  }
  throw new Error('expected a ListError')
}

/** The obvious model: what a person would write by hand for each language. */
function naive(items: readonly string[], locale: 'ar' | 'en', type: ListType): string {
  if (locale === 'ar') return items.join(type === 'conjunction' ? ' و' : ' أو ')
  const word = type === 'conjunction' ? 'and' : 'or'
  if (items.length <= 1) return items.join('')
  if (items.length === 2) return `${items[0]} ${word} ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, ${word} ${items[items.length - 1]}`
}

describe('list review: size', () => {
  test('LST-18 seed 31337: 700 random lists of 0 to 60 items equal the hand-written model as text and as parts, in both languages and types', () => {
    const random = mulberry32(31337)
    const words = ['أحمد', 'مُنى', 'سـارة', 'React', 'C++', '١٢٣', '۴۵', '10%', '#7', 'a b', 'و', 'أو', 'and', '😀', '{0}', '{1}', ' ', 'x,y']
    for (let i = 0; i < 700; i++) {
      const count = Math.floor(random() * (random() < 0.8 ? 9 : 61))
      const items = Array.from({ length: count }, () => words[Math.floor(random() * words.length)] as string)
      for (const locale of ['ar', 'en'] as const) {
        for (const type of TYPES) {
          const label = `${locale} ${type} ${JSON.stringify(items)}`
          expect(formatList(items, { locale, type, isolate: false }), label).toBe(naive(items, locale, type))
          const parts = listParts(items, { locale, type })
          expect(parts.filter((part) => part.type === 'element').map((part) => part.value), label).toEqual(items)
          expect(parts.map((part) => part.value).join(''), label).toBe(naive(items, locale, type))
          expect(parts.every((part) => part.type === 'element' || part.value !== ''), label).toBe(true)
          // Elements and literals alternate: no two literals in a row, no two items without joining text.
          for (let p = 1; p < parts.length; p++) expect((parts[p] as ListPart).type, label).not.toBe((parts[p - 1] as ListPart).type)
        }
      }
    }
  })

  test.skipIf(!hasIntl)('LST-19 the built-in patterns equal Intl.ListFormat part for part for 9 to 40 items as well', () => {
    for (const locale of ['ar', 'en'] as const) {
      for (const type of TYPES) {
        const intl = new Intl.ListFormat(locale, { type, style: 'long' })
        for (let count = 9; count <= 40; count++) {
          const items = Array.from({ length: count }, (_, i) => `ع${i}`)
          expect(listParts(items, { locale, type }), `${locale} ${type} ${count}`).toEqual(intl.formatToParts(items).map((part) => ({ type: part.type, value: part.value })))
        }
      }
    }
  })

  test('LST-20 a list of 50000 items is joined in linear time: well under a second, where nesting the patterns took minutes', () => {
    const items = Array.from({ length: 50000 }, (_, i) => String(i))
    const start = performance.now()
    const arabic = formatList(items, { isolate: false })
    const english = formatList(items, { locale: 'en', type: 'disjunction', isolate: false })
    const isolated = formatList(items)
    const parts = listParts(items)
    const elapsed = performance.now() - start
    expect(arabic).toBe(items.join(' و'))
    expect(english).toBe(`${items.slice(0, -1).join(', ')}, or 49999`)
    expect(isolated.length).toBe(arabic.length + 2 * items.length)
    expect(parts.length).toBe(2 * items.length - 1)
    expect(elapsed).toBeLessThan(1000)
  })

  test('LST-21 one item of 500000 characters, and items of every length around it, come back whole', () => {
    const long = 'ك'.repeat(500000)
    expect(formatList([long], { isolate: false })).toBe(long)
    expect(formatList(['أ', long, 'ب'], { isolate: false })).toBe(`أ و${long} وب`)
    expect(formatList([long, long]).length).toBe(2 * long.length + 4 + 2)
  })
})

describe('list review: refusing instead of crashing', () => {
  test('LST-22 items that are not an array (undefined, null, a string, a Set, an array-like) are a typed `invalid-item` with the fix, not a TypeError', () => {
    for (const items of [undefined, null, 'أحمد', 5, new Set(['a', 'b']), { length: 2, 0: 'a', 1: 'b' }, new Map(), () => []]) {
      const error = caught(() => formatList(items as never))
      expect(error.code, String(items)).toBe('invalid-item')
      expect(error.message).toMatch(/not an array of strings/)
      expect(error.fix).toMatch(/formatList\(\[\.\.\.names\]\)/)
      expect(error.messageAr).toMatch(/ليست مصفوفة نصوص/)
      expect(caught(() => listParts(items as never)).code).toBe('invalid-item')
    }
  })

  test('LST-23 a hole in a sparse array is reported as the item at its index, for both languages; it used to crash inside the pattern', () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = ['أ', , 'ج'] as unknown as string[]
    for (const locale of ['ar', 'en', 'fr']) {
      const error = caught(() => formatList(sparse, { locale }))
      expect(error.code, locale).toBe('invalid-item')
      expect(error.message, locale).toMatch(/List item 1 is undefined/)
    }
    const holes = new Array<string>(3)
    expect(caught(() => formatList(holes)).message).toMatch(/List item 0 is undefined/)
    for (const bad of [null, 3, 3n, Symbol('x'), {}, ['a'], true]) {
      expect(caught(() => formatList(['a', bad as never, 'c'])).message).toMatch(/List item 1 is /)
    }
  })

  test('LST-24 options given as null or undefined mean the defaults; an unknown type or locale is still refused', () => {
    expect(formatList(['أ', 'ب'], null as never)).toBe(`${FSI}أ${PDI} و${FSI}ب${PDI}`)
    expect(formatList(['أ', 'ب'], undefined)).toBe(`${FSI}أ${PDI} و${FSI}ب${PDI}`)
    expect(listParts(['أ', 'ب'], null as never)).toEqual(listParts(['أ', 'ب']))
    expect(formatList(['أ', 'ب'], { locale: undefined, type: undefined, isolate: undefined })).toBe(`${FSI}أ${PDI} و${FSI}ب${PDI}`)
    for (const type of ['unit', 'and', 'CONJUNCTION', '', null, 0]) expect(caught(() => formatList(['a'], { type: type as never })).code, String(type)).toBe('invalid-type')
    for (const locale of ['ar-', ' ar', 'arabic-language', '', 'ع', null, 0, ['ar']]) expect(caught(() => formatList(['a', 'b'], { locale: locale as never })).code, String(locale)).toBe('unsupported-locale')
    // An empty list is checked too: a wrong option does not hide until there is data.
    expect(caught(() => formatList([], { type: 'unit' as never })).code).toBe('invalid-type')
    expect(caught(() => formatList([], { locale: 'ar-' })).code).toBe('unsupported-locale')
  })

  test('LST-25 with Intl.ListFormat taken away, Arabic and English lists are unchanged and any other language is `unsupported-locale`', () => {
    const holder = Intl as unknown as { ListFormat: unknown }
    const original = holder.ListFormat
    const items = ['أحمد', 'React', '١٢٣']
    const expected = (['ar', 'en'] as const).flatMap((locale) => TYPES.map((type) => formatList(items, { locale, type })))
    holder.ListFormat = undefined
    try {
      expect((['ar', 'en'] as const).flatMap((locale) => TYPES.map((type) => formatList(items, { locale, type })))).toEqual(expected)
      expect(formatList(items, { locale: 'ar-SA', isolate: false })).toBe('أحمد وReact و١٢٣')
      // German is served by Intl on this machine; without Intl it is refused, not joined with English words.
      expect(caught(() => formatList(items, { locale: 'de' })).code).toBe('unsupported-locale')
    } finally {
      holder.ListFormat = original
    }
    expect(typeof Intl.ListFormat).toBe(typeof original)
  })
})

describe('list review: items', () => {
  test('LST-26 an item that looks like a pattern slot or a replacement pattern is text: «{0}», «{1}», «$&» and «$1» are never substituted again', () => {
    const items = ['{1}', '{0}', '{0} و{1}', '$&', '$1', '$$', '\\']
    expect(formatList(items, { isolate: false })).toBe(items.join(' و'))
    expect(formatList(items, { locale: 'en', isolate: false })).toBe('{1}, {0}, {0} و{1}, $&, $1, $$, and \\')
    expect(listParts(items).filter((part) => part.type === 'element').map((part) => part.value)).toEqual(items)
  })

  test('LST-27 surrogate pairs, a lone surrogate, combining marks, tashkeel, tatweel and three digit systems pass through code unit for code unit', () => {
    const items = ['😀', '\ud83d', '\ude00', 'c\u0301', 'مُحَمَّدٌ', 'عـــلي', '١٢٣', '۴۵۶', '789', '🇪🇬', 'لا', '\u0000', '\ufeff']
    const parts = listParts(items)
    expect(parts.filter((part) => part.type === 'element').map((part) => part.value)).toEqual(items)
    const text = formatList(items)
    expect(splitIsolates(text).filter((part) => part.type === 'value').map((part) => part.value)).toEqual(items)
    expect(stripIsolates(text)).toBe(items.join(' و'))
    // The lone high surrogate is not glued to the control that follows it into another character.
    expect(text).toContain(`${FSI}\ud83d${PDI}`)
  })

  test('LST-28 seed 2718: for 600 random lists with stray isolates, overrides and marks in the items, the result is balanced and splits back into one value per item', () => {
    const random = mulberry32(2718)
    const alphabet = ['a', 'ب', '1', '٢', ' ', '\u2066', '\u2067', '\u2068', '\u2069', '\u2069', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u200e', '\u200f', '\u061c']
    for (let i = 0; i < 600; i++) {
      const items = Array.from({ length: 1 + Math.floor(random() * 6) }, () => {
        let item = ''
        // Always one visible letter, so no item is empty.
        for (let c = Math.floor(random() * 7); c >= 0; c--) item += alphabet[Math.floor(random() * alphabet.length)]
        return `س${item}`
      })
      for (const locale of ['ar', 'en'] as const) {
        const text = formatList(items, { locale })
        let depth = 0
        for (const ch of text) {
          if (ch === '\u2066' || ch === '\u2067' || ch === FSI) depth++
          else if (ch === PDI) depth--
          expect(depth, JSON.stringify(items)).toBeGreaterThanOrEqual(0)
        }
        expect(depth, JSON.stringify(items)).toBe(0)
        const segments = splitIsolates(text)
        expect(segments.filter((part) => part.type === 'value').length, JSON.stringify(items)).toBe(items.length)
        // The joining text outside the items is exactly the language's own: nothing from an item leaks into it.
        expect(segments.filter((part) => part.type === 'text').map((part) => part.value).join('|'), JSON.stringify(items)).toBe(
          listParts(items, { locale })
            .filter((part) => part.type === 'literal')
            .map((part) => part.value)
            .join('|'),
        )
      }
    }
  })

  test('LST-29 isolating is idempotent and nests cleanly: items already isolated are not wrapped again, and a list used as an item stays one value', () => {
    const items = ['أحمد', 'React 19', '٠١٠']
    const once = formatList(items)
    expect(formatList(items.map(isolateValue))).toBe(once)
    expect(formatList(items.map((item) => isolateValue(isolateValue(item))))).toBe(once)
    const outer = formatList([once, 'سارة'], { type: 'disjunction' })
    expect(outer).toBe(`${FSI}${once}${PDI} أو ${FSI}سارة${PDI}`)
    expect(splitIsolates(outer).filter((part) => part.type === 'value').map((part) => part.value)).toEqual([once, 'سارة'])
    expect(stripIsolates(outer)).toBe('أحمد وReact 19 و٠١٠ أو سارة')
    // Same call, same result; the input array is not written to.
    const frozen = Object.freeze([...items])
    expect(formatList(frozen)).toBe(once)
    expect(formatList(frozen)).toBe(once)
    expect(frozen).toEqual(items)
  })

  test('LST-30 direction symmetry: the same items give the same elements in the same logical order in Arabic and in English, whatever script comes first', () => {
    for (const items of [['أحمد', 'Vue', 'منى'], ['Vue', 'أحمد', 'React'], ['١٢', '34', '۵۶'], ['C++', '#1', '(أ)']]) {
      for (const type of TYPES) {
        const ar = listParts(items, { locale: 'ar', type }).filter((part) => part.type === 'element')
        const en = listParts(items, { locale: 'en', type }).filter((part) => part.type === 'element')
        expect(ar).toEqual(en)
        expect(ar.map((part) => part.value)).toEqual(items)
        // In the isolated string the items appear in the order given, each in its own FSI…PDI, in both languages.
        for (const locale of ['ar', 'en'] as const) {
          const text = formatList(items, { locale, type })
          expect(items.map((item) => text.indexOf(`${FSI}${item}${PDI}`))).toEqual([...items.map((item) => text.indexOf(`${FSI}${item}${PDI}`))].sort((a, b) => a - b))
          expect(text.split(FSI).length - 1).toBe(items.length)
        }
      }
    }
  })
})
