/**
 * arabic.plural.v1 — adversarial tests added by the independent review: inputs the first suite did not reach
 * (exponent floats, signed zeros, mixed digit systems, values that cannot be serialized, options that do not exist,
 * a runtime without Intl). Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { isolateValue, stripIsolates } from '../list/isolate'
import { PluralError, counted, ordinalCategory, pluralCategories, pluralCategory, selectPlural, type CountedNoun, type PluralCategory } from './index'

const FSI = '\u2068'
const PDI = '\u2069'
const NNBSP = '\u202f'
const order: CountedNoun = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
const plain = { isolate: false } as const
const hasIntl = typeof Intl !== 'undefined' && typeof Intl.PluralRules === 'function'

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

function caught(run: () => unknown): PluralError {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(PluralError)
    return error as PluralError
  }
  throw new Error('expected a PluralError')
}

/** The three rules written the slow way on BigInt, as models that share no code with ./rules. */
function modelArabic(integer: bigint, fractionIsZero: boolean): PluralCategory {
  if (!fractionIsZero) return 'other'
  if (integer === 0n) return 'zero'
  if (integer === 1n) return 'one'
  if (integer === 2n) return 'two'
  const mod = integer % 100n
  return mod >= 3n && mod <= 10n ? 'few' : mod >= 11n ? 'many' : 'other'
}
function modelEnglishCardinal(integer: bigint, fractionDigits: number): PluralCategory {
  return integer === 1n && fractionDigits === 0 ? 'one' : 'other'
}
function modelEnglishOrdinal(integer: bigint, fractionIsZero: boolean): PluralCategory {
  if (!fractionIsZero) return 'other'
  const mod10 = integer % 10n
  const mod100 = integer % 100n
  if (mod10 === 1n && mod100 !== 11n) return 'one'
  if (mod10 === 2n && mod100 !== 12n) return 'two'
  if (mod10 === 3n && mod100 !== 13n) return 'few'
  return 'other'
}

const DIGITS = { latn: '0123456789', arab: '٠١٢٣٤٥٦٧٨٩', arabext: '۰۱۲۳۴۵۶۷۸۹' } as const
const SYSTEMS = ['latn', 'arab', 'arabext'] as const

