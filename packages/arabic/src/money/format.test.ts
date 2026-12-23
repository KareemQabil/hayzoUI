/**
 * @hayzo/arabic/money — formatMoney, toDecimalString and parseMoney.
 * Invisible characters are written as escapes so every expected string can be read.
 */
import { describe, expect, test } from 'vitest'
import { formatAmount } from '../amount'
import { CURRENCY_CODES, CURRENCY_TABLE, MoneyError, formatMoney, money, parseMoney, toDecimalString, explainAmountError, type FormatMoneyOptions, type MoneyLocale } from './index'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T

const NBSP = '\u00a0'
const NNBSP = '\u202f'
const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'
const LRM = '\u200e'
const RLM = '\u200f'
const ALM = '\u061c'

const egp = money(123450, 'EGP')
const errorCode = (fn: () => unknown): string => {
  try {
    fn()
  } catch (error) {
    if (error instanceof MoneyError) return error.code
    throw error
  }
  return 'no error'
}
/** Every digit of a string as ASCII, nothing else. */
const digitsOf = (text: string): string =>
  [...text].map((ch) => {
    const c = ch.codePointAt(0) ?? 0
    if (c >= 0x30 && c <= 0x39) return ch
    if (c >= 0x0660 && c <= 0x0669) return String(c - 0x0660)
    if (c >= 0x06f0 && c <= 0x06f9) return String(c - 0x06f0)
    return ''
  }).join('')

