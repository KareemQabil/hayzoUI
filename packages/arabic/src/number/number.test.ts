/**
 * @hayzo/arabic/number — unit suite. IDs NUM-01 … Evidence level: unit-verified only (Node).
 * Invisible and look-alike characters are written as \u escapes on purpose.
 */
import { describe, expect, test } from 'vitest'
import {
  NUMBER_NUMERALS,
  NUMBER_SYMBOLS,
  NumberUsageError,
  ROUNDING_MODES,
  addDecimal,
  compareDecimal,
  decimal,
  describeNumberError,
  formatNumber,
  fromUnscaled,
  isDecimal,
  multiplyDecimal,
  negateDecimal,
  padDecimal,
  parseNumber,
  roundDecimal,
  shiftDecimal,
  stripTrailingZeros,
  subtractDecimal,
  toCanonical,
  toNumber,
  transliterateDigits,
  unscaledValue,
  type NumberErrorCode,
  type NumberNumerals,
  type ParseNumberOptions,
  type RoundingMode,
} from './index'
import { CORPUS_AMOUNT_CASES, type CorpusAmountCase } from './fixtures/corpus-amounts'
import { formatNumber as formatViaPackage, parseNumber as parseViaPackage } from '@hayzo/arabic/number'

// Small deterministic PRNG (mulberry32); every property states its seed in the title.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1))
const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T
const digitString = (r: () => number, length: number) => Array.from({ length }, () => String(int(r, 0, 9))).join('')

const NBSP = '\u00a0'
const NNBSP = '\u202f'
const THIN = '\u2009'
const ARABIC_DECIMAL = '\u066b'
const ARABIC_THOUSANDS = '\u066c'
const ARABIC_COMMA = '\u060c'
const ARABIC_PERCENT = '\u066a'
const MINUS_SIGN = '\u2212'
const RLM = '\u200f'
const LRM = '\u200e'
const ALM = '\u061c'

const arab = (s: string) => transliterateDigits(s, 'arab')
const ext = (s: string) => transliterateDigits(s, 'arabext')
const code = (text: string, options?: ParseNumberOptions): NumberErrorCode | undefined => parseNumber(text, options).error?.code
const canon = (text: string, options?: ParseNumberOptions): string | null => parseNumber(text, options).canonical
const usage = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof NumberUsageError) return e.code
    throw e
  }
  return 'did-not-throw'
}

describe('README', () => {
  test('NUM-01 the smallest usage in the README works exactly as written', () => {
    // import { parseNumber, formatNumber } from '@hayzo/arabic/number'
    const typed = parseViaPackage('١٬٢٥٠٫٥٠') // what a person typed or pasted
    expect(typed.status).toBe('valid')
    expect(typed.canonical).toBe('1250.50') // exact; null when empty or invalid
    expect(formatViaPackage(typed.value, { numerals: 'arab' })).toBe('١\u202f٢٥٠٫٥٠')
    expect(formatViaPackage(typed.value)).toBe('1,250.50')
    expect(parseViaPackage).toBe(parseNumber)
    expect(formatViaPackage).toBe(formatNumber)
  })
})

describe('parseNumber — digits and separators', () => {
  test('NUM-02 Latin, Arabic-Indic, Extended Arabic-Indic and mixed digits give the same exact value', () => {
    const expected = decimal('1234.50')
    for (const text of ['1234.50', arab('1234') + ARABIC_DECIMAL + arab('50'), ext('1234') + ARABIC_DECIMAL + ext('50'), ext('1234') + '.' + ext('50'), '١٢34.٥0', '۱۲٣٤٫5۰']) {
      const r = parseNumber(text)
      expect(r.status, text).toBe('valid')
      expect(r.value, text).toEqual(expected)
    }
    expect(parseNumber('١٢٣').steps).toEqual([{ kind: 'digits', count: 3, detail: 'arab' }])
    expect(parseNumber('۱۲۳').steps).toEqual([{ kind: 'digits', count: 3, detail: 'arabext' }])
    expect(parseNumber('١۲3').steps).toEqual([
      { kind: 'digits', count: 1, detail: 'arab' },
      { kind: 'digits', count: 1, detail: 'arabext' },
    ])
  })

  test('NUM-03 "." and «٫» are decimal separators; a leading or trailing one is accepted', () => {
    expect(canon('12.5')).toBe('12.5')
    expect(canon('١٢٫٥')).toBe('12.5')
    expect(canon('.5')).toBe('0.5')
    expect(canon('٫٥')).toBe('0.5')
    expect(canon('1234.')).toBe('1234')
    expect(parseNumber('12.50').value).toEqual({ sign: 1, digits: '1250', scale: 2 })
    expect(parseNumber('12٫5').steps).toContainEqual({ kind: 'decimal', detail: 'arabic' })
    expect(parseNumber('12.5').steps).toContainEqual({ kind: 'decimal', detail: 'dot' })
    expect(code('1٫2.3')).toBe('multiple-decimal')
    expect(code('1.2.3')).toBe('multiple-decimal')
    expect(code('.')).toBe('no-digits')
    expect(code('٫')).toBe('no-digits')
  })

  test('NUM-04 «٬», NBSP, NNBSP, thin space and ASCII space group in threes, alone or mixed', () => {
    for (const sep of [ARABIC_THOUSANDS, NBSP, NNBSP, THIN, ' ']) {
      expect(canon(`1${sep}234${sep}567.89`), JSON.stringify(sep)).toBe('1234567.89')
      expect(canon(arab('12') + sep + arab('345')), JSON.stringify(sep)).toBe('12345')
    }
    expect(canon(`1${ARABIC_THOUSANDS}234 567`)).toBe('1234567')
    expect(parseNumber(`1${NNBSP}234${NNBSP}567`).steps).toContainEqual({ kind: 'grouping', count: 2 })
    expect(canon('000 123')).toBe('123')
  })

  test('NUM-05 grouping that is not in threes, or inside the fraction, is invalid-grouping', () => {
    for (const text of ['12 34', '1 2345', '1234 567', `12${ARABIC_THOUSANDS}34`, `1${NNBSP}23`, `${ARABIC_THOUSANDS}123`, `1${ARABIC_THOUSANDS}${ARABIC_THOUSANDS}234`, '1.234 5', `1${ARABIC_DECIMAL}234${NNBSP}567`, `123${ARABIC_THOUSANDS}`]) {
      expect(code(text), JSON.stringify(text)).toBe('invalid-grouping')
      expect(parseNumber(text).value).toBeNull()
    }
  })
})