describe('plural review: numbers as they are written', () => {
  test('PLR-26 floats that JavaScript prints with an exponent keep every digit: 1e-7 is «0.0000001», 1e21 has 22 digits', () => {
    expect(counted(1e-7, order, plain)).toBe('0.0000001 طلب')
    expect(counted(1.5e-7, order, plain)).toBe('0.00000015 طلب')
    expect(counted(2.5e-10, order, { ...plain, numerals: 'arab' })).toBe('٠٫٠٠٠٠٠٠٠٠٠٢٥ طلب')
    expect(counted(1e21, order, { ...plain, grouping: false })).toBe(`1${'0'.repeat(21)} طلب`)
    expect(counted(1.2345e22, order, { ...plain, grouping: false })).toBe(`12345${'0'.repeat(18)} طلب`)
    // A float is read as String prints it. 2 ** 70 is 1180591620717411303424, printed as 1.1805916207174113e+21:
    // the last digits are gone before this module sees them, so a count that large must be passed as a string.
    expect(pluralCategory(2 ** 70)).toBe('other')
    expect(counted(2 ** 70, order, { ...plain, grouping: false })).toBe('1180591620717411300000 طلب')
    expect(pluralCategory(String(2n ** 70n))).toBe('many')
    expect(counted(String(2n ** 70n), order, { ...plain, grouping: false })).toBe('1180591620717411303424 طلبًا')
    expect(pluralCategory(Number.MAX_VALUE)).toBe('other')
    expect(pluralCategory(Number.MIN_VALUE)).toBe('other')
    expect(pluralCategory(Number.MAX_SAFE_INTEGER)).toBe(modelArabic(BigInt(Number.MAX_SAFE_INTEGER), true))
  })

  test('PLR-27 zero is zero however its sign is written: -0, "-0", "−0", "+0" and "-0.0" are counts, not negative numbers', () => {
    const noun = { ...order, zero: 'لا طلبات' }
    for (const zero of [0, -0, '0', '-0', '\u22120', '+0', '00', '-000']) {
      expect(pluralCategory(zero), String(zero)).toBe('zero')
      expect(counted(zero, noun, plain), String(zero)).toBe('لا طلبات')
    }
    // Written with fraction digits it keeps its numeral and loses the sign: there is no «-0.0 طلب».
    expect(counted('-0.0', noun, plain)).toBe('0.0 طلب')
    expect(counted('-0.00', noun, { ...plain, numerals: 'arab' })).toBe('٠٫٠٠ طلب')
    // The smallest real negative is still refused.
    expect(caught(() => counted('-0.01', noun)).code).toBe('invalid-count')
    expect(caught(() => counted(-Number.MIN_VALUE, noun)).code).toBe('invalid-count')
  })

  test('PLR-28 mixed digit systems, bidi marks between digits and both decimal separators read as one number; look-alikes are refused', () => {
    expect(pluralCategory('1٠')).toBe('few') // 10
    expect(pluralCategory('١٢۳')).toBe('many') // 123
    expect(pluralCategory('1\u200f1')).toBe('many') // RLM between the digits of 11
    expect(pluralCategory('\u2067١٠٢\u2069')).toBe('other') // RLI…PDI around 102
    expect(pluralCategory('\u061c٣\u061c')).toBe('few') // Arabic letter marks
    expect(pluralCategory('۲٫۰')).toBe('two')
    expect(pluralCategory('۲.۵')).toBe('other')
    expect(counted('١٢۳٤', order, { ...plain, numerals: 'arab' })).toBe(`١${NNBSP}٢٣٤ طلبًا`)
    for (const bad of ['٣ـ', 'ـ٣', '٣ً', '３', '1٬000', '1,000', '1 000', '1\u00a0000', '1٫٫5', '1.2.3', '٫5', '5٫', '1e3', '0x10', 'Infinity', 'NaN', '', ' ', '\u200f', '١٢ طلبًا', '½', '²']) {
      expect(caught(() => pluralCategory(bad)).code, JSON.stringify(bad)).toBe('invalid-number')
      expect(caught(() => counted(bad, order)).code, JSON.stringify(bad)).toBe('invalid-number')
    }
  })

  test('PLR-29 seed 77031: 1500 random numbers of up to 40 digits in three digit systems agree with BigInt models for ar, en and en ordinals', () => {
    const random = mulberry32(77031)
    const pick = (max: number) => Math.floor(random() * max)
    for (let i = 0; i < 1500; i++) {
      const length = 1 + pick(random() < 0.5 ? 4 : 40)
      let integer = ''
      for (let d = 0; d < length; d++) integer += String(pick(10))
      // Half of the cases land on the interesting endings.
      if (random() < 0.5) integer = integer.slice(0, -2) + String(pick(15)).padStart(Math.min(2, integer.length), '0').slice(-Math.min(2, integer.length))
      const fractionLength = random() < 0.6 ? 0 : 1 + pick(4)
      let fraction = ''
      for (let d = 0; d < fractionLength; d++) fraction += random() < 0.5 ? '0' : String(pick(10))
      const sign = random() < 0.15 ? '-' : ''
      // Each digit in its own system: «1٢۳».
      const mixed = (text: string) => [...text].map((ch) => DIGITS[SYSTEMS[pick(3)] as (typeof SYSTEMS)[number]][Number(ch)]).join('')
      const written = sign + mixed(integer) + (fraction === '' ? '' : (random() < 0.5 ? '.' : '٫') + mixed(fraction))
      const value = BigInt(integer)
      const fractionIsZero = /^0*$/.test(fraction)
      expect(pluralCategory(written), written).toBe(modelArabic(value, fractionIsZero))
      expect(pluralCategory(written, 'ar-SA'), written).toBe(modelArabic(value, fractionIsZero))
      expect(pluralCategory(written, 'en'), written).toBe(modelEnglishCardinal(value, fraction.length))
      expect(ordinalCategory(written, 'en-US'), written).toBe(modelEnglishOrdinal(value, fractionIsZero))
      expect(ordinalCategory(written), written).toBe('other')
    }
  })

  test.skipIf(!hasIntl)('PLR-30 negative numbers take the category of their absolute value, as Intl.PluralRules does, for -1200…-1 and negative decimals', () => {
    const ar = new Intl.PluralRules('ar')
    const en = new Intl.PluralRules('en')
    const enOrdinal = new Intl.PluralRules('en', { type: 'ordinal' })
    for (let n = -1200; n < 0; n++) {
      expect(pluralCategory(n), String(n)).toBe(ar.select(n))
      expect(pluralCategory(n, 'en'), String(n)).toBe(en.select(n))
      expect(ordinalCategory(n, 'en'), String(n)).toBe(enOrdinal.select(n))
      expect(pluralCategory(n / 4), String(n / 4)).toBe(ar.select(n / 4))
      expect(pluralCategory(n / 4, 'en'), String(n / 4)).toBe(en.select(n / 4))
    }
  })

  test('PLR-31 a 5000-digit count is classified by its last digits and written without losing one, well inside 250 ms', () => {
    const start = performance.now()
    const body = '7'.repeat(4998)
    expect(pluralCategory(`${body}03`)).toBe('few')
    expect(pluralCategory(`${body}11`)).toBe('many')
    expect(pluralCategory(`${body}00`)).toBe('other')
    expect(pluralCategory(`${body}01`, 'en')).toBe('other')
    expect(ordinalCategory(`${body}12`, 'en')).toBe('other')
    expect(ordinalCategory(`${body}22`, 'en')).toBe('two')
    const phrase = counted(`${body}11`, order, { ...plain, numerals: 'arab' })
    expect(phrase.endsWith(' طلبًا')).toBe(true)
    expect(phrase.replace(/[^٠-٩]/g, '').length).toBe(5000)
    expect(/[٠-٩] [٠-٩]/.test(phrase)).toBe(false)
    expect(performance.now() - start).toBeLessThan(250)
  })
})