describe('formatMoney: default form', () => {
  test('MNY-50 zero configuration: Latin digits, grouped, U+00A0 before the Arabic abbreviation, no ASCII space', () => {
    expect(formatMoney(egp)).toBe(`1,234.50${NBSP}ج.م`)
    expect(formatMoney(money(123450, 'SAR'))).toBe(`1,234.50${NBSP}ر.س`)
    expect(formatMoney(money(1234500, 'KWD'))).toBe(`1,234.500${NBSP}د.ك`)
    expect(formatMoney(money(1234, 'DJF'))).toBe(`1,234${NBSP}${LRI}DJF${PDI}`)
    expect(formatMoney(money(5, 'EGP'))).toBe(`0.05${NBSP}ج.م`)
    expect(formatMoney(money(0, 'EGP'))).toBe(`0.00${NBSP}ج.م`)
    expect(formatMoney({ minor: 123450, currency: 'EGP' })).toBe(formatMoney(egp))
    expect(formatMoney(egp)).not.toContain(' ')
  })

  test('MNY-51 Arabic-Indic digits group with U+202F and use «٫»; «٬» is never written', () => {
    expect(formatMoney(egp, { numerals: 'arab' })).toBe(`١${NNBSP}٢٣٤٫٥٠${NBSP}ج.م`)
    expect(formatMoney(money(123456789012, 'SAR'), { numerals: 'arab' })).toBe(`١${NNBSP}٢٣٤${NNBSP}٥٦٧${NNBSP}٨٩٠٫١٢${NBSP}ر.س`)
    expect(formatMoney(egp, { numerals: 'arab', grouping: false })).toBe(`١٢٣٤٫٥٠${NBSP}ج.م`)
    expect(formatMoney(egp, { numerals: 'arab' })).not.toContain('\u066c')
    expect(formatMoney(egp, { grouping: false })).toBe(`1234.50${NBSP}ج.م`)
  })

  test('MNY-52 a currency text with no Arabic letter is isolated left-to-right inside an Arabic-locale amount', () => {
    expect(formatMoney(egp, { symbol: 'code' })).toBe(`1,234.50${NBSP}${LRI}EGP${PDI}`)
    expect(formatMoney(egp, { symbol: 'code', numerals: 'arab' })).toBe(`١${NNBSP}٢٣٤٫٥٠${NBSP}${LRI}EGP${PDI}`)
    expect(formatMoney(money(123450, 'USD'))).toBe(`1,234.50${NBSP}${LRI}US$${PDI}`)
    expect(formatMoney(money(123450, 'EUR'))).toBe(`1,234.50${NBSP}${LRI}\u20ac${PDI}`)
    expect(formatMoney(egp, { symbolStyle: 'narrow' })).toBe(`1,234.50${NBSP}${LRI}E\u00a3${PDI}`)
    // The Saudi riyal sign (U+20C1, Unicode 17) is opt-in; SAR's default stays the abbreviation.
    expect(formatMoney(money(123450, 'SAR'), { symbolStyle: 'sign' })).toBe(`1,234.50${NBSP}${LRI}\u20c1${PDI}`)
    // A style the currency does not have falls back to the standard symbol.
    expect(formatMoney(egp, { symbolStyle: 'sign' })).toBe(formatMoney(egp))
    expect(formatMoney(money(123450, 'SAR'), { symbolStyle: 'narrow' })).toBe(formatMoney(money(123450, 'SAR')))
  })

  test('MNY-53 symbol: none gives the bare number, name gives the CLDR count form of the name tied with U+00A0', () => {
    expect(formatMoney(egp, { symbol: 'none' })).toBe('1,234.50')
    expect(formatMoney(egp, { symbol: 'none', numerals: 'arab' })).toBe(`١${NNBSP}٢٣٤٫٥٠`)
    expect(formatMoney(egp, { symbol: 'name' })).toBe(`1,234.50${NBSP}جنيه مصري`)
    expect(formatMoney(money(0, 'EGP'), { symbol: 'name' })).toBe(`0.00${NBSP}جنيه مصري`)
    expect(formatMoney(money(100, 'EGP'), { symbol: 'name' })).toBe(`1.00${NBSP}جنيه مصري`)
    expect(formatMoney(money(200, 'EGP'), { symbol: 'name' })).toBe(`2.00${NBSP}جنيهان مصريان`)
    expect(formatMoney(money(300, 'EGP'), { symbol: 'name' })).toBe(`3.00${NBSP}جنيهات مصرية`)
    expect(formatMoney(money(1100, 'EGP'), { symbol: 'name' })).toBe(`11.00${NBSP}جنيهًا مصريًا`)
    expect(formatMoney(money(10000, 'EGP'), { symbol: 'name' })).toBe(`100.00${NBSP}جنيه مصري`)
    expect(formatMoney(money(10300, 'EGP'), { symbol: 'name' })).toBe(`103.00${NBSP}جنيهات مصرية`)
    expect(formatMoney(money(350, 'EGP'), { symbol: 'name' })).toBe(`3.50${NBSP}جنيه مصري`)
    // CLDR states no count forms for SAR: the name is used as it is for every count.
    expect(formatMoney(money(300, 'SAR'), { symbol: 'name' })).toBe(`3.00${NBSP}ريال سعودي`)
  })

  test('MNY-54 a sign is anchored to its number: U+200E with Latin digits, U+061C with Arabic-Indic digits', () => {
    const debt = money(-123450, 'EGP')
    expect(formatMoney(debt)).toBe(`${LRM}-1,234.50${NBSP}ج.م`)
    expect(formatMoney(debt, { numerals: 'arab' })).toBe(`${ALM}-١${NNBSP}٢٣٤٫٥٠${NBSP}ج.م`)
    expect(formatMoney(egp, { signDisplay: 'always' })).toBe(`${LRM}+1,234.50${NBSP}ج.م`)
    expect(formatMoney(egp, { signDisplay: 'always', numerals: 'arab' })).toBe(`${ALM}+١${NNBSP}٢٣٤٫٥٠${NBSP}ج.م`)
    expect(formatMoney(money(0, 'EGP'), { signDisplay: 'always' })).toBe(`${LRM}+0.00${NBSP}ج.م`)
    expect(formatMoney(money(0, 'EGP'), { signDisplay: 'exceptZero' })).toBe(`0.00${NBSP}ج.م`)
    expect(formatMoney(egp, { signDisplay: 'exceptZero' })).toBe(`${LRM}+1,234.50${NBSP}ج.م`)
    expect(formatMoney(debt, { signDisplay: 'never' })).toBe(`1,234.50${NBSP}ج.م`)
    expect(formatMoney(egp)).not.toMatch(/[\u200e\u200f\u061c]/)
  })

  test('MNY-55 accounting puts a negative amount in parentheses, with no minus sign and no mark', () => {
    expect(formatMoney(money(-123450, 'EGP'), { accounting: true })).toBe(`(1,234.50${NBSP}ج.م)`)
    expect(formatMoney(money(-123450, 'EGP'), { accounting: true, numerals: 'arab' })).toBe(`(١${NNBSP}٢٣٤٫٥٠${NBSP}ج.م)`)
    expect(formatMoney(money(-123450, 'EGP'), { accounting: true, symbol: 'code' })).toBe(`(1,234.50${NBSP}${LRI}EGP${PDI})`)
    expect(formatMoney(egp, { accounting: true })).toBe(formatMoney(egp))
    expect(formatMoney(money(-123450, 'EGP'), { accounting: true, signDisplay: 'never' })).toBe(`1,234.50${NBSP}ج.م`)
    expect(formatMoney(money(-123450, 'USD'), { accounting: true, locale: 'en-US' })).toBe('($1,234.50)')
  })

  test('MNY-56 isolate wraps the whole amount: RLI for the Arabic locales, LRI for en-US', () => {
    expect(formatMoney(egp, { isolate: true })).toBe(`${RLI}1,234.50${NBSP}ج.م${PDI}`)
    expect(formatMoney(egp, { isolate: true, locale: 'ar-SA', symbol: 'code' })).toBe(`${RLI}1,234.50${NBSP}${LRI}EGP${PDI}${PDI}`)
    expect(formatMoney(egp, { isolate: true, locale: 'en-US' })).toBe(`${LRI}EGP${NBSP}1,234.50${PDI}`)
  })

  test('MNY-57 en-US: symbol before the number, U+00A0 only after a letter, CLDR count form for the name', () => {
    expect(formatMoney(egp, { locale: 'en-US' })).toBe(`EGP${NBSP}1,234.50`)
    expect(formatMoney(money(123450, 'USD'), { locale: 'en-US' })).toBe('$1,234.50')
    expect(formatMoney(money(-123450, 'USD'), { locale: 'en-US' })).toBe('-$1,234.50')
    expect(formatMoney(money(123450, 'USD'), { locale: 'en-US', symbol: 'code' })).toBe(`USD${NBSP}1,234.50`)
    expect(formatMoney(egp, { locale: 'en-US', symbolStyle: 'narrow' })).toBe('E\u00a31,234.50')
    expect(formatMoney(egp, { locale: 'en-US', symbol: 'name' })).toBe('1,234.50 Egyptian pounds')
    expect(formatMoney(money(100, 'EGP'), { locale: 'en-US', symbol: 'name' })).toBe('1.00 Egyptian pounds')
    expect(formatMoney(money(1, 'DJF'), { locale: 'en-US', symbol: 'name' })).toBe('1 Djiboutian franc')
    expect(formatMoney(money(2, 'DJF'), { locale: 'en-US', symbol: 'name' })).toBe('2 Djiboutian francs')
    expect(formatMoney(egp, { locale: 'en-US', symbol: 'none' })).toBe('1,234.50')
    expect(formatMoney(egp, { locale: 'en-US', numerals: 'arab' })).toBe(`EGP${NBSP}١${NNBSP}٢٣٤٫٥٠`)
    expect(formatMoney(egp, { locale: 'en-US', signDisplay: 'always' })).toBe(`+EGP${NBSP}1,234.50`)
  })

  test('MNY-58 ar-EG and ar-SA give the same amount text; any other locale is unsupported, never guessed', () => {
    for (const options of [{}, { numerals: 'arab' }, { symbol: 'code' }, { accounting: true }, { form: 'cldr' }, { form: 'cldr', numerals: 'arab' }] as FormatMoneyOptions[]) {
      expect(formatMoney(money(-123450, 'SAR'), { ...options, locale: 'ar-SA' })).toBe(formatMoney(money(-123450, 'SAR'), { ...options, locale: 'ar-EG' }))
    }
    for (const locale of ['ar', 'ar-AE', 'ar-MA', 'en', 'en-GB', 'fa-IR', '']) {
      expect(errorCode(() => formatMoney(egp, { locale: locale as MoneyLocale })), locale).toBe('unsupported-locale')
    }
    expect(errorCode(() => formatMoney(egp, { numerals: 'arabext' as 'arab' }))).toBe('invalid-option')
    expect(errorCode(() => formatMoney(egp, { symbol: 'iso' as 'code' }))).toBe('invalid-option')
    expect(errorCode(() => formatMoney(money(1, 'TRY')))).toBe('unknown-currency')
    expect(errorCode(() => formatMoney({ minor: 10.5, currency: 'EGP' }))).toBe('invalid-minor')
  })

  test('MNY-59 bigint amounts beyond 2^53 are formatted digit for digit', () => {
    const huge = money(123456789012345678901234567890n, 'EGP')
    expect(formatMoney(huge, { symbol: 'none' })).toBe('1,234,567,890,123,456,789,012,345,678.90')
    expect(formatMoney(money(-(2n ** 64n), 'KWD'), { symbol: 'none', grouping: false })).toBe(`${LRM}-18446744073709551.616`)
    expect(toDecimalString(huge)).toBe('1234567890123456789012345678.90')
  })

  test('MNY-60 ISO minor digits are always shown, also where CLDR would hide them (IQD has three, LBP two)', () => {
    expect(formatMoney(money(1234567, 'IQD'), { symbol: 'none' })).toBe('1,234.567')
    expect(formatMoney(money(123450, 'LBP'), { symbol: 'none' })).toBe('1,234.50')
    expect(formatMoney(money(123450, 'LBP'), { symbol: 'none', form: 'cldr' })).toBe(`${RLM}1,234.50`)
  })

  test('MNY-61 toDecimalString is the plain ASCII decimal with every minor digit', () => {
    expect(toDecimalString(egp)).toBe('1234.50')
    expect(toDecimalString(money(-123450, 'EGP'))).toBe('-1234.50')
    expect(toDecimalString(money(5, 'KWD'))).toBe('0.005')
    expect(toDecimalString(money(1234, 'DJF'))).toBe('1234')
    expect(toDecimalString(money(0, 'SAR'))).toBe('0.00')
  })
})