describe('parseNumber — the ambiguous comma', () => {
  test('NUM-06 an unpinned "," or «،» is never read silently: ambiguous-comma with both readings as suggestions', () => {
    for (const text of ['1,234', `1${ARABIC_COMMA}234`, arab('1') + ARABIC_COMMA + arab('234')]) {
      const r = parseNumber(text)
      expect(r.status).toBe('invalid')
      expect(r.value).toBeNull()
      expect(r.canonical).toBeNull()
      expect(r.error?.code).toBe('ambiguous-comma')
      expect(r.suggestions.map((s) => [s.kind, s.canonical])).toEqual([
        ['comma-as-decimal', '1.234'],
        ['comma-as-grouping', '1234'],
      ])
    }
    expect(parseNumber('1,234').error?.char).toBe(',')
    expect(parseNumber(`1${ARABIC_COMMA}234`).error?.char).toBe(ARABIC_COMMA)
  })

  test('NUM-07 only readings that are valid numbers are suggested, and the error stays even when one is left', () => {
    const suggestions = (text: string, o?: ParseNumberOptions) => parseNumber(text, o).suggestions.map((s) => `${s.kind}=${s.canonical}`)
    expect(suggestions('12,5')).toEqual(['comma-as-decimal=12.5'])
    expect(suggestions('1.234,56')).toEqual(['comma-as-decimal=1234.56'])
    expect(suggestions('1 250,50')).toEqual(['comma-as-decimal=1250.50'])
    expect(suggestions('1.5,2')).toEqual([])
    expect(suggestions('1,234', { maxFractionDigits: 2 })).toEqual(['comma-as-grouping=1234'])
    expect(suggestions('1,234', { max: 100 })).toEqual(['comma-as-decimal=1.234'])
    for (const text of ['12,5', '1.234,56', '1.5,2', '1,', ',5']) expect(code(text), text).toBe('ambiguous-comma')
    expect(code(',')).toBe('no-digits')
    // The inputs that made the amount parser recurse without end (corpus audit, AM-044 family) return normally.
    for (const text of ['1.234,56', '1.2,3', '0.5,5', '12.5,', '١٫٢٣٤،٥٦']) expect(parseNumber(text).status, text).toBe('invalid')
  })

  test('NUM-08 pinning the convention reads spreadsheet and chat formats without guessing', () => {
    expect(canon('1.250,50', { decimalSeparator: ',' })).toBe('1250.50')
    expect(canon('1 250,50', { decimalSeparator: ',' })).toBe('1250.50')
    expect(canon(`1${NBSP}250,50`, { decimalSeparator: ',' })).toBe('1250.50')
    expect(canon('1.250,50', { groupSeparator: '.' })).toBe('1250.50')
    expect(canon('1.250,50', { decimalSeparator: ',', groupSeparator: '.' })).toBe('1250.50')
    expect(canon('1,250.50', { groupSeparator: ',' })).toBe('1250.50')
    expect(canon('1,250.50', { decimalSeparator: '.' })).toBe('1250.50')
    expect(canon('1,250,000', { decimalSeparator: '.', groupSeparator: ',' })).toBe('1250000')
    expect(canon(`${arab('1250')}${ARABIC_COMMA}${arab('50')}`, { decimalSeparator: ',' })).toBe('1250.50')
    expect(parseNumber('1.250,50', { decimalSeparator: ',' }).steps).toEqual([
      { kind: 'decimal', detail: 'comma' },
      { kind: 'grouping', count: 1 },
    ])
    // «٫» and «٬» keep their meaning under either pin.
    for (const pin of [{ decimalSeparator: ',' }, { decimalSeparator: '.' }] as const) {
      expect(canon('١٬٢٥٠٫٥٠', pin)).toBe('1250.50')
    }
  })

  test('NUM-09 under a pin the other character must still group in threes; nothing is reinterpreted', () => {
    expect(code('1.5', { decimalSeparator: ',' })).toBe('invalid-grouping')
    expect(code('12,5', { decimalSeparator: '.' })).toBe('invalid-grouping')
    expect(code('1,2,3', { decimalSeparator: ',' })).toBe('multiple-decimal')
    expect(code('1,5٫2', { decimalSeparator: ',' })).toBe('multiple-decimal')
    expect(code('1,250.50', { decimalSeparator: ',' })).toBe('invalid-grouping')
  })

  test('NUM-10 re-parsing with a suggestion’s pin gives exactly that suggestion', () => {
    for (const text of ['1,234', '12,5', '1.234,56', '-1,000', '1 250,50', '٣،٥']) {
      const r = parseNumber(text)
      expect(r.suggestions.length, text).toBeGreaterThan(0)
      for (const s of r.suggestions) {
        const again = parseNumber(text, s.pin)
        expect(again.status, text).toBe('valid')
        expect(again.value, text).toEqual(s.value)
      }
    }
  })
})

describe('parseNumber — sign and percent', () => {
  test('NUM-11 the sign may lead or trail (the Arabic habit), as "-", U+2212 or "+"', () => {
    expect(canon('-50')).toBe('-50')
    expect(canon(`${MINUS_SIGN}50`)).toBe('-50')
    expect(canon('+50')).toBe('50')
    expect(canon('- 50')).toBe('-50')
    expect(canon('٥٠-')).toBe('-50')
    expect(canon(`٥٠${MINUS_SIGN}`)).toBe('-50')
    expect(canon('٥٠ -')).toBe('-50')
    expect(canon('50+')).toBe('50')
    expect(parseNumber('٥٠-').steps).toContainEqual({ kind: 'sign', detail: 'minus-trailing' })
    expect(parseNumber('-50').steps).toContainEqual({ kind: 'sign', detail: 'minus' })
    const zero = parseNumber('-0.00')
    expect(zero.value).toEqual({ sign: 0, digits: '0', scale: 2 })
    expect(zero.canonical).toBe('0.00')
  })

  test('NUM-12 a doubled or forbidden sign is an explicit error', () => {
    expect(code('--50')).toBe('invalid-character')
    expect(code('-50-')).toBe('sign-position')
    expect(code('+50-')).toBe('sign-position')
    expect(code('50--')).toBe('sign-position')
    expect(code('50-', { trailingSign: 'reject' })).toBe('sign-position')
    expect(code('5-0')).toBe('invalid-character')
    expect(code('-')).toBe('no-digits')
    expect(code('-50', { allowNegative: false })).toBe('negative-not-allowed')
    expect(code('٥٠-', { allowNegative: false })).toBe('negative-not-allowed')
    expect(code('-0', { allowNegative: false })).toBe('negative-not-allowed')
    expect(canon('+50', { allowNegative: false })).toBe('50')
  })

  test('NUM-13 "%" and «٪» on either side set percent: true and leave the figure as written', () => {
    for (const text of ['50%', `٥٠${ARABIC_PERCENT}`, '%50', '50 %', `${ARABIC_PERCENT} ٥٠`, `50${NNBSP}%`]) {
      const r = parseNumber(text)
      expect(r.status, text).toBe('valid')
      expect(r.percent, text).toBe(true)
      expect(r.canonical, text).toBe('50')
    }
    expect(canon('-5%')).toBe('-5')
    expect(canon('%-5')).toBe('-5')
    expect(canon('5%-')).toBe('-5')
    expect(canon(`12${ARABIC_DECIMAL}5${ARABIC_PERCENT}`)).toBe('12.5')
    expect(parseNumber('12.5').percent).toBe(false)
    expect(parseNumber('50%').steps).toContainEqual({ kind: 'percent', detail: 'trailing' })
    expect(parseNumber('%50').steps).toContainEqual({ kind: 'percent', detail: 'leading' })
    expect(toCanonical(shiftDecimal(parseNumber('12.5%').value!, -2))).toBe('0.125')
    expect(code('50%%')).toBe('invalid-character')
    expect(code('%50%')).toBe('invalid-character')
    expect(code('%')).toBe('no-digits')
    expect(code('50%', { allowPercent: false })).toBe('percent-not-allowed')
    expect(parseNumber('50%', { allowPercent: false }).value).toBeNull()
  })
})

