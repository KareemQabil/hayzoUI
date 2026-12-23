/**
 * @hayzo/arabic/money — adversarial tests written by the independent reviewer of the module.
 *
 * They cover what the first suite did not: canonical zero, sparse lists, the negative side of the safe-integer
 * range, hand-built Money values, currencies without minor units read through Arabic marks, look-alike currency
 * text, mixed digit systems, tashkeel / tatweel / bidi controls, surrogate pairs, extreme lengths, idempotent
 * operations, and feminine subunits counted in hundreds. The Arabic strings were written by hand from rules
 * R1–R10 of words.ts; like the first table they have had no native-language review.
 */
import { describe, expect, test } from 'vitest'
import { parseAmount } from '../amount'
import {
  CURRENCY_CODES,
  CURRENCY_TABLE,
  MoneyError,
  abs,
  add,
  allocate,
  amountInWords,
  applyDiscount,
  compare,
  equals,
  formatMoney,
  isZero,
  money,
  multiplyByRatio,
  negate,
  numberInWords,
  parseMoney,
  percentOf,
  splitTax,
  subtract,
  sum,
  toDecimalString,
  type CurrencyWordNouns,
  type Money,
} from './index'

// Small deterministic PRNG (mulberry32) — the seed is recorded in each test name.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const code = (fn: () => unknown): string => {
  try {
    fn()
  } catch (error) {
    if (error instanceof MoneyError) return error.code
    throw error
  }
  return 'no error'
}
const MAX = Number.MAX_SAFE_INTEGER