describe('formatMoney: form "cldr"', () => {
  // Expected strings are the CLDR patterns of the generated table applied by hand. They equal what
  // Intl.NumberFormat printed on Node 22.24 (ICU 78.3, CLDR 48) when this file was written.
  test('MNY-62 Arabic-Indic digits: leading U+200F, «٬» groups, abbreviation with its dot and U+200F, U+061C before the sign', () => {
    const o = { form: 'cldr', numerals: 'arab' } as const
    expect(formatMoney(egp, o)).toBe(`${RLM}١\u066c٢٣٤٫٥٠${NBSP}ج.م.${RLM}`)
    expect(formatMoney(money(-123450, 'EGP'), o)).toBe(`${ALM}-${RLM}١\u066c٢٣٤٫٥٠${NBSP}ج.م.${RLM}`)
    expect(formatMoney(egp, { ...o, signDisplay: 'always' })).toBe(`${ALM}+${RLM}١\u066c٢٣٤٫٥٠${NBSP}ج.م.${RLM}`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbol: 'code' })).toBe(`${ALM}-${RLM}١\u066c٢٣٤٫٥٠${NBSP}EGP`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbol: 'name' })).toBe(`${ALM}-١\u066c٢٣٤٫٥٠ جنيه مصري`)
    expect(formatMoney(money(1234500, 'KWD'), { ...o, locale: 'ar-SA' })).toBe(`${RLM}١\u066c٢٣٤٫٥٠٠${NBSP}د.ك.${RLM}`)
    // CLDR 49 defines the Arabic-Indic accounting pattern as the standard one: no parentheses.
    expect(formatMoney(money(-123450, 'EGP'), { ...o, accounting: true })).toBe(formatMoney(money(-123450, 'EGP'), o))
    expect(formatMoney(egp, { ...o, symbol: 'none' })).toBe('١\u066c٢٣٤٫٥٠')
  })

  test('MNY-63 Latin digits: U+200F then U+200E before the sign; accounting in parentheses with U+061C', () => {
    const o = { form: 'cldr' } as const
    expect(formatMoney(egp, o)).toBe(`${RLM}1,234.50${NBSP}ج.م.${RLM}`)
    expect(formatMoney(money(-123450, 'EGP'), o)).toBe(`${RLM}${LRM}-1,234.50${NBSP}ج.م.${RLM}`)
    expect(formatMoney(egp, { ...o, signDisplay: 'always' })).toBe(`${RLM}${LRM}+1,234.50${NBSP}ج.م.${RLM}`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, accounting: true })).toBe(`(${ALM}1,234.50${NBSP}ج.م.${RLM})`)
    expect(formatMoney(egp, { ...o, accounting: true })).toBe(`${ALM}1,234.50${NBSP}ج.م.${RLM}`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbol: 'code' })).toBe(`${RLM}${LRM}-1,234.50${NBSP}EGP`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbolStyle: 'narrow' })).toBe(`${RLM}${LRM}-1,234.50${NBSP}E\u00a3`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbol: 'name' })).toBe(`${LRM}-1,234.50 جنيه مصري`)
    expect(formatMoney(money(-123450, 'USD'), o)).toBe(`${RLM}${LRM}-1,234.50${NBSP}US$`)
    // A currency text that does not start with a letter gets no space in the accounting pattern.
    expect(formatMoney(money(-500, 'EUR'), { ...o, accounting: true })).toBe(`(${ALM}5.00\u20ac)`)
    expect(formatMoney(money(-500, 'EUR'), o)).toBe(`${RLM}${LRM}-5.00${NBSP}\u20ac`)
    expect(formatMoney(money(-123450, 'EGP'), { ...o, symbol: 'none' })).toBe(`${RLM}${LRM}-1,234.50`)
  })
})