describe('plural review: refusing instead of guessing', () => {
  test('PLR-32 a numbering system or a oneTwo mode that does not exist is `invalid-option`; it used to print Arabic-Indic digits for any unknown name', () => {
    for (const numerals of ['arabext', 'ARAB', 'Latn', 'hanidec', '', null, 0, {}]) {
      const error = caught(() => counted(1234, order, { numerals: numerals as never }))
      expect(error.code, String(numerals)).toBe('invalid-option')
      expect(error.fix).toMatch(/'latn'.*'arab'/)
      expect(error.messageAr).toMatch(/numerals/)
    }
    for (const oneTwo of ['digits', 'word', 'NUMERAL', '', null, true]) {
      const error = caught(() => counted(1, order, { oneTwo: oneTwo as never }))
      expect(error.code, String(oneTwo)).toBe('invalid-option')
      expect(error.fix).toMatch(/'words'.*'numeral'/)
    }
    // `undefined` and a missing options object mean the defaults, as for every optional argument.
    expect(counted(3, order, { numerals: undefined, oneTwo: undefined, grouping: undefined, isolate: undefined })).toBe(`${FSI}3 طلبات${PDI}`)
    expect(counted(3, order, null as never)).toBe(`${FSI}3 طلبات${PDI}`)
    expect(counted(3, order, undefined)).toBe(`${FSI}3 طلبات${PDI}`)
  })

  test('PLR-33 a `zero` phrase that is empty or not text, and a form that is only spaces, are `missing-plural-form`; they used to print nothing', () => {
    for (const zero of ['', '   ', '\u00a0', null, 0, 5, false, {}]) {
      const error = caught(() => counted(0, { ...order, zero: zero as never }))
      expect(error.code, String(zero)).toBe('missing-plural-form')
      expect(error.missing).toEqual(['zero'])
      // Checked on every call, not only when the count is 0.
      expect(caught(() => counted(7, { ...order, zero: zero as never })).missing).toEqual(['zero'])
    }
    expect(caught(() => counted(3, { ...order, few: '   ' })).missing).toEqual(['few'])
    expect(caught(() => counted(3, { ...order, one: '\t', other: '\n' })).missing).toEqual(['one', 'other'])
    expect(caught(() => counted(3, { ...order, zero: '', many: '' })).missing).toEqual(['zero', 'many'])
    for (const noun of [null, undefined, 'طلب', 5, [], ['a', 'b', 'c', 'd', 'e'], () => 'طلب']) {
      expect(caught(() => counted(3, noun as never)).missing, String(noun)).toEqual(['one', 'two', 'few', 'many', 'other'])
    }
    // `zero: undefined` is the same as leaving it out.
    expect(counted(0, { ...order, zero: undefined }, plain)).toBe('0 طلب')
  })

  test('PLR-34 a count that cannot be serialized (BigInt, symbol, circular object) is still a typed `invalid-number`, not a TypeError from the error message', () => {
    const circular: Record<string, unknown> = {}
    circular.self = circular
    for (const value of [5n, 10n ** 30n, Symbol('n'), circular, () => 3, undefined, null, true, [], [3], new Date(0)]) {
      const error = caught(() => pluralCategory(value as never))
      expect(error.code).toBe('invalid-number')
      expect(error.message).toMatch(/is not a number or a plain decimal string/)
      expect(error.messageAr).toMatch(/ليست رقمًا/)
      expect(caught(() => counted(value as never, order)).code).toBe('invalid-number')
      expect(caught(() => selectPlural(value as never, { zero: 'z', one: 'o', two: 't', few: 'f', many: 'm', other: 'x' })).code).toBe('invalid-number')
    }
    expect(caught(() => pluralCategory(5n as never)).message).toContain('5n')
    // The same holds for a locale that cannot be serialized.
    for (const locale of [5n, Symbol('ar'), circular, null, 0, ['ar']]) {
      expect(caught(() => pluralCategory(1, locale as never)).code).toBe('unsupported-locale')
      expect(caught(() => pluralCategories(locale as never)).code).toBe('unsupported-locale')
    }
  })

  test('PLR-35 malformed and look-alike locale tags are `unsupported-locale`, never read as Arabic: "ar-", " ar", "arabic", "ar.UTF-8", «ع»', () => {
    for (const locale of ['ar-', '-ar', ' ar', 'ar ', 'arabic-language', 'ar.UTF-8', 'ar@calendar=islamic', 'a', '', 'ع', 'ar\u200f', 'ar--EG', 'en-', 'e n', 'x-ar', 'und', 'root', '*']) {
      expect(caught(() => pluralCategory(3, locale)).code, JSON.stringify(locale)).toBe('unsupported-locale')
      expect(caught(() => selectPlural(3, { other: 'x' }, locale)).code, JSON.stringify(locale)).toBe('unsupported-locale')
    }
    // Well-formed tags of the two built-in languages are read by their language subtag, whatever the case or separator.
    for (const locale of ['ar', 'AR', 'Ar-eg', 'ar_SA', 'ar-EG-u-nu-arab', 'ar-Arab-EG', 'ar-001']) expect(pluralCategory(11, locale), locale).toBe('many')
    for (const locale of ['en', 'EN', 'en_GB', 'en-u-nu-arab', 'en-Latn-US']) expect(pluralCategory(11, locale), locale).toBe('other')
  })

  test('PLR-36 with Intl.PluralRules taken away, Arabic and English answer exactly as before and any other language is `unsupported-locale`', () => {
    const holder = Intl as unknown as { PluralRules: unknown }
    const original = holder.PluralRules
    const expected = [0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 1.5, '1.0'].map((n) => [pluralCategory(n), pluralCategory(n, 'en'), ordinalCategory(n, 'en')])
    holder.PluralRules = undefined
    try {
      expect([0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 1.5, '1.0'].map((n) => [pluralCategory(n), pluralCategory(n, 'en'), ordinalCategory(n, 'en')])).toEqual(expected)
      expect(pluralCategories('ar')).toEqual(['zero', 'one', 'two', 'few', 'many', 'other'])
      expect(pluralCategories('en-GB')).toEqual(['one', 'other'])
      expect(pluralCategories('en', 'ordinal')).toEqual(['one', 'two', 'few', 'other'])
      expect(counted(11, order, plain)).toBe('11 طلبًا')
      expect(selectPlural(1, { one: 'item', other: 'items' }, 'en')).toBe('item')
      // German is served by Intl on this machine; without Intl it is refused, not answered with English rules.
      expect(caught(() => pluralCategory(1, 'de')).code).toBe('unsupported-locale')
      expect(caught(() => pluralCategories('de')).code).toBe('unsupported-locale')
    } finally {
      holder.PluralRules = original
    }
    expect(typeof Intl.PluralRules).toBe(typeof original)
  })
})

