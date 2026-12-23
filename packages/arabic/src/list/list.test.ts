/**
 * arabic.list.v1 — built-in CLDR patterns against Intl.ListFormat, isolation of every item, and the isolate
 * helpers the message layer shares. Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { formatList as formatListFromPackage } from '@hayzo/arabic/list'
import { ListError, formatList, listParts, type ListType } from './index'
import { balanceIsolates, isIsolated, isolateValue, keepDigitGroupsInOrder, splitIsolates, stripIsolates } from './isolate'
import { languageOf } from './locale'

const LRI = '\u2066'
const RLI = '\u2067'
const FSI = '\u2068'
const PDI = '\u2069'
const RLO = '\u202e'
const NBSP = '\u00a0'
const iso = (text: string) => FSI + text + PDI
const plain = { isolate: false } as const
const TYPES: ListType[] = ['conjunction', 'disjunction']
const hasIntl = typeof Intl !== 'undefined' && typeof Intl.ListFormat === 'function'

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

const WORDS = ['أحمد', 'مُنى', 'سـارة', 'React', 'C++', '.NET', 'Next.js 15', '٣ طلبات', '۱۲', 'iPhone 16 Pro', 'عميل VIP', '12.5%', 'مَدْرَسَة', 'A', 'ب']

describe('list: smallest usage', () => {
  test('LST-01 the README snippet works with one import, one call and no configuration', () => {
    expect(formatListFromPackage(['أحمد', 'منى', 'سارة'])).toBe(`${iso('أحمد')} و${iso('منى')} و${iso('سارة')}`)
    expect(formatListFromPackage(['أحمد', 'منى', 'سارة'], { isolate: false })).toBe('أحمد ومنى وسارة')
    expect(formatListFromPackage(['نقدًا', 'بالبطاقة'], { type: 'disjunction', isolate: false })).toBe('نقدًا أو بالبطاقة')
  })
})

describe('list: Arabic and English patterns', () => {
  test('LST-02 Arabic joins with «و» attached to the next item and «أو» between spaces, for any length', () => {
    expect(formatList([], plain)).toBe('')
    expect(formatList(['أ'], plain)).toBe('أ')
    expect(formatList(['أ', 'ب'], plain)).toBe('أ وب')
    expect(formatList(['أ', 'ب', 'ج'], plain)).toBe('أ وب وج')
    expect(formatList(['أ', 'ب', 'ج', 'د', 'هـ'], plain)).toBe('أ وب وج ود وهـ')
    expect(formatList(['أ', 'ب'], { type: 'disjunction', isolate: false })).toBe('أ أو ب')
    expect(formatList(['أ', 'ب', 'ج', 'د'], { type: 'disjunction', isolate: false })).toBe('أ أو ب أو ج أو د')
    // No comma of either script is added: the Arabic comma «،» belongs to the items, never to the joining text.
    expect(formatList(['أ', 'ب', 'ج'], plain)).not.toMatch(/[,،]/)
    for (const locale of ['ar', 'ar-EG', 'ar-SA', 'AR', 'ar_SA']) expect(formatList(['أ', 'ب'], { locale, isolate: false }), locale).toBe('أ وب')
  })

  test('LST-03 English uses the serial comma: "a, b, and c", "a, b, or c", and none for two items', () => {
    const en = { locale: 'en', isolate: false } as const
    expect(formatList(['a'], en)).toBe('a')
    expect(formatList(['a', 'b'], en)).toBe('a and b')
    expect(formatList(['a', 'b', 'c'], en)).toBe('a, b, and c')
    expect(formatList(['a', 'b', 'c', 'd'], en)).toBe('a, b, c, and d')
    expect(formatList(['a', 'b'], { ...en, type: 'disjunction' })).toBe('a or b')
    expect(formatList(['a', 'b', 'c'], { ...en, type: 'disjunction' })).toBe('a, b, or c')
    expect(formatList(['a', 'b', 'c'], { locale: 'en-GB', isolate: false })).toBe('a, b, and c')
  })

  test.skipIf(!hasIntl)('LST-04 the built-in patterns equal Intl.ListFormat for Arabic and English, both types, 0 to 8 items', () => {
    let checked = 0
    for (const locale of ['ar', 'en']) {
      for (const type of TYPES) {
        const intl = new Intl.ListFormat(locale, { type, style: 'long' })
        for (let count = 0; count <= 8; count++) {
          const items = WORDS.slice(0, count)
          expect(formatList(items, { locale, type, isolate: false }), `${locale} ${type} ${count}`).toBe(intl.format(items))
          expect(formatList(items, { locale, type }), `${locale} ${type} ${count} isolated`).toBe(intl.format(items.map(iso)))
          expect(listParts(items, { locale, type }), `${locale} ${type} ${count} parts`).toEqual(intl.formatToParts(items).map(({ type: t, value }) => ({ type: t, value })))
          checked++
        }
      }
    }
    expect(checked).toBe(36)
  })

  test.skipIf(!hasIntl)('LST-05 other languages go through Intl.ListFormat; a locale nobody can serve is `unsupported-locale`, never a guess', () => {
    if (Intl.ListFormat.supportedLocalesOf(['fr']).length > 0) {
      const intl = new Intl.ListFormat('fr', { type: 'conjunction', style: 'long' })
      expect(formatList(['a', 'b', 'c'], { locale: 'fr', isolate: false })).toBe(intl.format(['a', 'b', 'c']))
      expect(formatList(['a', 'b', 'c'], { locale: 'fr' })).toBe(intl.format(['a', 'b', 'c'].map(iso)))
    }
    for (const locale of ['zz', 'not a locale', '', '42']) {
      let error: unknown
      try {
        formatList(['a', 'b'], { locale })
      } catch (e) {
        error = e
      }
      expect(error, locale).toBeInstanceOf(ListError)
      expect((error as ListError).code).toBe('unsupported-locale')
      expect((error as ListError).fix).toMatch(/'ar' or 'en'/)
      expect((error as ListError).messageAr).toMatch(/[\u0600-\u06ff]/)
    }
  })

  test('LST-06 seed 4242: 800 random lists equal a naive join for Arabic, and keep every item whole and in order', () => {
    const random = mulberry32(4242)
    for (let i = 0; i < 800; i++) {
      const count = Math.floor(random() * 7)
      const items = Array.from({ length: count }, () => WORDS[Math.floor(random() * WORDS.length)] as string)
      expect(formatList(items, plain), items.join('|')).toBe(items.join(' و'))
      expect(formatList(items, { type: 'disjunction', isolate: false }), items.join('|')).toBe(items.join(' أو '))
      const isolated = formatList(items)
      expect(splitIsolates(isolated).filter((part) => part.type === 'value').map((part) => part.value)).toEqual(items)
      expect(stripIsolates(isolated)).toBe(items.join(' و'))
      const english = formatList(items, { locale: 'en', isolate: false })
      const naiveEnglish = count <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')}, and ${items[count - 1]}`
      expect(english).toBe(naiveEnglish)
    }
  })
})

describe('list: isolation', () => {
  test('LST-07 every item is wrapped in FSI…PDI by default, so Latin names, codes and numbers cannot scramble the list', () => {
    const list = formatList(['React', 'Vue', 'C++'])
    expect(list).toBe(`${iso('React')} و${iso('Vue')} و${iso('C++')}`)
    // «و» is not separated from the item by a space, only by the invisible opener: it still attaches visually.
    expect(list).toContain(`و${FSI}Vue`)
    const mixed = formatList(['طلب #1024', '٣ طلبات', 'INV-0042'], { type: 'disjunction' })
    expect(mixed).toBe(`${iso('طلب #1024')} أو ${iso('٣ طلبات')} أو ${iso('INV-0042')}`)
    expect(formatList(['React'])).toBe(iso('React'))
    expect(formatList([])).toBe('')
  })

  test('LST-08 items with tashkeel, tatweel, Arabic-Indic and Extended digits are passed through code point for code point', () => {
    const items = ['مَدْرَسَةٌ', 'مـحـمـد', '٠١٠ ١٢٣٤', '۱۲۳', 'أ\u200dب']
    expect(listParts(items).filter((part) => part.type === 'element').map((part) => part.value)).toEqual(items)
    expect(stripIsolates(formatList(items))).toBe(items.join(' و'))
  })

  test('LST-09 an item cannot break out of its isolate: a stray PDI is dropped and an unclosed opener or override is contained', () => {
    const hostile = `${PDI}${RLO}evil${RLI}`
    const list = formatList(['أحمد', hostile, 'منى'])
    const parts = splitIsolates(list)
    expect(parts.map((part) => part.type)).toEqual(['value', 'text', 'value', 'text', 'value'])
    expect(parts[2]).toEqual({ type: 'value', value: `${RLO}evil${RLI}${PDI}`, dir: 'auto' })
    expect(parts[4]?.value).toBe('منى')
    // An item that is already one isolate is not wrapped twice.
    expect(formatList([`${LRI}INV-1${PDI}`, 'ب'])).toBe(`${LRI}INV-1${PDI} و${iso('ب')}`)
  })

  test('LST-10 listParts gives items and joining text separately, for renderers that isolate with <bdi>', () => {
    expect(listParts(['أ', 'ب', 'ج'])).toEqual([
      { type: 'element', value: 'أ' },
      { type: 'literal', value: ' و' },
      { type: 'element', value: 'ب' },
      { type: 'literal', value: ' و' },
      { type: 'element', value: 'ج' },
    ])
    expect(listParts(['a', 'b', 'c'], { locale: 'en', type: 'disjunction' }).map((part) => part.value)).toEqual(['a', ', ', 'b', ', or ', 'c'])
    expect(listParts([])).toEqual([])
  })

  test('LST-11 an item that is not a string and a type that does not exist are typed errors with a fix', () => {
    for (const bad of [3, null, undefined, { name: 'x' }]) {
      let error: unknown
      try {
        formatList(['أ', bad as unknown as string])
      } catch (e) {
        error = e
      }
      expect(error, String(bad)).toBeInstanceOf(ListError)
      expect((error as ListError).code).toBe('invalid-item')
      expect((error as ListError).message).toMatch(/List item 1/)
      expect((error as ListError).fix).toMatch(/pass strings/)
    }
    expect(() => formatList(['أ'], { type: 'unit' as ListType })).toThrowError(/invalid-type/)
  })
})

describe('list: isolate helpers', () => {
  test('LST-12 isolateValue wraps once, leaves empty text empty and keeps the text inside unchanged', () => {
    expect(isolateValue('Ahmed')).toBe(iso('Ahmed'))
    expect(isolateValue('')).toBe('')
    expect(isolateValue(iso('Ahmed'))).toBe(iso('Ahmed'))
    expect(isolateValue(`${RLI}أحمد${PDI}`)).toBe(`${RLI}أحمد${PDI}`)
    // Two isolates side by side are not one isolate.
    expect(isolateValue(`${iso('a')}${iso('b')}`)).toBe(iso(`${iso('a')}${iso('b')}`))
    expect(isIsolated(`${iso('a')}${iso('b')}`)).toBe(false)
    expect(isIsolated(iso(`x${iso('y')}z`))).toBe(true)
    expect(isIsolated('plain')).toBe(false)
    expect(splitIsolates(`رقم ${LRI}INV-1${PDI} للعميل ${RLI}أحمد${PDI}`)).toEqual([
      { type: 'text', value: 'رقم ' },
      { type: 'value', value: 'INV-1', dir: 'ltr' },
      { type: 'text', value: ' للعميل ' },
      { type: 'value', value: 'أحمد', dir: 'rtl' },
    ])
  })

  test('LST-13 balanceIsolates drops unmatched PDIs and closes unmatched openers, and leaves balanced text alone', () => {
    expect(balanceIsolates('plain نص')).toBe('plain نص')
    expect(balanceIsolates(`a${PDI}b`)).toBe('ab')
    expect(balanceIsolates(`a${FSI}b`)).toBe(`a${FSI}b${PDI}`)
    expect(balanceIsolates(`${PDI}${RLI}a${LRI}b`)).toBe(`${RLI}a${LRI}b${PDI}${PDI}`)
    expect(balanceIsolates(iso('ok'))).toBe(iso('ok'))
  })

  test('LST-14 seed 99: for 1000 random strings with stray controls, splitting an isolated value gives the balanced value back', () => {
    const random = mulberry32(99)
    const alphabet = ['a', 'ب', '1', '٣', ' ', LRI, RLI, FSI, PDI, RLO, '\u200f']
    for (let i = 0; i < 1000; i++) {
      const length = Math.floor(random() * 12)
      let value = ''
      for (let c = 0; c < length; c++) value += alphabet[Math.floor(random() * alphabet.length)]
      const balanced = balanceIsolates(value)
      // Naive model of balance: count openers and closers left to right.
      let depth = 0
      for (const ch of balanced) {
        if (ch === LRI || ch === RLI || ch === FSI) depth++
        else if (ch === PDI) depth--
        expect(depth).toBeGreaterThanOrEqual(0)
      }
      expect(depth).toBe(0)
      expect(stripIsolates(balanced)).toBe(stripIsolates(value))
      const sentence = `قبل ${isolateValue(value)} بعد`
      const parts = splitIsolates(sentence)
      if (value === '') expect(parts).toEqual([{ type: 'text', value: 'قبل  بعد' }])
      else {
        // A value that is already one isolate keeps its own opener; anything else is wrapped in FSI.
        const own = isIsolated(balanced)
        const opener = balanced[0]
        expect(parts).toEqual([
          { type: 'text', value: 'قبل ' },
          { type: 'value', value: own ? balanced.slice(1, -1) : balanced, dir: !own || opener === FSI ? 'auto' : opener === LRI ? 'ltr' : 'rtl' },
          { type: 'text', value: ' بعد' },
        ])
      }
    }
  })

  test('LST-15 an ASCII space between two digits becomes U+00A0 and nothing else changes', () => {
    expect(keepDigitGroupsInOrder('010 1234 5678')).toBe(`010${NBSP}1234${NBSP}5678`)
    expect(keepDigitGroupsInOrder('٠١٠ ١٢٣٤ ٥٦٧٨')).toBe(`٠١٠${NBSP}١٢٣٤${NBSP}٥٦٧٨`)
    expect(keepDigitGroupsInOrder('۱۲ ۳۴')).toBe(`۱۲${NBSP}۳۴`)
    expect(keepDigitGroupsInOrder('طلب 12 من 30')).toBe('طلب 12 من 30')
    expect(keepDigitGroupsInOrder('iPhone 16 Pro')).toBe('iPhone 16 Pro')
    expect(keepDigitGroupsInOrder('1 2 3')).toBe(`1${NBSP}2${NBSP}3`)
  })

  test('LST-16 locale tags are read by their language subtag; malformed tags are rejected', () => {
    expect(languageOf('ar')).toBe('ar')
    expect(languageOf('AR-eg')).toBe('ar')
    expect(languageOf('ar_SA')).toBe('ar')
    expect(languageOf('en-US-u-nu-arab')).toBe('en')
    for (const bad of ['', 'a', 'arabic!', '12', ' ar', null, undefined, 5]) expect(languageOf(bad), String(bad)).toBeNull()
  })

  test('LST-17 budget: 20000 lists of five items are formatted in well under two seconds', () => {
    const items = ['أحمد', 'React', 'منى', 'C++', '٣ طلبات']
    const start = performance.now()
    let length = 0
    for (let i = 0; i < 20000; i++) length += formatList(items, { type: i % 2 ? 'conjunction' : 'disjunction' }).length
    expect(length).toBeGreaterThan(0)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