describe('parseNumber — invisible characters, rejection, empty', () => {
  test('NUM-14 bidi controls are removed anywhere and counted in the trace', () => {
    const r = parseNumber(`${RLM}١٬٢٥٠٫٥٠${LRM}`)
    expect(r.canonical).toBe('1250.50')
    expect(r.steps[0]).toEqual({ kind: 'bidi', count: 2 })
    expect(canon('\u20661234.50\u2069')).toBe('1234.50')
    expect(canon(`12${RLM}34`)).toBe('1234')
    expect(canon(`${ALM}٥٠`)).toBe('50')
    expect(parseNumber('1234').steps).toEqual([])
    // The shapes CLDR writes for ar with arab digits (ALM before the minus, ALM after the percent sign) and with
    // latn digits (LRM around the signs). Written out, not taken from Intl, so the test does not depend on ICU.
    expect(canon(`${ALM}-١٬٢٣٤٫٥`)).toBe('-1234.5')
    expect(parseNumber(`١٢٫٥${ARABIC_PERCENT}${ALM}`)).toMatchObject({ canonical: '12.5', percent: true })
    expect(parseNumber(`${LRM}-12.5${LRM}%${LRM}`)).toMatchObject({ canonical: '-12.5', percent: true })
  })

  test('NUM-15 the trace lists every step in order', () => {
    const r = parseNumber(` ${RLM}${MINUS_SIGN}١٬٢٥٠٫٥٠٪ `)
    expect(r.canonical).toBe('-1250.50')
    expect(r.percent).toBe(true)
    expect(r.normalized).toBe(`${MINUS_SIGN}1${ARABIC_THOUSANDS}250${ARABIC_DECIMAL}50${ARABIC_PERCENT}`)
    expect(r.input).toBe(` ${RLM}${MINUS_SIGN}١٬٢٥٠٫٥٠٪ `)
    expect(r.steps).toEqual([
      { kind: 'bidi', count: 1 },
      { kind: 'trim' },
      { kind: 'digits', count: 6, detail: 'arab' },
      { kind: 'sign', detail: 'minus' },
      { kind: 'percent', detail: 'trailing' },
      { kind: 'decimal', detail: 'arabic' },
      { kind: 'grouping', count: 1 },
    ])
  })

  test('NUM-16 anything that is not part of a plain number is invalid-character and names the character', () => {
    const cases: Array<[string, string]> = [
      ['\uff11\uff12\uff13', '\uff11'], // fullwidth digits
      ['\u0967\u0968\u0969', '\u0967'], // Devanagari digits
      ['1\u200b234', '\u200b'], // zero width space
      ['1e3', 'e'],
      ['(50)', '('],
      ['$50', '$'],
      ['50 ج.م', 'ج'],
      ['EGP 50', 'E'],
      ['١٢٣ ألف', 'أ'],
      ["1'234", "'"],
      ['1_000', '_'],
      ['12\u064b', '\u064b'], // a stray tanween after digits
      ['1\u0640 2', '\u0640'], // tatweel
      ['0x1F', 'x'],
      ['1/2', '/'],
    ]
    for (const [text, char] of cases) {
      const r = parseNumber(text)
      expect(r.error, JSON.stringify(text)).toEqual({ code: 'invalid-character', char })
      expect(r.value).toBeNull()
    }
  })

  test('NUM-17 empty is not zero: blank input is status empty with a null value, "0" is a value', () => {
    for (const blank of ['', '   ', RLM, ` ${LRM}\u2067\u2069 `, NBSP, null, undefined]) {
      const r = parseNumber(blank)
      expect(r.status).toBe('empty')
      expect(r.value).toBeNull()
      expect(r.canonical).toBeNull()
      expect(r.error).toBeNull()
    }
    expect(parseNumber(null).input).toBe('')
    const zero = parseNumber('٠')
    expect(zero.status).toBe('valid')
    expect(zero.value).toEqual({ sign: 0, digits: '0', scale: 0 })
    expect(zero.canonical).toBe('0')
    expect(canon('000')).toBe('0')
    expect(canon('0.0')).toBe('0.0')
  })

  test('NUM-18 limits and bounds are errors with the limit attached; digits are never dropped or rounded', () => {
    expect(parseNumber('12.345', { maxFractionDigits: 2 }).error).toEqual({ code: 'too-many-fraction-digits', maxFractionDigits: 2 })
    expect(parseNumber('50.000', { maxFractionDigits: 2 }).error?.code).toBe('too-many-fraction-digits')
    expect(parseNumber('12.5', { maxFractionDigits: 0 }).error).toEqual({ code: 'too-many-fraction-digits', maxFractionDigits: 0 })
    expect(canon('12.', { maxFractionDigits: 0 })).toBe('12')
    expect(canon('999999999999999')).toBe('999999999999999')
    expect(parseNumber('1000000000000000').error).toEqual({ code: 'too-large', maxIntegerDigits: 15 })
    expect(canon('0000000000000000000001')).toBe('1')
    expect(canon('1000000000000000', { maxIntegerDigits: 30 })).toBe('1000000000000000')
    expect(canon('0.12345678901234567890')).toBe('0.12345678901234567890')
    expect(code('0.123456789012345678901')).toBe('too-many-fraction-digits')
    expect(parseNumber('4', { min: 5 }).error).toEqual({ code: 'below-min', bound: '5' })
    expect(parseNumber('10.01', { max: '10.00' }).error).toEqual({ code: 'above-max', bound: '10.00' })
    expect(canon('5', { min: 5, max: 5 })).toBe('5')
    expect(canon('-0.5', { min: decimal('-0.5') })).toBe('-0.5')
    expect(canon('7', { min: null, max: null })).toBe('7')
  })

  test('NUM-19 seed 20261223: 1000 random strings never throw, are deterministic, and only valid results carry a value', () => {
    const r = rng(20261223)
    const alphabet = ['0', '1', '9', '٠', '٥', '۹', '.', ',', ARABIC_DECIMAL, ARABIC_THOUSANDS, ARABIC_COMMA, ' ', NBSP, NNBSP, '-', MINUS_SIGN, '+', '%', ARABIC_PERCENT, RLM, LRM, 'a', 'ج', '(', '\u200b', '\ud83d\ude00', 'e']
    for (let i = 0; i < 1000; i++) {
      const text = Array.from({ length: int(r, 0, 12) }, () => pick(r, alphabet)).join('')
      const a = parseNumber(text)
      const b = parseNumber(text)
      expect(a).toEqual(b)
      expect(a.input).toBe(text)
      if (a.status === 'valid') {
        expect(isDecimal(a.value)).toBe(true)
        expect(a.error).toBeNull()
        expect(a.suggestions).toEqual([])
        // The canonical string is a fixed point.
        expect(parseNumber(a.canonical).value).toEqual(a.value)
      } else {
        expect(a.value).toBeNull()
        expect(a.canonical).toBeNull()
        expect(a.status === 'empty' ? a.error === null : a.error !== null).toBe(true)
      }
      if (a.error?.code !== 'ambiguous-comma') expect(a.suggestions).toEqual([])
    }
  })
})