describe('values: canonical zero, hand-built Money, the safe range', () => {
  test('MNY-80 money() never stores negative zero: −0 becomes the one canonical 0', () => {
    const zero = money(-0, 'EGP')
    expect(Object.is(zero.minor, 0)).toBe(true)
    expect(zero).toEqual(money(0, 'EGP'))
    // The ways −0 reaches a caller's arithmetic: rounding a small negative, multiplying zero by a negative.
    expect(Object.is(money(Math.round(-0.4), 'SAR').minor, 0)).toBe(true)
    expect(Object.is(money(0 * -1, 'SAR').minor, 0)).toBe(true)
    expect(money(0n, 'EGP').minor).toBe(0n)
    // No operation hands a −0 back, whatever it was given.
    const handBuilt: Money<number> = { minor: -0, currency: 'EGP' }
    for (const result of [add(handBuilt, handBuilt), subtract(handBuilt, money(0, 'EGP')), negate(money(0, 'EGP')), abs(handBuilt), multiplyByRatio(handBuilt, -1, 3, 'up'), percentOf(handBuilt, -5), sum([handBuilt])]) {
      expect(Object.is(result.minor, 0)).toBe(true)
    }
    expect(formatMoney(handBuilt)).toBe('0.00\u00a0ج.م')
    expect(formatMoney(handBuilt, { signDisplay: 'exceptZero' })).toBe('0.00\u00a0ج.م')
    expect(toDecimalString(handBuilt)).toBe('0.00')
    expect(amountInWords(handBuilt)).toBe('صفر جنيه مصري')
    expect(isZero(handBuilt)).toBe(true)
  })

  test('MNY-81 a hand-built Money is validated by every operation: a wrong currency or a float is refused, not computed', () => {
    const good = money(100, 'EGP')
    const badCurrency = { minor: 100, currency: 'egp' } as Money<number>
    const noCurrency = { minor: 100 } as unknown as Money<number>
    const float = { minor: 10.5, currency: 'EGP' } as Money<number>
    const text = { minor: '100', currency: 'EGP' } as unknown as Money<number>
    const operations: [string, (m: Money<number>) => unknown][] = [
      ['add', (m) => add(m, good)],
      ['add right', (m) => add(good, m)],
      ['subtract', (m) => subtract(good, m)],
      ['sum', (m) => sum([good, m])],
      ['multiplyByRatio', (m) => multiplyByRatio(m, 1, 2, 'down')],
      ['allocate', (m) => allocate(m, [1, 1])],
      ['percentOf', (m) => percentOf(m, 10)],
      ['applyDiscount', (m) => applyDiscount(m, 10)],
      ['splitTax', (m) => splitTax(m, 14)],
      ['compare', (m) => compare(m, good)],
      ['equals', (m) => equals(good, m)],
      ['isZero', (m) => isZero(m)],
      ['negate', (m) => negate(m)],
      ['abs', (m) => abs(m)],
      ['formatMoney', (m) => formatMoney(m)],
      ['toDecimalString', (m) => toDecimalString(m)],
      ['amountInWords', (m) => amountInWords(m)],
    ]
    for (const [name, run] of operations) {
      expect(code(() => run(badCurrency)), `${name} lower-case code`).toBe('invalid-currency')
      expect(code(() => run(noCurrency)), `${name} no code`).toBe('invalid-currency')
      expect(code(() => run(float)), `${name} float`).toBe('invalid-minor')
      expect(code(() => run(text)), `${name} string`).toBe('invalid-minor')
      expect(code(() => run(null as unknown as Money<number>)), `${name} null`).toBe('invalid-money')
    }
  })

  test('MNY-82 the safe range is guarded on both sides: a number result below −(2^53 − 1) throws unsafe-result, a bigint one is exact', () => {
    expect(code(() => subtract(money(-MAX, 'EGP'), money(1, 'EGP')))).toBe('unsafe-result')
    expect(code(() => add(money(-MAX, 'EGP'), money(-MAX, 'EGP')))).toBe('unsafe-result')
    expect(code(() => multiplyByRatio(money(-MAX, 'EGP'), 3, 2, 'half-even'))).toBe('unsafe-result')
    expect(code(() => sum([money(-MAX, 'EGP'), money(-1, 'EGP')]))).toBe('unsafe-result')
    expect(code(() => splitTax(money(-MAX, 'EGP'), 15))).toBe('unsafe-result')
    // The boundary itself is a safe result on both sides.
    expect(subtract(money(-MAX + 1, 'EGP'), money(1, 'EGP')).minor).toBe(-MAX)
    expect(add(money(MAX - 1, 'EGP'), money(1, 'EGP')).minor).toBe(MAX)
    expect(negate(money(MAX, 'EGP')).minor).toBe(-MAX)
    expect(subtract(money(-BigInt(MAX), 'EGP'), money(1, 'EGP')).minor).toBe(-BigInt(MAX) - 1n)
    expect(formatMoney(money(-MAX, 'EGP'))).toBe('\u200e-90,071,992,547,409.91\u00a0ج.م')
    expect(toDecimalString(money(MAX, 'KWD'))).toBe('9007199254740.991')
  })

  test('MNY-83 allocate gives every ratio a part: a sparse list is refused, and the same call always gives the same parts', () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = [1, , 1] as unknown as number[]
    expect(code(() => allocate(money(100, 'EGP'), sparse))).toBe('invalid-ratio')
    expect(code(() => allocate(money(100, 'EGP'), new Array<number>(3)))).toBe('invalid-ratio')
    expect(code(() => allocate(money(100, 'EGP'), [1, Number.NaN]))).toBe('invalid-ratio')
    expect(code(() => allocate(money(100, 'EGP'), [1, Infinity]))).toBe('invalid-ratio')
    const ratios = [3, 0, 2, 2, 0, 1]
    const first = allocate(money(1001, 'EGP'), ratios)
    expect(first).toHaveLength(ratios.length)
    expect(first.every((part) => typeof part.minor === 'number')).toBe(true)
    expect(allocate(money(1001, 'EGP'), ratios)).toEqual(first)
    expect(ratios).toEqual([3, 0, 2, 2, 0, 1])
    expect(first.map((part) => part.minor)).toEqual([376, 0, 250, 250, 0, 125])
    // A zero weight never receives a leftover unit, even when it comes first.
    expect(allocate(money(5, 'EGP'), [0, 1, 1, 1]).map((part) => part.minor)).toEqual([0, 2, 2, 1])
    // Weights far beyond 2^53 are exact.
    expect(allocate(money(100, 'EGP'), [2n ** 70n, 2n ** 70n, 1n]).map((part) => part.minor)).toEqual([50, 50, 0])
  })

  test('MNY-84 seed 20270101, 1500 cases: add and subtract are inverses, sum is a fold of add, negate and abs are idempotent, compare is antisymmetric', () => {
    const r = rng(20270101)
    const int = () => Math.floor((r() - 0.5) * 2e12)
    for (let i = 0; i < 1500; i++) {
      const a = money(int(), 'SAR')
      const b = money(int(), 'SAR')
      const c = money(BigInt(int()) * 10n ** 12n, 'SAR')
      expect(subtract(add(a, b), b)).toEqual(a)
      expect(add(a, b)).toEqual(add(b, a))
      expect(sum([a, b, c])).toEqual(add(add(a, b), c))
      expect(negate(negate(a))).toEqual(a)
      expect(abs(abs(a))).toEqual(abs(a))
      expect(abs(negate(a))).toEqual(abs(a))
      expect(compare(a, b) + compare(b, a)).toBe(0)
      expect(compare(a, a)).toBe(0)
      expect(equals(a, b)).toBe(a.minor === b.minor)
      // Rounding is symmetric around zero in every mode: f(−x) = −f(x).
      for (const mode of ['half-even', 'half-up', 'down', 'up'] as const) {
        expect(multiplyByRatio(negate(a), 7, 13, mode)).toEqual(negate(multiplyByRatio(a, 7, 13, mode)))
      }
      // A split of a split still adds up.
      const parts = allocate(a, [1, 2, 3])
      expect(sum(parts.flatMap((part) => allocate(part, [5, 5, 1])))).toEqual(a)
    }
  })
})

