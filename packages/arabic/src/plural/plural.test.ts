/**
 * arabic.plural.v1 — categories against Intl.PluralRules and the CLDR samples, the counted noun against the
 * README table and the corpus fixture. Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { counted as countedFromPackage } from '@hayzo/arabic/plural'
import {
  PLURAL_CATEGORIES,
  PluralError,
  counted,
  ordinalCategory,
  pluralCategories,
  pluralCategory,
  selectOrdinal,
  selectPlural,
  type CountedNoun,
  type PluralCategory,
  type PluralForms,
} from './index'
import { FIXTURE_CASES, FIXTURE_NOUNS } from './fixtures/plural-agreement'

const FSI = '\u2068'
const PDI = '\u2069'
const NNBSP = '\u202f'
const hasIntl = typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function'

/** The worked examples of README.md, one row per noun. Derived from the rules; the Arabic needs native review. */
const NOUNS: Record<string, CountedNoun> = {
  طلب: { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' },
  فاتورة: { one: 'فاتورة واحدة', two: 'فاتورتان', few: 'فواتير', many: 'فاتورة', other: 'فاتورة' },
  منتج: { one: 'منتج واحد', two: 'منتجان', few: 'منتجات', many: 'منتجًا', other: 'منتج' },
  عميل: { one: 'عميل واحد', two: 'عميلان', few: 'عملاء', many: 'عميلًا', other: 'عميل' },
  يوم: { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
  ريال: { one: 'ريال واحد', two: 'ريالان', few: 'ريالات', many: 'ريالًا', other: 'ريال' },
  جنيه: { one: 'جنيه واحد', two: 'جنيهان', few: 'جنيهات', many: 'جنيهًا', other: 'جنيه' },
}
const order = NOUNS['طلب'] as CountedNoun
const plain = { isolate: false } as const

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

/** The CLDR rule for `ar` written the slow, obvious way with BigInt, as an independent model. */
function naiveArabic(integer: bigint, hasFraction: boolean): PluralCategory {
  if (hasFraction) return 'other'
  if (integer === 0n) return 'zero'
  if (integer === 1n) return 'one'
  if (integer === 2n) return 'two'
  const mod = integer % 100n
  if (mod >= 3n && mod <= 10n) return 'few'
  if (mod >= 11n && mod <= 99n) return 'many'
  return 'other'
}

/** "3~10" → 3…10 for integers; "0.1~0.9" → 0.1…0.9 in steps of the last digit. */
function expandSample(sample: string): string[] {
  const [from, to] = sample.split('~')
  if (from === undefined || to === undefined) return [sample]
  const decimals = (from.split('.')[1] ?? '').length
  const scale = 10 ** decimals
  const out: string[] = []
  for (let i = Math.round(Number(from) * scale); i <= Math.round(Number(to) * scale); i++) out.push((i / scale).toFixed(decimals))
  return out
}

/** Samples of CLDR 49 plurals.json for `ar`, copied from the corpus (data/language/ar/plural-rules.json, verified). */
const CLDR_AR_SAMPLES: Record<PluralCategory, string[]> = {
  zero: ['0', '0.0', '0.00', '0.000', '0.0000'],
  one: ['1', '1.0', '1.00', '1.000', '1.0000'],
  two: ['2', '2.0', '2.00', '2.000', '2.0000'],
  few: ['3~10', '103~110', '1003', '3.0', '4.0', '5.0', '6.0', '7.0', '8.0', '9.0', '10.0', '103.0', '1003.0'],
  many: ['11~26', '111', '1011', '11.0', '12.0', '13.0', '14.0', '15.0', '16.0', '17.0', '18.0', '111.0', '1011.0'],
  other: [
    ...['100~102', '200~202', '300~302', '400~402', '500~502', '600', '1000', '10000', '100000', '1000000'],
    ...['0.1~0.9', '1.1~1.7', '10.1', '100.0', '1000.0', '10000.0', '100000.0', '1000000.0'],
  ],
}

describe('plural: smallest usage', () => {
  test('PLR-01 the README snippet works with one import, one call and no configuration', () => {
    const order = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
    const phrases = [1, 2, 3, 11, 100].map((n) => countedFromPackage(n, order))
    expect(phrases).toEqual([`${FSI}طلب واحد${PDI}`, `${FSI}طلبان${PDI}`, `${FSI}3 طلبات${PDI}`, `${FSI}11 طلبًا${PDI}`, `${FSI}100 طلب${PDI}`])
    expect(countedFromPackage(3, order, { isolate: false })).toBe('3 طلبات')
    expect(countedFromPackage(1250, order, { numerals: 'arab', isolate: false })).toBe(`١${NNBSP}٢٥٠ طلبًا`)
  })
})

describe('plural: categories', () => {
  test('PLR-02 Arabic has six categories and the boundaries fall where CLDR puts them', () => {
    expect(pluralCategories()).toEqual(['zero', 'one', 'two', 'few', 'many', 'other'])
    const table: [number, PluralCategory][] = [
      [0, 'zero'], [1, 'one'], [2, 'two'], [3, 'few'], [10, 'few'], [11, 'many'], [99, 'many'], [100, 'other'], [101, 'other'], [102, 'other'],
      [103, 'few'], [110, 'few'], [111, 'many'], [199, 'many'], [200, 'other'], [1000, 'other'], [1003, 'few'], [1011, 'many'], [1_000_000, 'other'],
    ] // prettier-ignore
    for (const [n, category] of table) expect(pluralCategory(n), String(n)).toBe(category)
    // Arabic is the default locale, and region subtags do not change a language rule.
    for (const locale of ['ar', 'ar-EG', 'ar-SA', 'AR', 'ar_EG']) expect(pluralCategory(11, locale), locale).toBe('many')
  })

  test.skipIf(!hasIntl)('PLR-03 the built-in Arabic rule equals Intl.PluralRules for every integer 0…10000', () => {
    const intl = new Intl.PluralRules('ar')
    for (let n = 0; n <= 10000; n++) {
      const expected = intl.select(n)
      if (pluralCategory(n) !== expected) expect(pluralCategory(n), String(n)).toBe(expected)
    }
    expect(pluralCategories('ar')).toEqual(PLURAL_CATEGORIES.filter((c) => intl.resolvedOptions().pluralCategories.includes(c)))
  })

  test.skipIf(!hasIntl)('PLR-04 the built-in English cardinal and both ordinal rules equal Intl.PluralRules for 0…10000', () => {
    const cases = [
      ['en', 'cardinal', pluralCategory],
      ['en', 'ordinal', ordinalCategory],
      ['ar', 'ordinal', ordinalCategory],
    ] as const
    for (const [locale, type, fn] of cases) {
      const intl = new Intl.PluralRules(locale, { type })
      for (let n = 0; n <= 10000; n++) {
        const expected = intl.select(n)
        if (fn(n, locale) !== expected) expect(fn(n, locale), `${locale} ${type} ${n}`).toBe(expected)
      }
      expect(pluralCategories(locale, type), `${locale} ${type}`).toEqual(PLURAL_CATEGORIES.filter((c) => intl.resolvedOptions().pluralCategories.includes(c)))
    }
  })

  test.skipIf(!hasIntl)('PLR-05 decimals equal Intl.PluralRules: numbers with up to three decimals, and written strings with one to four', () => {
    let checked = 0
    for (const locale of ['ar', 'en']) {
      // Numbers: every thousandth from 0 to 12, then a sweep of larger values. Intl's default keeps three decimals.
      const intl = new Intl.PluralRules(locale)
      const numbers: number[] = []
      for (let i = 0; i <= 12000; i++) numbers.push(i / 1000)
      for (let i = 0; i <= 4000; i++) numbers.push(95 + i / 8)
      for (const n of numbers) {
        const expected = intl.select(n)
        if (pluralCategory(n, locale) !== expected) expect(pluralCategory(n, locale), `${locale} ${n}`).toBe(expected)
        checked++
      }
      // Strings: the visible fraction digits are part of the input ("1.0" is not "1" in English).
      for (let digits = 1; digits <= 4; digits++) {
        const exact = new Intl.PluralRules(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
        const step = 10 ** digits
        for (let i = 0; i <= 1300; i++) {
          const value = i % 3 === 0 ? i / 100 : Math.round((i / 7) * step) / step
          const written = value.toFixed(digits)
          const expected = exact.select(Number(written))
          if (pluralCategory(written, locale) !== expected) expect(pluralCategory(written, locale), `${locale} "${written}"`).toBe(expected)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(40000)
  })

  test('PLR-06 every CLDR sample for Arabic lands in its category (corpus plural-rules.json, CLDR 49)', () => {
    let checked = 0
    for (const category of PLURAL_CATEGORIES) {
      for (const sample of CLDR_AR_SAMPLES[category].flatMap(expandSample)) {
        expect(pluralCategory(sample), `"${sample}"`).toBe(category)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  test('PLR-07 a count written in Arabic-Indic or Extended digits, with «٫» or pasted bidi marks, gets the same category', () => {
    expect(pluralCategory('٠')).toBe('zero')
    expect(pluralCategory('١١')).toBe('many')
    expect(pluralCategory('۱۱')).toBe('many')
    expect(pluralCategory('١٠٣')).toBe('few')
    expect(pluralCategory('١٫٠')).toBe('one')
    expect(pluralCategory('١٫٥')).toBe('other')
    expect(pluralCategory('\u200f٣\u200e')).toBe('few')
    expect(pluralCategory(' 12 ')).toBe('many')
    expect(pluralCategory('-11')).toBe('many')
    expect(pluralCategory('\u221211')).toBe('many')
    expect(pluralCategory(-2)).toBe('two')
    expect(pluralCategory('007')).toBe('few')
  })

  test('PLR-08 the number is taken as written, never rounded: English "1.0" is other, 1.0004 is not one', () => {
    expect(pluralCategory(1, 'en')).toBe('one')
    expect(pluralCategory('1', 'en')).toBe('one')
    expect(pluralCategory('1.0', 'en')).toBe('other')
    expect(pluralCategory(1.0004, 'en')).toBe('other')
    expect(pluralCategory(1.0004)).toBe('other')
    expect(pluralCategory('1.00')).toBe('one')
    expect(pluralCategory(0.5)).toBe('other')
    expect(pluralCategory(3.5)).toBe('other')
  })

  test('PLR-09 very large and very small numbers keep their digits: exponents are expanded, long strings are not parsed as floats', () => {
    expect(pluralCategory(1e21)).toBe('other')
    expect(pluralCategory(1.5e21)).toBe('other')
    expect(pluralCategory(1e-7)).toBe('other')
    expect(pluralCategory(Number.MAX_SAFE_INTEGER)).toBe(naiveArabic(BigInt(Number.MAX_SAFE_INTEGER), false))
    expect(pluralCategory('123456789012345678901234567890123456789011')).toBe('many')
    expect(pluralCategory('123456789012345678901234567890123456789003')).toBe('few')
    expect(pluralCategory('100000000000000000000000000000000000000001')).toBe('other')
  })

  test('PLR-10 seed 20261223: 2000 random integers and decimals agree with a BigInt model of the Arabic rule', () => {
    const random = mulberry32(20261223)
    for (let i = 0; i < 2000; i++) {
      const length = 1 + Math.floor(random() * 30)
      let digits = ''
      for (let d = 0; d < length; d++) digits += Math.floor(random() * 10)
      const integer = BigInt(digits)
      const kind = random()
      const fraction = kind < 0.5 ? '' : kind < 0.75 ? '0'.repeat(1 + Math.floor(random() * 3)) : String(1 + Math.floor(random() * 99))
      const written = fraction === '' ? digits : `${digits}.${fraction}`
      const arabicIndic = written.replace(/\d/g, (d) => String.fromCodePoint(0x0660 + Number(d))).replace('.', '٫')
      const expected = naiveArabic(integer, /[1-9]/.test(fraction))
      expect(pluralCategory(written), written).toBe(expected)
      expect(pluralCategory(arabicIndic), arabicIndic).toBe(expected)
      if (fraction === '' && integer <= BigInt(Number.MAX_SAFE_INTEGER)) expect(pluralCategory(Number(integer)), written).toBe(expected)
    }
  })

  test('PLR-11 NaN and infinities are `other`, as in Intl; text that is not a plain decimal is a typed error with a fix', () => {
    expect(pluralCategory(Number.NaN)).toBe('other')
    expect(pluralCategory(Number.POSITIVE_INFINITY, 'en')).toBe('other')
    for (const bad of ['', 'abc', '1,234', '1.2.3', '12 طلب', '.5', '1e3', '٣ ٤']) {
      let error: unknown
      try {
        pluralCategory(bad)
      } catch (e) {
        error = e
      }
      expect(error, JSON.stringify(bad)).toBeInstanceOf(PluralError)
      expect((error as PluralError).code).toBe('invalid-number')
      expect((error as PluralError).fix).toMatch(/Pass a number/)
      expect((error as PluralError).messageAr).toMatch(/[\u0600-\u06ff]/)
    }
  })

  test.skipIf(!hasIntl)('PLR-12 other languages go through Intl.PluralRules; a locale nobody can serve is `unsupported-locale`, never a guess', () => {
    if (Intl.PluralRules.supportedLocalesOf(['ru']).length > 0) {
      const intl = new Intl.PluralRules('ru')
      for (let n = 0; n <= 200; n++) expect(pluralCategory(n, 'ru'), `ru ${n}`).toBe(intl.select(n))
      expect(pluralCategory('1.0', 'ru')).toBe(new Intl.PluralRules('ru', { minimumFractionDigits: 1 }).select(1))
      expect(pluralCategories('ru')).toEqual(PLURAL_CATEGORIES.filter((c) => intl.resolvedOptions().pluralCategories.includes(c)))
    }
    for (const locale of ['zz', 'not a locale', '', '123']) {
      expect(() => pluralCategory(5, locale), locale).toThrowError(PluralError)
      expect(() => pluralCategories(locale), locale).toThrowError(/unsupported-locale/)
    }
  })
})

describe('plural: selecting a form', () => {
  const forms = { zero: 'Z', one: 'O', two: 'T', few: 'F', many: 'M', other: 'X' }

  test('PLR-13 selectPlural returns the form of the category, for Arabic by default and for English when asked', () => {
    expect([0, 1, 2, 5, 11, 100, 1.5].map((n) => selectPlural(n, forms))).toEqual(['Z', 'O', 'T', 'F', 'M', 'X', 'X'])
    expect([0, 1, 2, 5].map((n) => selectPlural(n, { one: 'item', other: 'items' }, 'en'))).toEqual(['items', 'item', 'items', 'items'])
    // Forms can be anything, not only strings.
    expect(selectPlural(3, { zero: 0, one: 1, two: 2, few: 3, many: 4, other: 5 })).toBe(3)
    expect(selectPlural('٢', forms, 'ar-EG')).toBe('T')
  })

  test('PLR-14 a missing required form is a typed error on every call, even when another form would have been selected', () => {
    const incomplete = { one: 'O', other: 'X' } as unknown as PluralForms<'ar'>
    for (const n of [1, 5, 100]) {
      let error: unknown
      try {
        selectPlural(n, incomplete)
      } catch (e) {
        error = e
      }
      expect(error).toBeInstanceOf(PluralError)
      const e = error as PluralError
      expect(e.code).toBe('missing-plural-form')
      expect(e.missing).toEqual(['zero', 'two', 'few', 'many'])
      expect(e.message).toMatch(/missing: zero, two, few, many/)
      expect(e.fix).toMatch(/Add `zero`, `two`, `few`, `many`/)
      expect(e.messageAr).toMatch(/الصيغ الناقصة/)
    }
    expect(() => selectPlural(1, { other: 'X' } as unknown as PluralForms<'en'>, 'en')).toThrowError(/missing: one/)
    // English does not need the Arabic-only categories, and extra forms are allowed.
    expect(selectPlural(2, { one: 'O', other: 'X', two: 'T' }, 'en')).toBe('X')
  })

  test('PLR-15 a missing required form does not compile when the locale is a literal', () => {
    // @ts-expect-error Arabic needs zero, two, few and many as well
    expect(() => selectPlural(1, { one: 'O', other: 'X' })).toThrowError(PluralError)
    // @ts-expect-error Arabic needs all six, with a region subtag too
    expect(() => selectPlural(1, { one: 'O', other: 'X' }, 'ar-EG')).toThrowError(PluralError)
    // @ts-expect-error English needs `one`
    expect(() => selectPlural(1, { other: 'X' }, 'en')).toThrowError(PluralError)
    // @ts-expect-error English ordinals need one, two, few and other
    expect(() => selectOrdinal(1, { other: 'th' }, 'en')).toThrowError(PluralError)
    // A locale only known as `string` compiles with `other` alone and is checked at run time.
    const runtimeLocale: string = 'ar'
    expect(() => selectPlural(1, { other: 'X' }, runtimeLocale)).toThrowError(/missing-plural-form/)
    // A union of locales must satisfy both.
    const either = 'ar' as 'ar' | 'en'
    expect(selectPlural(2, forms, either)).toBe('T')
  })

  test('PLR-16 ordinals: English has four forms, Arabic one', () => {
    const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' }
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((n) => `${n}${selectOrdinal(n, suffix, 'en')}`)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th',
    ]) // prettier-ignore
    expect(ordinalCategory(1)).toBe('other')
    expect(ordinalCategory(22, 'en')).toBe('two')
    expect(selectOrdinal(3, { other: 'الـ' })).toBe('الـ')
    expect(pluralCategories('ar', 'ordinal')).toEqual(['other'])
  })
})

describe('plural: the counted noun', () => {
  test('PLR-17 every noun of the README table takes the form its number asks for (needs native review)', () => {
    for (const [name, noun] of Object.entries(NOUNS)) {
      expect(counted(0, noun, plain), name).toBe(`0 ${noun.other}`)
      expect(counted(1, noun, plain), name).toBe(noun.one)
      expect(counted(2, noun, plain), name).toBe(noun.two)
      for (const n of [3, 7, 10, 103, 110, 2005]) expect(counted(n, noun, plain), `${name} ${n}`).toBe(`${n.toLocaleString('en-US')} ${noun.few}`)
      for (const n of [11, 12, 25, 99, 111, 199, 1011]) expect(counted(n, noun, plain), `${name} ${n}`).toBe(`${n.toLocaleString('en-US')} ${noun.many}`)
      for (const n of [100, 101, 102, 200, 1000, 1_000_000]) expect(counted(n, noun, plain), `${name} ${n}`).toBe(`${n.toLocaleString('en-US')} ${noun.other}`)
    }
    expect(counted(1, NOUNS['فاتورة'] as CountedNoun, plain)).toBe('فاتورة واحدة')
    expect(counted(5, NOUNS['عميل'] as CountedNoun, plain)).toBe('5 عملاء')
    expect(counted(15, NOUNS['جنيه'] as CountedNoun, plain)).toBe('15 جنيهًا')
    expect(counted(300, NOUNS['ريال'] as CountedNoun, plain)).toBe('300 ريال')
  })

  test('PLR-18 all 102 cases of the corpus fixture plural-agreement pass: category for each, phrase for the 96 that have one', () => {
    // The fixture writes its numerals without grouping («1000 ملف»), so grouping is switched off for this comparison.
    const ungrouped = { isolate: false, grouping: false } as const
    let phrases = 0
    for (const [id, count, nounKey, category, phrase] of FIXTURE_CASES) {
      expect(pluralCategory(count), id).toBe(category)
      if (nounKey !== null && phrase !== null) {
        expect(counted(count, FIXTURE_NOUNS[nounKey] as CountedNoun, ungrouped), id).toBe(phrase)
        phrases++
      }
    }
    expect(FIXTURE_CASES.length).toBe(102)
    expect(phrases).toBe(96)
  })

  test('PLR-19 the number follows the requested numerals and its groups are never joined by an ASCII space', () => {
    expect(counted(3, order, { numerals: 'arab', isolate: false })).toBe('٣ طلبات')
    expect(counted(11, order, { numerals: 'arab', isolate: false })).toBe('١١ طلبًا')
    expect(counted(1234567, order, { numerals: 'arab', isolate: false })).toBe(`١${NNBSP}٢٣٤${NNBSP}٥٦٧ طلبًا`)
    expect(counted(1234567, order, plain)).toBe('1,234,567 طلبًا')
    expect(counted(1234567, order, { grouping: false, isolate: false })).toBe('1234567 طلبًا')
    expect(counted(1234567, order, { grouping: false, numerals: 'arab', isolate: false })).toBe('١٢٣٤٥٦٧ طلبًا')
    expect(counted('١٢', order, plain)).toBe('12 طلبًا')
    expect(counted('۱۲', order, { numerals: 'arab', isolate: false })).toBe('١٢ طلبًا')
    const random = mulberry32(7)
    for (let i = 0; i < 600; i++) {
      const n = Math.floor(random() * 10 ** (1 + Math.floor(random() * 12)))
      for (const numerals of ['latn', 'arab'] as const) {
        const phrase = counted(n, order, { numerals })
        expect(phrase, phrase).not.toMatch(/[0-9٠-٩۰-۹] +[0-9٠-٩۰-۹]/)
        expect(phrase, phrase).not.toMatch(numerals === 'arab' ? /[0-9]/ : /[٠-٩۰-۹]/)
      }
    }
  })

  test('PLR-20 one and two are written in words by default; `oneTwo: "numeral"` keeps a digit for tables and badges', () => {
    expect(counted(1, order, plain)).toBe('طلب واحد')
    expect(counted(2, order, plain)).toBe('طلبان')
    expect(counted(1, order, { oneTwo: 'numeral', isolate: false })).toBe('1 طلب')
    expect(counted(2, order, { oneTwo: 'numeral', numerals: 'arab', isolate: false })).toBe('٢ طلب')
    // 101 and 102 are `other` in CLDR, not one and two: the numeral stays.
    expect(counted(101, order, plain)).toBe('101 طلب')
    expect(counted(102, order, plain)).toBe('102 طلب')
  })

  test('PLR-21 zero uses the caller’s phrase when given, and the numeral with the singular otherwise', () => {
    expect(counted(0, order, plain)).toBe('0 طلب')
    expect(counted(0, { ...order, zero: 'لا طلبات' }, plain)).toBe('لا طلبات')
    expect(counted(0, { ...order, zero: 'لا طلبات' }, { numerals: 'arab', isolate: false })).toBe('لا طلبات')
    expect(counted(0, order, { numerals: 'arab', isolate: false })).toBe('٠ طلب')
  })

  test('PLR-22 a number written with fraction digits keeps its numeral and its digits', () => {
    expect(counted(1.5, order, plain)).toBe('1.5 طلب')
    expect(counted(2.5, order, { numerals: 'arab', isolate: false })).toBe('٢٫٥ طلب')
    expect(counted('1.0', order, plain)).toBe('1.0 طلب')
    expect(counted('2.00', order, plain)).toBe('2.00 طلب')
    expect(counted('0.0', { ...order, zero: 'لا طلبات' }, plain)).toBe('0.0 طلب')
    expect(counted('3.0', order, plain)).toBe('3.0 طلبات')
    expect(counted('12.50', NOUNS['جنيه'] as CountedNoun, plain)).toBe('12.50 جنيه')
    expect(counted('١٢٣٤٫٥٠', NOUNS['جنيه'] as CountedNoun, { numerals: 'arab', isolate: false })).toBe(`١${NNBSP}٢٣٤٫٥٠ جنيه`)
  })

  test('PLR-23 the phrase is one isolate by default, so the number stays before its noun in an LTR line too', () => {
    for (const n of [0, 1, 2, 3, 11, 100, 1.5]) {
      const phrase = counted(n, order)
      expect(phrase.startsWith(FSI) && phrase.endsWith(PDI), phrase).toBe(true)
      expect(phrase.slice(1, -1)).toBe(counted(n, order, plain))
      expect(phrase.slice(1, -1)).not.toMatch(/[\u2066-\u2069]/)
    }
    // Nouns with tashkeel, tatweel or mixed script are passed through untouched.
    const marked = { one: 'مَلَفٌّ واحد', two: 'مَلَفّان', few: 'مـلـفـات', many: 'ملفًّا', other: 'ملف PDF' }
    expect(counted(4, marked, plain)).toBe('4 مـلـفـات')
    expect(counted(100, marked, plain)).toBe('100 ملف PDF')
    expect(counted(1, marked, plain)).toBe('مَلَفٌّ واحد')
  })

  test('PLR-24 a noun with a missing form, a negative count and a count that is not finite are typed errors with a fix', () => {
    const incomplete = { one: 'طلب واحد', two: 'طلبان', other: 'طلب' } as unknown as CountedNoun
    let error: unknown
    try {
      counted(1, incomplete)
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(PluralError)
    expect((error as PluralError).code).toBe('missing-plural-form')
    expect((error as PluralError).missing).toEqual(['few', 'many'])
    expect((error as PluralError).fix).toMatch(/Add `few`, `many`/)
    // @ts-expect-error `few` and `many` are required by the type as well
    expect(() => counted(1, { one: 'طلب واحد', two: 'طلبان', other: 'طلب' })).toThrowError(PluralError)
    expect(() => counted(5, { ...order, few: '' })).toThrowError(/missing: few/)
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, '-3']) {
      expect(() => counted(bad, order), String(bad)).toThrowError(/invalid-count/)
    }
    expect(() => counted('3 طلبات', order)).toThrowError(/invalid-number/)
    expect(counted(-0, order, plain)).toBe('0 طلب')
  })

  test('PLR-25 budget: 100000 categories and 20000 counted phrases each take well under two seconds', () => {
    const startCategories = performance.now()
    let many = 0
    for (let n = 0; n < 100000; n++) if (pluralCategory(n) === 'many') many++
    const categoriesMs = performance.now() - startCategories
    expect(many).toBe(89000)
    const startCounted = performance.now()
    let length = 0
    for (let n = 0; n < 20000; n++) length += counted(n, order, { numerals: 'arab' }).length
    const countedMs = performance.now() - startCounted
    expect(length).toBeGreaterThan(0)
    expect(categoriesMs).toBeLessThan(2000)
    expect(countedMs).toBeLessThan(2000)
  })
})