describe('exact decimal values', () => {
  test('NUM-20 decimal() builds exact values from strings, numbers and bigints, and rejects everything else', () => {
    expect(decimal('1250.50')).toEqual({ sign: 1, digits: '125050', scale: 2 })
    expect(decimal('-0.05')).toEqual({ sign: -1, digits: '5', scale: 2 })
    expect(decimal('.5')).toEqual({ sign: 1, digits: '5', scale: 1 })
    expect(decimal('007')).toEqual({ sign: 1, digits: '7', scale: 0 })
    expect(decimal('12.')).toEqual({ sign: 1, digits: '12', scale: 0 })
    expect(decimal('-0')).toEqual({ sign: 0, digits: '0', scale: 0 })
    expect(decimal('+3')).toEqual({ sign: 1, digits: '3', scale: 0 })
    expect(decimal(0.1)).toEqual({ sign: 1, digits: '1', scale: 1 })
    expect(decimal(-0)).toEqual({ sign: 0, digits: '0', scale: 0 })
    expect(decimal(1250.5)).toEqual({ sign: 1, digits: '12505', scale: 1 })
    expect(toCanonical(decimal(1e21))).toBe('1000000000000000000000')
    expect(toCanonical(decimal(1.5e-7))).toBe('0.00000015')
    expect(toCanonical(decimal(-2.5e22))).toBe('-25000000000000000000000')
    expect(decimal(123456789012345678901234567890n)).toEqual({ sign: 1, digits: '123456789012345678901234567890', scale: 0 })
    expect(decimal(-5n)).toEqual({ sign: -1, digits: '5', scale: 0 })
    const d = decimal('1.5')
    expect(decimal(d)).toBe(d)
    expect(Object.isFrozen(d)).toBe(true)
    expect(JSON.parse(JSON.stringify(d))).toEqual(d)
    for (const bad of ['', ' 1', '1,5', '١٢', '1e3', '--1', '.', '-', 'abc', '1.2.3', '\u22121']) expect(usage(() => decimal(bad)), JSON.stringify(bad)).toBe('invalid-value')
    for (const bad of [NaN, Infinity, -Infinity]) expect(usage(() => decimal(bad))).toBe('invalid-value')
    for (const bad of [{ sign: -1, digits: '0', scale: 0 }, { sign: 1, digits: '05', scale: 0 }, { sign: 1, digits: '5', scale: -1 }, { sign: 1, digits: '5', scale: 1.5 }, {}, null, true]) {
      expect(isDecimal(bad)).toBe(false)
      expect(usage(() => decimal(bad as never))).toBe('invalid-value')
    }
    try {
      decimal('١٢')
    } catch (e) {
      expect((e as NumberUsageError).message).toContain('parseNumber')
      expect((e as NumberUsageError).fix.length).toBeGreaterThan(10)
    }
  })

  test('NUM-21 arithmetic is exact where floats are not', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    expect(toCanonical(addDecimal('0.1', '0.2'))).toBe('0.3')
    expect(toCanonical(subtractDecimal('1.00', '0.9'))).toBe('0.10')
    expect(toCanonical(multiplyDecimal('1.15', '100'))).toBe('115.00')
    expect(toCanonical(multiplyDecimal('-0.5', '0.5'))).toBe('-0.25')
    expect(toCanonical(addDecimal('99999999999999999999.99', '0.01'))).toBe('100000000000000000000.00')
    expect(toCanonical(negateDecimal('-1.50'))).toBe('1.50')
    expect(negateDecimal('0.0')).toEqual({ sign: 0, digits: '0', scale: 1 })
    expect(compareDecimal('1.50', '1.5')).toBe(0)
    expect(compareDecimal('-2', '1')).toBe(-1)
    expect(compareDecimal('0.001', '0')).toBe(1)
    expect(toCanonical(shiftDecimal('12.5', -2))).toBe('0.125')
    expect(toCanonical(shiftDecimal('0.125', 2))).toBe('12.5')
    expect(toCanonical(shiftDecimal('12.5', 3))).toBe('12500')
    expect(toCanonical(shiftDecimal('0', 3))).toBe('0')
    expect(toCanonical(padDecimal('12.5', 3))).toBe('12.500')
    expect(toCanonical(padDecimal('12.555', 2))).toBe('12.555')
    expect(toCanonical(padDecimal('0', 2))).toBe('0.00')
    expect(toCanonical(stripTrailingZeros('12.500'))).toBe('12.5')
    expect(toCanonical(stripTrailingZeros('100.00'))).toBe('100')
    expect(toCanonical(stripTrailingZeros('0.000'))).toBe('0')
    expect(toCanonical(stripTrailingZeros('0.010'))).toBe('0.01')
    expect(unscaledValue(decimal('-12.50'))).toBe(-1250n)
    expect(fromUnscaled(-1250n, 2)).toEqual(decimal('-12.50'))
  })

  test('NUM-22 toNumber is the explicit lossy exit and says when digits were lost', () => {
    expect(toNumber('0.1')).toEqual({ value: 0.1, lossy: false })
    expect(toNumber('1250.50')).toEqual({ value: 1250.5, lossy: false })
    expect(toNumber('9007199254740993')).toEqual({ value: 9007199254740992, lossy: true })
    expect(toNumber('0.1234567890123456789')).toEqual({ value: 0.12345678901234568, lossy: true })
    expect(toNumber('1152921504606846976')).toEqual({ value: 2 ** 60, lossy: false })
    expect(toNumber(decimal('1' + '0'.repeat(400)))).toEqual({ value: Infinity, lossy: true })
    expect(toNumber('-0.0')).toEqual({ value: 0, lossy: false })
    expect(toNumber('0.000000000931322574615478515625')).toEqual({ value: 2 ** -30, lossy: false })
    expect(toNumber('0.000000000931322574615478515626')).toEqual({ value: 2 ** -30, lossy: true })
    expect(toNumber('-1' + '0'.repeat(400))).toEqual({ value: -Infinity, lossy: true })
    const typed = parseNumber('١٢٣٤٥٦٧٨٩٠١٢٣٤٥٫٦٧٨٩')
    expect(typed.canonical).toBe('123456789012345.6789')
    expect(toNumber(typed.value!).lossy).toBe(true)
  })

  test('NUM-23 roundDecimal applies each of the nine modes exactly', () => {
    const table: Array<[string, Record<RoundingMode, string>]> = [
      ['2.5', { ceil: '3', floor: '2', expand: '3', trunc: '2', halfCeil: '3', halfFloor: '2', halfExpand: '3', halfTrunc: '2', halfEven: '2' }],
      ['3.5', { ceil: '4', floor: '3', expand: '4', trunc: '3', halfCeil: '4', halfFloor: '3', halfExpand: '4', halfTrunc: '3', halfEven: '4' }],
      ['-2.5', { ceil: '-2', floor: '-3', expand: '-3', trunc: '-2', halfCeil: '-2', halfFloor: '-3', halfExpand: '-3', halfTrunc: '-2', halfEven: '-2' }],
      ['2.4', { ceil: '3', floor: '2', expand: '3', trunc: '2', halfCeil: '2', halfFloor: '2', halfExpand: '2', halfTrunc: '2', halfEven: '2' }],
      ['-2.6', { ceil: '-2', floor: '-3', expand: '-3', trunc: '-2', halfCeil: '-3', halfFloor: '-3', halfExpand: '-3', halfTrunc: '-3', halfEven: '-3' }],
      ['0.4', { ceil: '1', floor: '0', expand: '1', trunc: '0', halfCeil: '0', halfFloor: '0', halfExpand: '0', halfTrunc: '0', halfEven: '0' }],
      ['-0.4', { ceil: '0', floor: '-1', expand: '-1', trunc: '0', halfCeil: '0', halfFloor: '0', halfExpand: '0', halfTrunc: '0', halfEven: '0' }],
    ]
    for (const [value, expected] of table) for (const mode of ROUNDING_MODES) expect(toCanonical(roundDecimal(value, 0, mode)), `${value} ${mode}`).toBe(expected[mode])
    expect(toCanonical(roundDecimal('1.005', 2, 'halfExpand'))).toBe('1.01') // the float 1.005 would give 1.00
    expect(toCanonical(roundDecimal('2.345', 2, 'halfEven'))).toBe('2.34')
    expect(toCanonical(roundDecimal('9.995', 2, 'halfEven'))).toBe('10.00')
    expect(toCanonical(roundDecimal('1.5', 2, 'halfEven'))).toBe('1.5')
    expect(roundDecimal('-0.004', 2, 'halfEven')).toEqual({ sign: 0, digits: '0', scale: 2 })
    expect(usage(() => roundDecimal('1.5', 0, 'banker' as never))).toBe('invalid-option')
    expect(usage(() => roundDecimal('1.5', -1, 'trunc'))).toBe('invalid-option')
  })

  test('NUM-24 seed 20261224: 600 random roundings agree with Intl.NumberFormat given the exact decimal string', () => {
    const r = rng(20261224)
    type Fmt = { format(value: string): string }
    for (let i = 0; i < 600; i++) {
      const scale = int(r, 0, 9)
      const value = `${r() < 0.4 ? '-' : ''}${int(r, 0, 99999)}${scale ? '.' + digitString(r, scale) : ''}`
      const places = int(r, 0, 6)
      const mode = pick(r, ROUNDING_MODES)
      const intl = new Intl.NumberFormat('en', { useGrouping: false, minimumFractionDigits: places, maximumFractionDigits: places, roundingMode: mode } as Intl.NumberFormatOptions) as unknown as Fmt
      const expected = intl.format(value).replace(/^-(?=[0.]*$)/, '') // Intl keeps "-0.00"; this library has no negative zero
      expect(toCanonical(padDecimal(roundDecimal(value, places, mode), places)), `${value} → ${places} ${mode}`).toBe(expected)
    }
  })

  test('NUM-25 seed 20261225: 600 random add / subtract / compare / multiply results match a scaled-integer model', () => {
    const r = rng(20261225)
    const model = (text: string, scale: number): bigint => {
      const negative = text.startsWith('-')
      const [i = '0', f = ''] = text.replace('-', '').split('.')
      const u = BigInt(i + f.padEnd(scale, '0'))
      return negative ? -u : u
    }
    const show = (u: bigint, scale: number): string => {
      const s = (u < 0n ? -u : u).toString().padStart(scale + 1, '0')
      return `${u < 0n ? '-' : ''}${s.slice(0, s.length - scale)}${scale ? '.' + s.slice(s.length - scale) : ''}`
    }
    for (let i = 0; i < 600; i++) {
      const make = () => {
        const scale = int(r, 0, 6)
        return `${r() < 0.5 ? '-' : ''}${int(r, 0, 999999)}${scale ? '.' + digitString(r, scale) : ''}`
      }
      const a = make()
      const b = make()
      const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0)
      const ma = model(a, scale)
      const mb = model(b, scale)
      expect(toCanonical(addDecimal(a, b)), `${a} + ${b}`).toBe(show(ma + mb, scale))
      expect(toCanonical(subtractDecimal(a, b)), `${a} - ${b}`).toBe(show(ma - mb, scale))
      expect(compareDecimal(a, b), `${a} ? ${b}`).toBe(ma < mb ? -1 : ma > mb ? 1 : 0)
      const sa = a.split('.')[1]?.length ?? 0
      const sb = b.split('.')[1]?.length ?? 0
      expect(toCanonical(multiplyDecimal(a, b)), `${a} × ${b}`).toBe(show(model(a, sa) * model(b, sb), sa + sb))
    }
  })
})