describe('reading: marks, digit systems, look-alikes, extreme input', () => {
  test('MNY-85 a currency without minor units rejects a fraction typed with either decimal mark, and never offers one as a reading of a comma', () => {
    for (const text of ['1.5', '١٫٥', '۱٫۵', '1٫00', '0.0', '-1٫5']) {
      const result = parseMoney(text, 'DJF', { allowNegative: true })
      expect(result.status, text).toBe('invalid')
      expect(result.error, text).toEqual({ code: 'too-many-fraction-digits', minorDigits: 0 })
      expect(result.money, text).toBeNull()
    }
    // «1.00» is an error for DJF, so «1,00» must not come back with "read it as 1.00" as a suggestion.
    for (const text of ['1,00', '1،00', '12,5', '0,0']) {
      const result = parseMoney(text, 'KMF')
      expect(result.error?.code, text).toBe('ambiguous-comma')
      expect(result.suggestions, text).toEqual([])
    }
    // Readings without a fraction are still offered: grouping, and a comma with nothing after it.
    expect(parseMoney('1,234', 'DJF').suggestions).toEqual([{ kind: 'comma-as-grouping', money: { minor: 1234, currency: 'DJF' }, canonical: '1234' }])
    expect(parseMoney('5,', 'DJF').suggestions).toEqual([{ kind: 'comma-as-decimal', money: { minor: 5, currency: 'DJF' }, canonical: '5' }])
    expect(parseMoney('١٬٢٣٤', 'DJF').money).toEqual({ minor: 1234, currency: 'DJF' })
    expect(parseMoney('5.', 'DJF').money).toEqual({ minor: 5, currency: 'DJF' })
  })

  test('MNY-86 allowCurrencyText removes only this currency\'s own text: a ligature or letter that merely upper-cases to it is refused', () => {
    // «ﬀ» (U+FB00) upper-cases to «FF», so an upper-cased copy of «cﬀ5» starts with KMF's narrow symbol «CF».
    for (const text of ['cﬀ5', '5cﬀ', 'ﬆ5', '5ß']) {
      for (const currency of ['KMF', 'EGP', 'USD'] as const) {
        const result = parseMoney(text, currency, { allowCurrencyText: true })
        expect(result.status, `${text} ${currency}`).toBe('invalid')
        expect(result.error?.code, `${text} ${currency}`).toBe('invalid-character')
        expect(result.currencyText, `${text} ${currency}`).toBeNull()
      }
    }
    expect(parseMoney('cf 5', 'KMF', { allowCurrencyText: true })).toMatchObject({ status: 'valid', money: { minor: 5, currency: 'KMF' }, currencyText: 'cf' })
    expect(parseMoney('5 Cf', 'KMF', { allowCurrencyText: true })).toMatchObject({ status: 'valid', money: { minor: 5, currency: 'KMF' }, currencyText: 'Cf' })
    // What is reported as removed is the caller's own characters, and the text of another currency is never removed.
    expect(parseMoney('١٥٠ ج.م.\u200f', 'EGP', { allowCurrencyText: true })).toMatchObject({ status: 'valid', money: { minor: 15000, currency: 'EGP' }, currencyText: 'ج.م.' })
    for (const other of ['150 ر.س', '150 SAR', '$150', '150 ج.س', '150 جنيه']) {
      expect(parseMoney(other, 'EGP', { allowCurrencyText: true }).status, other).toBe('invalid')
    }
    // The currency text alone is not an amount, and it is not "empty" either.
    for (const alone of ['EGP', 'ج.م', ' ج.م. ', 'E£']) expect(parseMoney(alone, 'EGP', { allowCurrencyText: true }).status, alone).toBe('invalid')
  })

  test('MNY-87 mixed digit systems in one number are read; tashkeel, tatweel, full-width digits and symbols are refused whole, never dropped', () => {
    // Arabic-Indic, Extended and Latin digits in one amount: each system is counted in the steps.
    const mixed = parseMoney('١۲3٫۴٥', 'EGP')
    expect(mixed.money).toEqual({ minor: 12345, currency: 'EGP' })
    expect(mixed.steps).toEqual([
      { kind: 'digits', count: 2, detail: 'arab' },
      { kind: 'digits', count: 2, detail: 'arabext' },
      { kind: 'decimal', detail: 'arabic' },
    ])
    expect(mixed.input).toBe('١۲3٫۴٥')
    // Bidi controls anywhere are removed and counted; the original text is kept.
    const marked = parseMoney('\u2067\u061c-١\u200f٢\u202f٣٤٥٫٥٠\u2069', 'SAR', { allowNegative: true })
    expect(marked.money).toEqual({ minor: -1234550, currency: 'SAR' })
    expect(marked.steps[0]).toEqual({ kind: 'bidi', count: 4 })
    expect(marked.input).toBe('\u2067\u061c-١\u200f٢\u202f٣٤٥٫٥٠\u2069')
    // Characters that are not part of a number are reported with the exact character, as one code point.
    const refused: [string, string][] = [
      ['١٢ً٣', '\u064b'], // tanween on a digit
      ['١٢ّ', '\u0651'], // shadda
      ['١ـ٢', '\u0640'], // tatweel
      ['１２３', '１'], // full-width digits
      ['12\u0300', '\u0300'], // combining grave
      ['١٢٣٪', '٪'],
      ['12e3', 'e'],
      ['0x1F', 'x'],
      ['١٢٣\u{1F4B0}', '\u{1F4B0}'], // a surrogate pair comes back whole
      ['\u{1D7D9}\u{1D7DA}', '\u{1D7D9}'], // mathematical digits outside the BMP
      ['12\u00009', '\u0000'],
      ['1\t2', '\t'],
      ['1\u200b2', '\u200b'], // zero width space is not a bidi control and is not dropped
      ['1\u3000 2', '\u3000'], // ideographic space is not a grouping space
    ]
    for (const [text, char] of refused) {
      const result = parseMoney(text, 'EGP')
      expect(result.status, JSON.stringify(text)).toBe('invalid')
      expect(result.error, JSON.stringify(text)).toEqual({ code: 'invalid-character', char })
      expect(result.message?.ar, JSON.stringify(text)).toContain(char)
      expect(result.input, JSON.stringify(text)).toBe(text)
    }
  })

  test('MNY-88 empty, whitespace-only and control-only text is empty (money null, never zero); extreme lengths return a result without throwing', () => {
    for (const text of ['', ' ', '   ', '\u00a0', '\u202f\u00a0', '\t\n', '\u200f', '\u2067\u2069', ' \u200e \u061c ']) {
      const result = parseMoney(text, 'EGP')
      expect(result.status, JSON.stringify(text)).toBe('empty')
      expect(result.money, JSON.stringify(text)).toBeNull()
      expect(result.canonical, JSON.stringify(text)).toBeNull()
      expect(result.error, JSON.stringify(text)).toBeNull()
      expect(result.suggestions, JSON.stringify(text)).toEqual([])
    }
    // A sign, a mark or a separator alone is not empty: it is an error.
    for (const text of ['-', '+', '.', '٫', ',', '٬', '- ', '+.']) expect(parseMoney(text, 'EGP', { allowNegative: true }).status, text).toBe('invalid')
    // The 12-digit limit of the reader, on the boundary.
    expect(parseMoney('999999999999.99', 'EGP').money).toEqual({ minor: 99999999999999, currency: 'EGP' })
    expect(parseMoney('999999999999.999', 'KWD').money).toEqual({ minor: 999999999999999, currency: 'KWD' })
    expect(parseMoney('1000000000000', 'EGP').error).toEqual({ code: 'too-large' })
    expect(parseMoney('000000000000000000000000000000012', 'EGP').money).toEqual({ minor: 1200, currency: 'EGP' })
    // Very long input of every shape: a result, quickly, never a RangeError.
    const started = performance.now()
    const long: [string, string][] = [
      ['9'.repeat(20000), 'too-large'],
      [`1${',111'.repeat(5000)}`, 'ambiguous-comma'],
      [`1${'٬111'.repeat(5000)}`, 'too-large'],
      [`1.${'0'.repeat(20000)}`, 'too-many-fraction-digits'],
      [`1.2${',3'.repeat(5000)}`, 'ambiguous-comma'],
      ['.'.repeat(20000), 'no-digits'],
      [`${'\u200f'.repeat(20000)}5`, ''],
      ['-'.repeat(20000), 'sign-position'],
      [`-${'+'.repeat(20000)}5`, 'invalid-character'],
      ['\u{1F4B0}'.repeat(10000), 'invalid-character'],
    ]
    for (const [text, expected] of long) {
      const result = parseMoney(text, 'EGP', { allowNegative: true, allowCurrencyText: true })
      expect(result.error?.code ?? '', text.slice(0, 12)).toBe(expected)
    }
    expect(parseMoney(`${'\u200f'.repeat(20000)}5`, 'EGP').money).toEqual({ minor: 500, currency: 'EGP' })
    expect(performance.now() - started).toBeLessThan(3000)
  })

  test('MNY-89 seed 20270102, 3000 strings over digits, marks, signs, controls, currency text and astral characters: parseMoney never throws and a valid result is canonical', () => {
    const r = rng(20270102)
    const alphabet = ['0', '1', '5', '9', '٣', '٠', '۴', '.', '٫', ',', '،', '٬', ' ', '\u00a0', '\u202f', '-', '\u2212', '+', '\u200f', '\u200e', '\u061c', '\u2066', '\u2069', 'ج.م', 'ج.م.', 'EGP', 'egp', 'E£', 'ر.س', 'SAR', '\u20c1', '$', 'US$', 'CF', 'ﬀ', 'ß', 'ـ', '\u064b', '\u{1F4B0}', '(', ')', '%', '٪', 'e']
    const currencies = ['EGP', 'SAR', 'KWD', 'DJF', 'KMF', 'USD'] as const
    let valid = 0
    for (let i = 0; i < 3000; i++) {
      const length = 1 + Math.floor(r() * 8)
      let text = ''
      for (let k = 0; k < length; k++) text += alphabet[Math.floor(r() * alphabet.length)]
      const currency = currencies[i % currencies.length] ?? 'EGP'
      const options = { allowNegative: i % 2 === 0, allowCurrencyText: i % 3 !== 0 }
      const result = parseMoney(text, currency, options)
      const label = `${JSON.stringify(text)} ${currency}`
      expect(result.input, label).toBe(text)
      expect(['empty', 'valid', 'invalid'], label).toContain(result.status)
      if (result.status === 'valid') {
        valid++
        const value = result.money
        expect(value, label).not.toBeNull()
        if (value === null || result.canonical === null) continue
        expect(Number.isSafeInteger(value.minor), label).toBe(true)
        expect(Object.is(value.minor, -0), label).toBe(false)
        expect(value.currency, label).toBe(currency)
        if (!options.allowNegative) expect(value.minor, label).toBeGreaterThanOrEqual(0)
        // The canonical string is the exact decimal of the value, and reading it gives the same value again.
        expect(result.canonical, label).toBe(toDecimalString(value))
        expect(parseMoney(result.canonical, currency, { allowNegative: true }).money, label).toEqual(value)
        // No comma, tashkeel, tatweel or foreign letter survives into an accepted amount.
        expect(result.normalized, label).not.toMatch(/[,،ـ\u064bﬀß$e()%٪]/u)
      } else {
        expect(result.money, label).toBeNull()
        expect(result.canonical, label).toBeNull()
        if (result.status === 'invalid') {
          expect(result.error, label).not.toBeNull()
          expect(result.message?.ar, label).toMatch(/[\u0621-\u064a]/)
          expect(result.message?.en, label).toMatch(/[a-z]/)
        }
      }
      for (const suggestion of result.suggestions) {
        expect(result.error?.code, label).toBe('ambiguous-comma')
        expect(suggestion.canonical, label).toBe(toDecimalString(suggestion.money))
      }
    }
    expect(valid).toBeGreaterThan(100)
  })

  test('MNY-91 the flat parser keeps one suggestion when both readings of a comma are the same amount, and its fix does not change accepted input', () => {
    // «0,000» for a three-digit currency: zero as a decimal and zero as a grouped integer are one reading, not two.
    expect(parseAmount('0,000', { currency: 'KWD' }).suggestions).toEqual([{ kind: 'comma-as-decimal', minor: 0, canonical: '0.000' }])
    // A decimal mark beside a comma: never two decimal marks in a suggestion, never a throw, in any digit system.
    for (const text of ['1.5,2', '١٫٥،٢', '۱٫۵،۲', '.5,', ',.5', '.,', ',.', '1.,2', '1,.2', '-1.234,56', '+1.234,56']) {
      const result = parseAmount(text, { currency: 'EGP', allowNegative: true })
      expect(result.status, text).toBe('invalid')
      expect(result.minor, text).toBeNull()
      for (const suggestion of result.suggestions) expect(suggestion.canonical, text).toMatch(/^-?\d+\.\d{2}$/)
    }
    expect(parseAmount(',.5', { currency: 'EGP' }).suggestions).toEqual([])
    expect(parseAmount('1,.2', { currency: 'EGP' }).suggestions).toEqual([])
  })
})