describe('plural review: the phrase', () => {
  test('PLR-37 the same call gives the same phrase, isolating twice changes nothing, and neither the noun nor the options are written to', () => {
    const noun = Object.freeze({ ...order, zero: 'لا طلبات' })
    const options = Object.freeze({ numerals: 'arab', oneTwo: 'numeral' } as const)
    for (const n of [0, 1, 2, 3, 11, 100, 1234567, '2.50']) {
      const once = counted(n, noun, options)
      expect(counted(n, noun, options)).toBe(once)
      expect(isolateValue(once)).toBe(once)
      expect(once.startsWith(FSI) && once.endsWith(PDI)).toBe(true)
      expect(stripIsolates(once)).toBe(counted(n, noun, { ...options, isolate: false }))
      expect(stripIsolates(once)).not.toMatch(/[\u2066-\u2069]/)
    }
    expect(noun).toEqual({ ...order, zero: 'لا طلبات' })
  })

  test('PLR-38 forms with tashkeel, tatweel, an emoji or Latin text are written code unit for code unit, and a form cannot break out of the phrase’s isolate', () => {
    const marked: CountedNoun = { one: 'طَلَبٌ واحدٌ', two: 'طَلَبانِ', few: 'طَلَباتٍ', many: 'طَلَبًا', other: 'طَلَبٍ' }
    expect(counted(1, marked, plain)).toBe('طَلَبٌ واحدٌ')
    expect(counted(5, marked, plain)).toBe('5 طَلَباتٍ')
    expect(counted(12, marked, { ...plain, numerals: 'arab' })).toBe('١٢ طَلَبًا')
    expect(counted(4, { ...order, few: 'طـــلبات' }, plain)).toBe('4 طـــلبات')
    expect(counted(4, { ...order, few: '📦 طرود' }, plain)).toBe('4 📦 طرود')
    expect(counted(4, { ...order, few: 'SKU' }, { numerals: 'arab' })).toBe(`${FSI}٤ SKU${PDI}`)
    // A stray PDI in a form is dropped and an unclosed opener is closed, so what follows the phrase stays outside it.
    const hostile = counted(4, { ...order, few: `${PDI}طلبات\u2067` })
    expect(hostile).toBe(`${FSI}4 طلبات\u2067${PDI}${PDI}`)
    let depth = 0
    for (const ch of hostile) {
      if (ch === FSI || ch === '\u2066' || ch === '\u2067') depth++
      else if (ch === PDI) depth--
      expect(depth).toBeGreaterThanOrEqual(0)
    }
    expect(depth).toBe(0)
  })

  test('PLR-39 seed 4409: for 600 random counts no phrase has an ASCII space or a Latin comma between Arabic-Indic digit groups, and its digits are the count’s', () => {
    const random = mulberry32(4409)
    for (let i = 0; i < 600; i++) {
      const length = 1 + Math.floor(random() * 18)
      let integer = String(1 + Math.floor(random() * 9))
      for (let d = 1; d < length; d++) integer += String(Math.floor(random() * 10))
      const fraction = random() < 0.3 ? `.${Math.floor(random() * 1000)}` : ''
      const written = integer + fraction
      const arab = counted(written, order, { ...plain, numerals: 'arab', oneTwo: 'numeral' })
      const latn = counted(written, order, { ...plain, oneTwo: 'numeral' })
      expect(arab, written).not.toMatch(/[٠-٩][ ,.][٠-٩]/)
      expect(arab, written).not.toMatch(/[0-9]/)
      expect(latn, written).not.toMatch(/[0-9] [0-9]/)
      expect(latn, written).not.toMatch(/[٠-٩\u202f٫]/)
      const digitsOf = (text: string) => text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[^0-9]/g, '')
      expect(digitsOf(arab), written).toBe(written.replace('.', ''))
      expect(digitsOf(latn), written).toBe(written.replace('.', ''))
      // The noun form is the one the BigInt model asks for.
      const category = modelArabic(BigInt(integer), fraction === '' || /^\.0*$/.test(fraction))
      const form = category === 'few' ? order.few : category === 'many' ? order.many : order.other
      expect(latn.endsWith(` ${form}`), `${written} → ${latn}`).toBe(true)
    }
  })
})