describe('formatNumber', () => {
  test('NUM-26 defaults: Latin digits, grouped, every digit of the value and nothing more', () => {
    expect(formatNumber('1250.50')).toBe('1,250.50')
    expect(formatNumber('1234567')).toBe('1,234,567')
    expect(formatNumber('-0.5')).toBe('-0.5')
    expect(formatNumber('999')).toBe('999')
    expect(formatNumber('0')).toBe('0')
    expect(formatNumber('0.10')).toBe('0.10')
    expect(formatNumber(null)).toBe('')
    expect(formatNumber(undefined)).toBe('')
    expect(formatNumber(1250.5)).toBe('1,250.5')
    expect(formatNumber(0.1)).toBe('0.1')
    expect(formatNumber(1234567n)).toBe('1,234,567')
    expect(formatNumber(decimal('12.50'))).toBe('12.50')
    expect(formatNumber('123456789012345678901234567890.123456789')).toBe('123,456,789,012,345,678,901,234,567,890.123456789')
  })

  test('NUM-27 Arabic-Indic and Extended output: «٫» decimal, U+202F groups, no ASCII space, no ASCII digit', () => {
    expect(formatNumber('1250.50', { numerals: 'arab' })).toBe(`١${NNBSP}٢٥٠${ARABIC_DECIMAL}٥٠`)
    expect(formatNumber('1250.50', { numerals: 'arabext' })).toBe(`۱${NNBSP}۲۵۰${ARABIC_DECIMAL}۵۰`)
    expect(formatNumber('-1234567.891', { numerals: 'arab' })).toBe(`-١${NNBSP}٢٣٤${NNBSP}٥٦٧${ARABIC_DECIMAL}٨٩١`)
    expect(formatNumber('12.5', { numerals: 'arab', percent: true })).toBe(`١٢${ARABIC_DECIMAL}٥${ARABIC_PERCENT}`)
    expect(formatNumber('12.5', { numerals: 'arabext', percent: true })).toBe(`۱۲${ARABIC_DECIMAL}۵${ARABIC_PERCENT}`)
    expect(formatNumber('12.5', { percent: true })).toBe('12.5%')
    for (const numerals of ['arab', 'arabext'] as const) {
      const text = formatNumber('-9876543210.0123', { numerals, percent: true })
      expect(text).not.toMatch(/[ 0-9,\u066c]/)
      expect(text).toMatch(numerals === 'arab' ? /^-[٠-٩]{1,3}(\u202f[٠-٩]{3})*(٫[٠-٩]+)?٪$/ : /^-[۰-۹]{1,3}(\u202f[۰-۹]{3})*(٫[۰-۹]+)?٪$/)
    }
    expect(NUMBER_SYMBOLS.arab.group).toBe(NNBSP)
    expect(NUMBER_NUMERALS).toEqual(['latn', 'arab', 'arabext'])
  })

  test('NUM-28 options are additive: grouping, minFractionDigits, signDisplay, isolate', () => {
    expect(formatNumber('1250.5', { grouping: false })).toBe('1250.5')
    expect(formatNumber('1250.5', { minFractionDigits: 2 })).toBe('1,250.50')
    expect(formatNumber('1250.555', { minFractionDigits: 2 })).toBe('1,250.555')
    expect(formatNumber('7', { minFractionDigits: 3, numerals: 'arab' })).toBe(`٧${ARABIC_DECIMAL}٠٠٠`)
    expect(formatNumber('5', { signDisplay: 'always' })).toBe('+5')
    expect(formatNumber('0', { signDisplay: 'always' })).toBe('+0')
    expect(formatNumber('0', { signDisplay: 'exceptZero' })).toBe('0')
    expect(formatNumber('5', { signDisplay: 'exceptZero' })).toBe('+5')
    expect(formatNumber('-5', { signDisplay: 'exceptZero' })).toBe('-5')
    expect(formatNumber('-5', { signDisplay: 'never' })).toBe('5')
    expect(formatNumber('-5', { signDisplay: 'auto' })).toBe('-5')
    expect(formatNumber('-1250.5', { numerals: 'arab', isolate: true })).toBe(`\u2066-١${NNBSP}٢٥٠${ARABIC_DECIMAL}٥\u2069`)
    expect(parseNumber(formatNumber('-1250.5', { numerals: 'arab', isolate: true })).canonical).toBe('-1250.5')
  })

  test('NUM-29 nothing is rounded silently: maxFractionDigits without a rounding mode throws rounding-required', () => {
    expect(usage(() => formatNumber('2.345', { maxFractionDigits: 2 } as never))).toBe('rounding-required')
    expect(usage(() => formatNumber('2', { maxFractionDigits: 2 } as never))).toBe('rounding-required') // also when nothing would be lost
    expect(usage(() => formatNumber(null, { maxFractionDigits: 2 } as never))).toBe('rounding-required')
    expect(formatNumber('2.345', { maxFractionDigits: 2, rounding: 'halfEven' })).toBe('2.34')
    expect(formatNumber('2.345', { maxFractionDigits: 2, rounding: 'halfExpand' })).toBe('2.35')
    expect(formatNumber('2.345', { maxFractionDigits: 2, rounding: 'trunc' })).toBe('2.34')
    expect(formatNumber('2.3', { maxFractionDigits: 2, rounding: 'halfEven' })).toBe('2.3')
    expect(formatNumber('2.3', { minFractionDigits: 2, maxFractionDigits: 2, rounding: 'halfEven' })).toBe('2.30')
    expect(formatNumber('999.999', { maxFractionDigits: 0, rounding: 'halfExpand', numerals: 'arab' })).toBe(`١${NNBSP}٠٠٠`)
    expect(formatNumber('2.345')).toBe('2.345')
    expect(formatNumber(1.005, { maxFractionDigits: 2, rounding: 'halfExpand' })).toBe('1.01')
    expect((1.005).toFixed(2)).toBe('1.00') // what the float arithmetic gives
    expect(usage(() => formatNumber('2', { minFractionDigits: 3, maxFractionDigits: 2, rounding: 'trunc' }))).toBe('invalid-option')
    expect(usage(() => formatNumber('2', { minFractionDigits: -1 }))).toBe('invalid-option')
    expect(usage(() => formatNumber('2', { numerals: 'hanidec' as never }))).toBe('invalid-option')
    expect(usage(() => formatNumber('١٢'))).toBe('invalid-value')
    try {
      formatNumber('2.345', { maxFractionDigits: 2 } as never)
    } catch (e) {
      expect((e as NumberUsageError).fix).toContain('rounding:')
    }
  })

  test('NUM-30 a pinned convention changes Latin output only, and contradictory pins throw', () => {
    expect(formatNumber('1250.5', { decimalSeparator: ',' })).toBe('1.250,5')
    expect(formatNumber('1250.5', { groupSeparator: '.' })).toBe('1.250,5')
    expect(formatNumber('1250.5', { decimalSeparator: '.' })).toBe('1,250.5')
    expect(formatNumber('1250.5', { decimalSeparator: ',', numerals: 'arab' })).toBe(`١${NNBSP}٢٥٠${ARABIC_DECIMAL}٥`)
    expect(usage(() => formatNumber('1', { decimalSeparator: ',', groupSeparator: ',' }))).toBe('conflicting-separators')
    expect(usage(() => parseNumber('1', { decimalSeparator: '.', groupSeparator: '.' }))).toBe('conflicting-separators')
    expect(usage(() => parseNumber('1', { decimalSeparator: '٫' as never }))).toBe('invalid-option')
    expect(usage(() => parseNumber('1', { maxFractionDigits: 1.5 }))).toBe('invalid-option')
    expect(usage(() => parseNumber('1', { min: 'abc' }))).toBe('invalid-value')
  })

  test('NUM-31 transliterateDigits rewrites the three digit systems one for one and touches nothing else', () => {
    const mixed = `-1٢۳${ARABIC_DECIMAL}4٥۶ ج.م`
    expect(transliterateDigits(mixed, 'latn')).toBe(`-123${ARABIC_DECIMAL}456 ج.م`)
    expect(transliterateDigits(mixed, 'arab')).toBe(`-١٢٣${ARABIC_DECIMAL}٤٥٦ ج.م`)
    expect(transliterateDigits(mixed, 'arabext')).toBe(`-۱۲۳${ARABIC_DECIMAL}۴۵۶ ج.م`)
    for (const numerals of NUMBER_NUMERALS) expect(transliterateDigits(mixed, numerals).length).toBe(mixed.length)
    expect(transliterateDigits('0123456789', 'arab')).toBe('٠١٢٣٤٥٦٧٨٩')
    expect(transliterateDigits('٠١٢٣٤٥٦٧٨٩', 'arabext')).toBe('۰۱۲۳۴۵۶۷۸۹')
    expect(transliterateDigits('۰۱۲۳۴۵۶۷۸۹', 'latn')).toBe('0123456789')
  })
})