describe('display: boundaries and repeated calls', () => {
  test('MNY-92 formatMoney is a pure function of its arguments: repeated calls agree, the options object is not changed, undefined options mean the default', () => {
    const options = Object.freeze({ numerals: 'arab', accounting: true, symbol: 'code' } as const)
    const amount = Object.freeze(money(-123456789, 'SAR'))
    const first = formatMoney(amount, options)
    expect(formatMoney(amount, options)).toBe(first)
    expect(first).toBe('(١\u202f٢٣٤\u202f٥٦٧\u066b٨٩\u00a0\u2066SAR\u2069)')
    expect(formatMoney(amount, { locale: undefined, numerals: undefined, symbol: undefined, grouping: undefined, signDisplay: undefined, accounting: undefined, form: undefined, isolate: undefined, symbolStyle: undefined })).toBe(formatMoney(amount))
    // One minor unit, and one unit, at every precision the table has.
    expect(formatMoney(money(1, 'DJF'))).toBe('1\u00a0\u2066DJF\u2069')
    expect(formatMoney(money(1, 'EGP'))).toBe('0.01\u00a0ج.م')
    expect(formatMoney(money(1, 'KWD'))).toBe('0.001\u00a0د.ك')
    expect(formatMoney(money(-1, 'KWD'), { numerals: 'arab' })).toBe('\u061c-٠\u066b٠٠١\u00a0د.ك')
    expect(formatMoney(money(999, 'EGP'), { grouping: true })).toBe('9.99\u00a0ج.م')
    expect(formatMoney(money(100000, 'EGP'), { grouping: false })).toBe('1000.00\u00a0ج.م')
    expect(formatMoney(money(100000, 'EGP'))).toBe('1,000.00\u00a0ج.م')
    // Every currency of the table formats in every locale with every digit of the value, and never with an ASCII space in an Arabic locale.
    for (const currency of CURRENCY_CODES) {
      for (const locale of ['ar-EG', 'ar-SA', 'en-US'] as const) {
        for (const numerals of ['latn', 'arab'] as const) {
          const text = formatMoney(money(-1234567891, currency), { locale, numerals })
          const digits = text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '')
          expect(digits, `${currency} ${locale} ${numerals}`).toBe('1234567891')
          if (locale !== 'en-US') expect(text, `${currency} ${locale} ${numerals}`).not.toContain(' ')
          expect(text.length - text.replace(/[\u2066\u2067]/g, '').length, `${currency} ${locale}`).toBe(text.length - text.replace(/\u2069/g, '').length)
        }
      }
      expect(CURRENCY_TABLE[currency].code).toBe(currency)
    }
  })
})