describe('formatMoney: properties', () => {
  test('MNY-64 seed 20261227, 3000 cases: the digits shown are exactly the digits of the minor units (naive model), whatever the options', () => {
    const r = rng(20261227)
    for (let i = 0; i < 3000; i++) {
      const currency = pick(r, CURRENCY_CODES)
      const digits = CURRENCY_TABLE[currency].minorDigits
      const magnitude = BigInt(Math.floor(r() * 10 ** (1 + Math.floor(r() * 15))))
      const value = r() < 0.3 ? -magnitude : magnitude
      const options: FormatMoneyOptions = {
        locale: pick(r, ['ar-EG', 'ar-SA', 'en-US'] as const),
        numerals: pick(r, ['latn', 'arab'] as const),
        symbol: pick(r, ['symbol', 'code', 'name', 'none'] as const),
        symbolStyle: pick(r, ['standard', 'narrow', 'sign'] as const),
        grouping: r() < 0.7,
        signDisplay: pick(r, ['auto', 'always', 'exceptZero', 'never'] as const),
        accounting: r() < 0.3,
        form: pick(r, ['hayzo', 'cldr'] as const),
        isolate: r() < 0.3,
      }
      const text = formatMoney(money(value, currency), options)
      const label = `${value} ${currency} ${JSON.stringify(options)}`
      expect(digitsOf(text), label).toBe(magnitude.toString().padStart(digits + 1, '0'))
      // Isolates are balanced.
      expect((text.match(/[\u2066\u2067]/g) ?? []).length, label).toBe((text.match(/\u2069/g) ?? []).length)
      // A negative amount is always marked, unless the caller asked for no sign.
      if (value < 0n && options.signDisplay !== 'never') expect(/[-(]/.test(text), label).toBe(true)
      if (options.locale !== 'en-US' && options.form !== 'cldr') {
        // Default form, Arabic locales: an ASCII space exists only inside a currency name, never next to a digit.
        const withoutName = options.symbol === 'name' ? text.slice(0, text.indexOf(NBSP)) : text
        expect(withoutName, label).not.toContain(' ')
        expect(text, label).not.toContain('\u066c')
        // Digit groups are joined only by a CS-class character, so they form one number for the bidi algorithm.
        const number = (text.split(NBSP)[0] ?? '').replace(/[()+\-\u200e\u061c\u2067\u2069]/g, '')
        expect(number, label).toMatch(options.numerals === 'arab' ? /^[\u0660-\u0669]+(\u202f[\u0660-\u0669]{3})*(\u066b[\u0660-\u0669]+)?$/ : /^\d+(,\d{3})*(\.\d+)?$/)
        // Anything without an Arabic letter that stands for the currency is isolated.
        if (/[A-Za-z$\u00a3\u20aa\u20ac\u20c1-\u20c4]/.test(text)) expect(text, label).toMatch(/\u2066[^\u2066\u2069]+\u2069/)
      }
    }
  })

  test('MNY-65 seed 20261228, 1500 cases: Arabic-Indic output, and ungrouped Latin output, parse back to the same Money (with allowCurrencyText)', () => {
    const r = rng(20261228)
    for (let i = 0; i < 1500; i++) {
      const currency = pick(r, CURRENCY_CODES)
      const minor = Math.floor(r() * 1e11) * (r() < 0.3 ? -1 : 1)
      const numerals = pick(r, ['latn', 'arab'] as const)
      const options: FormatMoneyOptions = {
        locale: pick(r, ['ar-EG', 'ar-SA'] as const),
        numerals,
        grouping: numerals === 'arab' ? r() < 0.7 : false,
        symbol: pick(r, ['symbol', 'code', 'none'] as const),
        symbolStyle: pick(r, ['standard', 'narrow', 'sign'] as const),
        form: pick(r, ['hayzo', 'cldr'] as const),
        isolate: r() < 0.3,
      }
      const text = formatMoney(money(minor, currency), options)
      if (options.form === 'cldr' && options.numerals === 'arab' && options.grouping) continue // «٬» groups: covered by MNY-74
      const parsed = parseMoney(text, currency, { allowNegative: true, allowCurrencyText: true })
      expect(parsed.status, `${JSON.stringify(text)} ${JSON.stringify(options)}`).toBe('valid')
      expect(parsed.money, text).toEqual({ minor: minor + 0, currency })
    }
  })

  test('MNY-66 seed 20261229, 1000 cases: for EGP, SAR and KWD the number is the one formatAmount writes; with a symbol only the space differs', () => {
    const r = rng(20261229)
    for (let i = 0; i < 1000; i++) {
      const currency = pick(r, ['EGP', 'SAR', 'KWD'] as const)
      const minor = Math.floor(r() * 10 ** (1 + Math.floor(r() * 13)))
      const numerals = pick(r, ['latn', 'arab'] as const)
      const grouping = r() < 0.7
      expect(formatMoney(money(minor, currency), { numerals, grouping, symbol: 'none' })).toBe(formatAmount(minor, { currency, numerals, grouping }))
      const withSymbol = formatAmount(minor, { currency, numerals, grouping, symbol: true })
      expect(withSymbol.split(' ')).toHaveLength(2)
      expect(formatMoney(money(minor, currency), { numerals, grouping })).toBe(withSymbol.replace(' ', NBSP))
    }
  })

  test('MNY-67 budget: 20 000 formatMoney calls take well under two seconds', () => {
    const started = performance.now()
    let length = 0
    for (let i = 0; i < 20000; i++) length += formatMoney(money(i * 7919, i % 2 ? 'EGP' : 'SAR'), { numerals: i % 3 ? 'arab' : 'latn' }).length
    expect(length).toBeGreaterThan(0)
    expect(performance.now() - started).toBeLessThan(2000)
  })
})

describe('parseMoney', () => {
  test('MNY-70 zero configuration: any digits, either decimal mark, exact minor units', () => {
    expect(parseMoney('١٬٢٣٤٫٥٠', 'EGP').money).toEqual({ minor: 123450, currency: 'EGP' })
    expect(parseMoney('1234.5', 'EGP').money).toEqual({ minor: 123450, currency: 'EGP' })
    expect(parseMoney('۱۲۳۴٫۵', 'SAR').money).toEqual({ minor: 123450, currency: 'SAR' })
    expect(parseMoney('١٢3', 'EGP').money).toEqual({ minor: 12300, currency: 'EGP' }) // mixed digit systems
    expect(parseMoney('1.234', 'KWD').money).toEqual({ minor: 1234, currency: 'KWD' })
    expect(parseMoney('99.99', 'AED').money).toEqual({ minor: 9999, currency: 'AED' })
    expect(parseMoney('0.005', 'BHD').money).toEqual({ minor: 5, currency: 'BHD' })
    const full = parseMoney('  ١٢٫٥  ', 'EGP')
    expect(full.status).toBe('valid')
    expect(full.canonical).toBe('12.50')
    expect(full.error).toBeNull()
    expect(full.message).toBeNull()
    expect(full.suggestions).toEqual([])
  })

  test('MNY-71 empty text is empty, not zero', () => {
    for (const text of ['', '   ', '\u200f']) {
      const r = parseMoney(text, 'EGP')
      expect(r.status).toBe('empty')
      expect(r.money).toBeNull()
      expect(r.error).toBeNull()
    }
  })

  test('MNY-72 a typed currency symbol is an error by default (corpus CI-F13, AM-060, AM-061); with allowCurrencyText the currency\'s own text is removed and reported', () => {
    expect(parseMoney('50 ج.م', 'EGP').error).toEqual({ code: 'invalid-character', char: 'ج' })
    expect(parseMoney('١٢٣٤٫٥٠ ج.م', 'EGP').error?.code).toBe('invalid-character')
    expect(parseMoney('EGP 50', 'EGP').error?.code).toBe('invalid-character')
    expect(parseMoney('50 ج.م', 'EGP').currencyText).toBeNull()
    const lenient = { allowCurrencyText: true }
    const cases: [string, string][] = [
      ['١٥٠ ج.م', 'ج.م'],
      ['١٥٠ ج.م.\u200f', 'ج.م.'],
      [`150${NBSP}ج.م`, 'ج.م'],
      ['EGP 150', 'EGP'],
      ['egp150', 'egp'],
      ['150 E\u00a3', 'E\u00a3'],
    ]
    for (const [text, removed] of cases) {
      const r = parseMoney(text, 'EGP', lenient)
      expect(r.money, text).toEqual({ minor: 15000, currency: 'EGP' })
      expect(r.currencyText, text).toBe(removed)
      expect(r.input, text).toBe(text)
    }
    expect(parseMoney('\u20c1 150', 'SAR', lenient).money).toEqual({ minor: 15000, currency: 'SAR' })
    expect(parseMoney('150', 'EGP', lenient).currencyText).toBeNull()
    // Another currency's text, or a word, is still an error.
    expect(parseMoney('150 USD', 'EGP', lenient).error).toEqual({ code: 'invalid-character', char: 'U' })
    expect(parseMoney('150 ر.س', 'EGP', lenient).error?.code).toBe('invalid-character')
    expect(parseMoney('١٥٠ جنيه', 'EGP', lenient).error?.code).toBe('invalid-character')
    expect(parseMoney('EGP', 'EGP', lenient).error?.code).toBe('invalid-character')
  })

  test('MNY-73 an ambiguous comma is never accepted: the readings come back as Money suggestions, with an explanation in both languages', () => {
    const r = parseMoney('1,234', 'KWD')
    expect(r.status).toBe('invalid')
    expect(r.money).toBeNull()
    expect(r.error).toEqual({ code: 'ambiguous-comma', char: ',' })
    expect(r.suggestions).toEqual([
      { kind: 'comma-as-decimal', money: { minor: 1234, currency: 'KWD' }, canonical: '1.234' },
      { kind: 'comma-as-grouping', money: { minor: 1234000, currency: 'KWD' }, canonical: '1234.000' },
    ])
    expect(r.message?.en).toContain('decimal')
    expect(r.message?.ar).toMatch(/[\u0621-\u064a]/)
    // The input that used to overflow the stack (corpus AM-044), through the new entry point.
    const european = parseMoney('1.234,56', 'EGP')
    expect(european.error?.code).toBe('ambiguous-comma')
    expect(european.suggestions).toEqual([])
    expect(parseMoney('١٫٢٣٤،٥٦', 'SAR').error?.code).toBe('ambiguous-comma')
  })

  test('MNY-74 formatted amounts with «٬» groups, signs and marks are read back; too many fraction digits are rejected, never rounded', () => {
    expect(parseMoney(formatMoney(money(-123450, 'EGP'), { form: 'cldr', numerals: 'arab' }), 'EGP', { allowNegative: true, allowCurrencyText: true }).money).toEqual({ minor: -123450, currency: 'EGP' })
    expect(parseMoney('1.005', 'EGP').error).toEqual({ code: 'too-many-fraction-digits', minorDigits: 2 })
    expect(parseMoney('1.005', 'EGP').message?.en).toContain('not rounded')
    expect(parseMoney('-5', 'EGP').error?.code).toBe('negative-not-allowed')
    expect(parseMoney('-5', 'EGP', { allowNegative: true }).money).toEqual({ minor: -500, currency: 'EGP' })
    expect(parseMoney('5', 'EGP', { min: 1000 }).error).toEqual({ code: 'below-min', bound: 1000 })
    expect(parseMoney('50', 'EGP', { max: 1000 }).error).toEqual({ code: 'above-max', bound: 1000 })
    expect(parseMoney('1.2.3', 'EGP').error?.code).toBe('multiple-decimal')
    expect(parseMoney('abc', 'EGP').error?.code).toBe('invalid-character')
    // Tatweel, tashkeel and letters mixed into a number are characters that cannot be part of an amount.
    expect(parseMoney('١٢ـ٣', 'EGP').error).toEqual({ code: 'invalid-character', char: 'ـ' })
    expect(parseMoney('١٢ً', 'EGP').error).toEqual({ code: 'invalid-character', char: 'ً' })
    expect(parseMoney('١٢ جنيهًا', 'EGP', { allowCurrencyText: true }).error?.code).toBe('invalid-character')
    expect(parseMoney('12 ألف', 'EGP').error?.code).toBe('invalid-character')
  })

  test('MNY-75 a currency without minor units takes whole numbers only', () => {
    expect(parseMoney('1500', 'DJF').money).toEqual({ minor: 1500, currency: 'DJF' })
    expect(parseMoney('1500', 'DJF').canonical).toBe('1500')
    expect(parseMoney('١٬٥٠٠', 'KMF').money).toEqual({ minor: 1500, currency: 'KMF' })
    expect(parseMoney('1500.', 'DJF').money).toEqual({ minor: 1500, currency: 'DJF' })
    expect(parseMoney('1500.5', 'DJF').error).toEqual({ code: 'too-many-fraction-digits', minorDigits: 0 })
    expect(parseMoney('1500.00', 'DJF').error).toEqual({ code: 'too-many-fraction-digits', minorDigits: 0 })
    expect(parseMoney('1500.5', 'DJF').message?.en).toContain('no minor unit')
    expect(parseMoney('1,500', 'DJF').suggestions).toEqual([{ kind: 'comma-as-grouping', money: { minor: 1500, currency: 'DJF' }, canonical: '1500' }])
    expect(parseMoney('1,5', 'DJF').suggestions).toEqual([])
    expect(parseMoney('5', 'DJF', { min: 10 }).error).toEqual({ code: 'below-min', bound: 10 })
    expect(parseMoney('50', 'DJF', { min: 10, max: 100 }).money).toEqual({ minor: 50, currency: 'DJF' })
    expect(parseMoney('DJF 1500', 'DJF', { allowCurrencyText: true }).money).toEqual({ minor: 1500, currency: 'DJF' })
    expect(parseMoney('DJF 1500', 'DJF').error?.code).toBe('invalid-character')
  })

  test('MNY-76 every amount error code has an Arabic and an English explanation; an unknown currency throws', () => {
    const codes = ['invalid-character', 'ambiguous-comma', 'multiple-decimal', 'invalid-grouping', 'negative-not-allowed', 'sign-position', 'too-many-fraction-digits', 'too-large', 'no-digits', 'below-min', 'above-max'] as const
    for (const c of codes) {
      const message = explainAmountError({ code: c, char: ',' }, 'EGP')
      expect(message.en.length, c).toBeGreaterThan(10)
      expect(message.ar, c).toMatch(/[\u0621-\u064a]/)
    }
    expect(errorCode(() => parseMoney('1', 'TRY'))).toBe('unknown-currency')
  })
})