describe('round trip and model properties', () => {
  const randomDecimal = (r: () => number) => {
    const integer = r() < 0.1 ? '0' : String(int(r, 1, 9)) + digitString(r, int(r, 0, 14))
    const scale = r() < 0.3 ? 0 : int(r, 1, 8)
    return decimal(`${r() < 0.3 ? '-' : ''}${integer}${scale ? '.' + digitString(r, scale) : ''}`)
  }

  test('NUM-32 seed 20261226: format → parse is the identity for 600 random values under every numerals, grouping and convention choice', () => {
    const r = rng(20261226)
    let checked = 0
    for (let i = 0; i < 600; i++) {
      const v = randomDecimal(r)
      const percent = r() < 0.25
      const signDisplay = pick(r, ['auto', 'always', 'exceptZero'] as const)
      const isolate = r() < 0.2
      for (const numerals of NUMBER_NUMERALS) {
        for (const grouping of [true, false]) {
          for (const pin of [{}, { decimalSeparator: '.' }, { decimalSeparator: ',' }, { groupSeparator: ',' }, { groupSeparator: '.' }] as const) {
            const text = formatNumber(v, { numerals, grouping, percent, signDisplay, isolate, ...pin })
            const back = parseNumber(text, pin)
            const label = `${toCanonical(v)} ${numerals} grouping=${grouping} ${JSON.stringify(pin)} → ${JSON.stringify(text)}`
            // One comma and no decimal point («1,250»): the only grouped output that has two readings.
            const oneComma = text.split(',').length === 2 && !text.includes('.')
            if (Object.keys(pin).length === 0 && oneComma) {
              // Read without a pin, the comma is reported, never guessed, and the value is offered.
              expect(numerals, label).toBe('latn')
              expect(back.error?.code, label).toBe('ambiguous-comma')
              expect(back.suggestions.map((s) => s.value), label).toContainEqual(v)
            } else {
              expect(back.status, label).toBe('valid')
              expect(back.value, label).toEqual(v)
              expect(back.percent, label).toBe(percent)
            }
            checked++
          }
        }
      }
    }
    expect(checked).toBe(600 * 3 * 2 * 5)
  })

  test('NUM-33 seed 20261227: 800 numbers written by a naive renderer (mixed digit systems, any separator, either sign position, stray marks) parse to the value they were built from', () => {
    const r = rng(20261227)
    const zeros = [0x30, 0x0660, 0x06f0]
    for (let i = 0; i < 800; i++) {
      const integer = digitString(r, int(r, 1, 15))
      const fraction = r() < 0.4 ? '' : digitString(r, int(r, 1, 10))
      const negative = r() < 0.35
      const percent = r() < 0.2
      // Naive model of the value.
      const strippedInt = integer.replace(/^0+(?=\d)/, '')
      const isZero = /^0*$/.test(integer + fraction)
      const expected = `${negative && !isZero ? '-' : ''}${strippedInt}${fraction ? '.' + fraction : ''}`
      // Naive rendering.
      let intText = integer
      if (r() < 0.5) {
        const parts: string[] = []
        for (let end = integer.length; end > 0; end -= 3) parts.unshift(integer.slice(Math.max(0, end - 3), end))
        intText = parts.reduce((acc, part, index) => (index === 0 ? part : acc + pick(r, [ARABIC_THOUSANDS, NBSP, NNBSP, THIN, ' ']) + part), '')
      }
      const ascii = intText + (fraction ? pick(r, ['.', ARABIC_DECIMAL]) + fraction : r() < 0.1 ? pick(r, ['.', ARABIC_DECIMAL]) : '')
      const body = Array.from(ascii, (ch) => (/[0-9]/.test(ch) ? String.fromCharCode(pick(r, zeros) + Number(ch)) : ch)).join('')
      const minus = pick(r, ['-', MINUS_SIGN])
      let text = negative ? (r() < 0.5 ? minus + (r() < 0.2 ? ' ' : '') + body : body + minus) : r() < 0.1 ? '+' + body : body
      if (percent) text = r() < 0.8 ? text + pick(r, ['%', ARABIC_PERCENT]) : pick(r, ['%', ARABIC_PERCENT]) + text
      const marks = int(r, 0, 2)
      for (let m = 0; m < marks; m++) {
        const at = int(r, 0, text.length)
        text = text.slice(0, at) + pick(r, [RLM, LRM, ALM, '\u2066', '\u2069']) + text.slice(at)
      }
      text = ' '.repeat(int(r, 0, 2)) + text + ' '.repeat(int(r, 0, 2))
      const result = parseNumber(text)
      expect(result.status, JSON.stringify(text)).toBe('valid')
      expect(result.canonical, JSON.stringify(text)).toBe(expected)
      expect(result.percent, JSON.stringify(text)).toBe(percent)
      expect(result.steps.some((s) => s.kind === 'bidi'), JSON.stringify(text)).toBe(marks > 0)
    }
  })

  test('NUM-34 seed 20261228: for 500 random a < 99999 and b < 999 the text "a,b" yields no value, and every suggestion is one of the two readings', () => {
    const r = rng(20261228)
    for (let i = 0; i < 500; i++) {
      const a = int(r, 0, 99998)
      const b = String(int(r, 0, 998))
      const comma = pick(r, [',', ARABIC_COMMA])
      const result = parseNumber(`${a}${comma}${b}`)
      expect(result.status).toBe('invalid')
      expect(result.value).toBeNull()
      expect(result.error?.code).toBe('ambiguous-comma')
      const readings = [`${a}.${b}`]
      if (b.length === 3 && a >= 1 && a <= 999) readings.push(`${a}${b}`)
      expect(result.suggestions.map((s) => s.canonical)).toEqual(readings)
    }
  })

  test('NUM-35 budget: 20,000 parse + format round trips finish well inside 3 seconds', () => {
    const r = rng(7)
    const values = Array.from({ length: 2000 }, () => randomDecimal(r))
    const started = performance.now()
    let ok = 0
    for (let round = 0; round < 10; round++) {
      for (const v of values) if (parseNumber(formatNumber(v, { numerals: 'arab' })).status === 'valid') ok++
    }
    expect(ok).toBe(20000)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

describe('corpus fixtures (research corpus @ b833d48, read through the amount mapping)', () => {
  // The corpus cases are written for arabic.amount.v1. parseNumber reproduces that contract with these options.
  const asAmount = (c: CorpusAmountCase): ParseNumberOptions => ({
    maxFractionDigits: c.minorDigits ?? 0,
    maxIntegerDigits: 12,
    allowNegative: c.allowNegative,
    allowPercent: false,
    trailingSign: 'reject',
  })
  // The corpus is an import and keeps its text. ADR 0011 replaced these three expectations: the comma has one reading.
  const REPLACED: Record<string, NonNullable<CorpusAmountCase['expected']>> = {
    'CI-F09': { status: 'valid', canonical: '1234.50' },
    'AM-043': { status: 'valid', canonical: '1234567.00' },
    'AM-072': { status: 'valid', canonical: '1234.50' },
  }
  const check = (c: CorpusAmountCase) => {
    const e = REPLACED[c.id] ?? c.expected!
    const minorDigits = c.minorDigits!
    const r = parseNumber(c.text, asAmount(c))
    expect(r.status, c.id).toBe(e.status)
    if (e.error !== undefined) expect(r.error?.code, c.id).toBe(e.error)
    if (e.canonical !== undefined) expect(toCanonical(padDecimal(r.value!, minorDigits)), c.id).toBe(e.canonical)
    if (e.minor === null) expect(r.value, c.id).toBeNull()
    if (typeof e.minor === 'string') expect(unscaledValue(padDecimal(r.value!, minorDigits)).toString(), c.id).toBe(e.minor)
    if (e.suggestions !== undefined) expect(r.suggestions.map((s) => toCanonical(padDecimal(s.value, minorDigits))), c.id).toEqual(e.suggestions)
  }

  test('NUM-36 amounts-harvested: all 18 cases (corpus confidence: verified) hold, CI-F09 as replaced by ADR 0011', () => {
    const cases = CORPUS_AMOUNT_CASES.filter((c) => c.set === 'amounts-harvested')
    expect(cases).toHaveLength(18)
    expect(cases.every((c) => c.confidence === 'verified' && c.expected !== null)).toBe(true)
    for (const c of cases) check(c)
  })

  test('NUM-37 amounts: all 63 cases that carry an expected value (corpus confidence: needs-review) hold, two as replaced by ADR 0011', () => {
    const cases = CORPUS_AMOUNT_CASES.filter((c) => c.set === 'amounts' && c.expected !== null)
    expect(cases).toHaveLength(63)
    expect(cases.every((c) => c.confidence === 'needs-review')).toBe(true)
    for (const c of cases) check(c)
  })

  test('NUM-38 AM-044 «1.234,56»: same error as the corpus expects; unlike amount.v1, the European reading is offered', () => {
    const c = CORPUS_AMOUNT_CASES.find((x) => x.id === 'AM-044')!
    expect(c.expected).toEqual({ status: 'invalid', error: 'ambiguous-comma' })
    const r = parseNumber(c.text, asAmount(c))
    expect(r.error?.code).toBe('ambiguous-comma')
    expect(r.suggestions.map((s) => [s.kind, s.canonical])).toEqual([['comma-as-decimal', '1234.56']])
  })

  test('NUM-39 AM-080…AM-085 (percent input): the corpus has no expected value; this module’s own contract is stated here', () => {
    const cases = CORPUS_AMOUNT_CASES.filter((c) => c.kind === 'percent')
    expect(cases.map((c) => c.id)).toEqual(['AM-080', 'AM-081', 'AM-082', 'AM-083', 'AM-084', 'AM-085'])
    expect(cases.every((c) => c.expected === null)).toBe(true)
    const ours = ['50', '50', '50', '50', '-5', '12.5']
    cases.forEach((c, i) => {
      const r = parseNumber(c.text, { allowNegative: c.allowNegative })
      expect(r.status, c.id).toBe('valid')
      expect(r.percent, c.id).toBe(true)
      expect(r.canonical, c.id).toBe(ours[i])
    })
  })
})

describe('describeNumberError', () => {
  const ALL: NumberErrorCode[] = ['invalid-character', 'ambiguous-comma', 'multiple-decimal', 'invalid-grouping', 'negative-not-allowed', 'percent-not-allowed', 'sign-position', 'too-many-fraction-digits', 'too-large', 'no-digits', 'below-min', 'above-max']

  test('NUM-40 every error code has a message and a fix in Arabic and English, in the requested numerals', () => {
    for (const errorCode of ALL) {
      for (const language of ['ar', 'en'] as const) {
        for (const numerals of NUMBER_NUMERALS) {
          const t = describeNumberError({ code: errorCode, char: 'x', maxFractionDigits: 12, maxIntegerDigits: 15, bound: '1234567.5' }, { language, numerals })
          const label = `${errorCode} ${language} ${numerals}`
          expect(t.code, label).toBe(errorCode)
          expect(t.message.length, label).toBeGreaterThan(5)
          expect(t.fix.length, label).toBeGreaterThan(5)
          expect(/[\u0600-\u06ff]/.test(t.message), label).toBe(language === 'ar')
          const both = `${t.message} ${t.fix}`
          expect(both, label).not.toMatch(/[0-9\u0660-\u0669\u06f0-\u06f9] +[0-9\u0660-\u0669\u06f0-\u06f9]/)
          if (numerals === 'arab') expect(both, label).not.toMatch(/[0-9\u06f0-\u06f9]/)
          if (numerals === 'arabext') expect(both, label).not.toMatch(/[0-9\u0660-\u0669]/)
          if (numerals === 'latn') expect(both, label).not.toMatch(/[\u0660-\u0669\u06f0-\u06f9]/)
        }
      }
    }
  })

  test('NUM-41 messages come straight from a parse result and default to Arabic', () => {
    const tooMany = describeNumberError(parseNumber('12.345', { maxFractionDigits: 2 }).error!, { numerals: 'arab' })
    expect(tooMany.message).toBe('الخانات العشرية أكثر من المسموح.')
    expect(tooMany.fix).toBe('الحد الأقصى للخانات العشرية: ٢.')
    expect(describeNumberError(parseNumber('12.5', { maxFractionDigits: 0 }).error!).message).toBe('يُقبل هنا عدد صحيح فقط.')
    expect(describeNumberError(parseNumber('5000', { max: '1250.5' }).error!, { numerals: 'arab' }).fix).toBe(`اكتب قيمة لا تزيد على ١${NNBSP}٢٥٠${ARABIC_DECIMAL}٥.`)
    expect(describeNumberError(parseNumber('5000', { max: '1250.5' }).error!, { language: 'en' }).fix).toBe('Enter a value of at most 1,250.5.')
    expect(describeNumberError(parseNumber('5ج').error!).message).toBe('الرمز «ج» لا يصلح في رقم.')
    expect(describeNumberError(parseNumber('1,5').error!, { language: 'en' }).message).toContain('two ways')
  })
})