describe('words: feminine subunits in hundreds, the lone English "and", repeated calls', () => {
  // A currency with three minor digits and a feminine subunit, so the hundreds meet the feminine rules.
  const omr: CurrencyWordNouns = {
    unit: {
      ar: { gender: 'masculine', singular: 'ريال عماني', dual: 'ريالان عمانيان', plural: 'ريالات عمانية', accusative: 'ريالًا عمانيًا' },
      en: { one: 'Omani rial', other: 'Omani rials' },
    },
    subunit: {
      ar: { gender: 'feminine', singular: 'بيسة', dual: 'بيستان', plural: 'بيسات', accusative: 'بيسة' },
      en: { one: 'baisa', other: 'baisas' },
    },
  }

  test('TFQ-30 a feminine subunit counted in hundreds follows R1–R6 and R9 after the hundred', () => {
    const table: [number, string, string][] = [
      [100, 'مائة بيسة', 'R6 singular after a hundred'],
      [101, 'مائة وبيسة واحدة', 'R9 + R1 «واحدة» agrees'],
      [102, 'مائة وبيستان', 'R9 + R1 feminine dual'],
      [103, 'مائة وثلاث بيسات', 'R9 + R2 no ة with a feminine noun'],
      [108, 'مائة وثماني بيسات', 'R2 «ثماني» before the noun'],
      [110, 'مائة وعشر بيسات', 'R2'],
      [111, 'مائة وإحدى عشرة بيسة', 'R3'],
      [112, 'مائة واثنتا عشرة بيسة', 'R3'],
      [118, 'مائة وثماني عشرة بيسة', 'R3'],
      [121, 'مائة وإحدى وعشرون بيسة', 'R4'],
      [122, 'مائة واثنتان وعشرون بيسة', 'R4'],
      [128, 'مائة وثمانٍ وعشرون بيسة', 'R4 feminine 8 before «و»'],
      [200, 'مائتا بيسة', 'R6 the dual hundred loses its ن'],
      [208, 'مائتان وثماني بيسات', 'R6 the ن stays before «و»'],
      [300, 'ثلاثمائة بيسة', 'R6'],
      [888, 'ثمانمائة وثمانٍ وثمانون بيسة', 'R4, R8'],
      [999, 'تسعمائة وتسع وتسعون بيسة', 'R4, R8'],
    ]
    for (const [baisa, expected, rule] of table) expect(amountInWords(money(baisa, 'OMR'), { nouns: omr }), `${baisa} (${rule})`).toBe(expected)
    expect(amountInWords(money(5250, 'OMR'), { nouns: omr })).toBe('خمسة ريالات عمانية ومائتان وخمسون بيسة')
    expect(amountInWords(money(2002, 'OMR'), { nouns: omr, explicitTwo: true })).toBe('ريالان عمانيان اثنان وبيستان اثنتان')
    expect(amountInWords(money(1808, 'OMR'), { nouns: omr, hundreds: 'separate', hundred: 'مئة' })).toBe('ريال عماني واحد وثماني مئة وثماني بيسات')
    expect(amountInWords(money(1128, 'OMR'), { nouns: omr, tanween: false })).toBe('ريال عماني واحد ومائة وثمان وعشرون بيسة')
    expect(amountInWords(money(1001, 'OMR'), { nouns: omr, locale: 'en' })).toBe('one Omani rial and one baisa')
    expect(amountInWords(money(-2999, 'OMR'), { nouns: omr, locale: 'en', closing: true })).toBe('minus two Omani rials and nine hundred ninety-nine baisas only')
  })

  test('TFQ-31 a bare feminine count keeps the scale words masculine and agrees only in its last group', () => {
    const table: [number, string][] = [
      [1001, 'ألف وواحدة'],
      [2002, 'ألفان واثنتان'],
      [3003, 'ثلاثة آلاف وثلاث'],
      [8008, 'ثمانية آلاف وثمانٍ'],
      [11011, 'أحد عشر ألفًا وإحدى عشرة'],
      [12012, 'اثنا عشر ألفًا واثنتا عشرة'],
      [21021, 'واحد وعشرون ألفًا وإحدى وعشرون'],
      [100100, 'مائة ألف ومائة'],
      [1000018, 'مليون وثماني عشرة'],
    ]
    for (const [n, expected] of table) expect(numberInWords(n, { gender: 'feminine' }), String(n)).toBe(expected)
  })

  test('TFQ-32 English "and" joins only to something before it: a number below one hundred alone has none', () => {
    const table: [number, string][] = [
      [0, 'zero'],
      [5, 'five'],
      [99, 'ninety-nine'],
      [100, 'one hundred'],
      [105, 'one hundred and five'],
      [1000, 'one thousand'],
      [1005, 'one thousand and five'],
      [1100, 'one thousand one hundred'],
      [1000005, 'one million and five'],
      [1000100, 'one million one hundred'],
      [1005005, 'one million five thousand and five'],
    ]
    for (const [n, expected] of table) expect(numberInWords(n, { locale: 'en', and: true }), String(n)).toBe(expected)
    expect(amountInWords(money(505, 'EGP'), { locale: 'en', and: true })).toBe('five Egyptian pounds and five piastres')
    expect(amountInWords(money(5, 'EGP'), { locale: 'en', and: true })).toBe('five piastres')
  })

  test('TFQ-33 zero in every spelling is «صفر»; the two sides of the 999-trillion limit; a frozen options object is not changed', () => {
    for (const zero of [0, -0, 0n, -0n]) {
      expect(numberInWords(zero)).toBe('صفر')
      expect(numberInWords(zero, { locale: 'en' })).toBe('zero')
      expect(amountInWords(money(zero, 'SAR'))).toBe('صفر ريال سعودي')
      expect(amountInWords(money(zero, 'SAR'), { locale: 'en', closing: true })).toBe('zero Saudi riyals only')
    }
    const limit = 10n ** 15n - 1n
    expect(numberInWords(limit, { locale: 'en' })).toBe('nine hundred ninety-nine trillion nine hundred ninety-nine billion nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine')
    expect(numberInWords(-limit).startsWith('سالب تسعمائة وتسعة وتسعون تريليونًا')).toBe(true)
    expect(code(() => numberInWords(limit + 1n))).toBe('words-out-of-range')
    expect(code(() => numberInWords(-limit - 1n))).toBe('words-out-of-range')
    expect(amountInWords(money(limit * 100n + 99n, 'EGP'), { locale: 'en' }).endsWith('nine hundred ninety-nine Egyptian pounds and ninety-nine piastres')).toBe(true)
    expect(code(() => amountInWords(money((limit + 1n) * 100n, 'EGP'), { locale: 'en' }))).toBe('words-out-of-range')
    expect(code(() => numberInWords(Number.NaN))).toBe('invalid-minor')
    expect(code(() => numberInWords(Infinity))).toBe('invalid-minor')
    expect(code(() => numberInWords(2 ** 53))).toBe('invalid-minor')
    expect(code(() => numberInWords('5' as unknown as number))).toBe('invalid-minor')
    const options = Object.freeze({ closing: 'wrap', hundred: 'مئة', currencyName: 'short' } as const)
    const first = amountInWords(money(20050, 'EGP'), options)
    expect(first).toBe('فقط مئتا جنيه وخمسون قرشًا لا غير')
    expect(amountInWords(money(20050, 'EGP'), options)).toBe(first)
    expect(amountInWords(money(20050, 'EGP'))).toBe('مائتا جنيه مصري وخمسون قرشًا')
  })

  test('TFQ-34 seed 20270103, 800 amounts in each of 16 styles: the wording is injective within a style, has no digit, Latin letter, control or doubled space', () => {
    const styles: { hundred: 'مائة' | 'مئة'; hundreds: 'joined' | 'separate'; billion: 'مليار' | 'بليون'; tanween: boolean }[] = []
    for (const hundred of ['مائة', 'مئة'] as const) for (const hundreds of ['joined', 'separate'] as const) for (const billion of ['مليار', 'بليون'] as const) for (const tanween of [true, false]) styles.push({ hundred, hundreds, billion, tanween })
    const r = rng(20270103)
    const amounts = new Set<bigint>()
    while (amounts.size < 800) {
      // 1 to 17 digits of minor units: up to 999 trillion units and 99 subunits.
      const length = 1 + Math.floor(r() * 17)
      let digits = ''
      for (let k = 0; k < length; k++) digits += String(Math.floor(r() * 10))
      amounts.add(BigInt(digits))
    }
    for (const style of styles) {
      const seen = new Map<string, bigint>()
      for (const minor of amounts) {
        for (const currency of ['EGP', 'SAR'] as const) {
          const text = amountInWords(money(minor, currency), style)
          const key = `${currency} ${text}`
          expect(seen.has(key) ? `${seen.get(key)} and ${minor} both read ${text}` : '', JSON.stringify(style)).toBe('')
          seen.set(key, minor)
          expect(text, String(minor)).toMatch(/^[\u0621-\u064a\u064b\u064d]+( [\u0621-\u064a\u064b\u064d]+)*$/)
          if (!style.tanween) expect(text, String(minor)).not.toMatch(/[\u064b-\u0652]/)
          expect(text.includes(style.hundred === 'مائة' ? 'مئ' : 'مائ'), String(minor)).toBe(false)
          expect(text.includes(style.billion === 'مليار' ? 'بليون' : 'مليار'), String(minor)).toBe(false)
        }
      }
    }
  })
})
