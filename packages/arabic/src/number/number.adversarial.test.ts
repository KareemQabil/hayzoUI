/**
 * @hayzo/arabic/number — adversarial suite written by the independent reviewer. IDs NUM-42 …
 * Evidence level: unit-verified only (Node). Invisible and look-alike characters are written as \u escapes on purpose.
 */
import { describe, expect, test } from 'vitest'
import {
  NUMBER_NUMERALS,
  NumberUsageError,
  ROUNDING_MODES,
  compareDecimal,
  decimal,
  describeNumberError,
  formatNumber,
  parseNumber,
  roundDecimal,
  subtractDecimal,
  toCanonical,
  toNumber,
  transliterateDigits,
  type NumberNumerals,
  type ParseNumberOptions,
} from './index'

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
const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'
const RLE = '\u202b'
const PDF = '\u202c'

const code = (text: string, options?: ParseNumberOptions) => parseNumber(text, options).error?.code
const canon = (text: string, options?: ParseNumberOptions) => parseNumber(text, options).canonical
const usage = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof NumberUsageError) return e.code
    throw e
  }
  return 'did-not-throw'
}

describe('reviewer: the comma together with dots', () => {
  test('NUM-42 «1.250.000,50» unpinned is the comma question with the European reading on offer, not multiple-decimal', () => {
    for (const comma of [',', ARABIC_COMMA]) {
      const r = parseNumber(`1.250.000${comma}50`)
      expect(r.status).toBe('invalid')
      expect(r.value).toBeNull()
      expect(r.error).toEqual({ code: 'ambiguous-comma', char: comma })
      expect(r.suggestions.map((s) => [s.kind, s.canonical, s.pin])).toEqual([['comma-as-decimal', '1250000.50', { decimalSeparator: ',' }]])
      // The offered pin reads it; the other pin names the real problem.
      expect(canon(`1.250.000${comma}50`, r.suggestions[0]!.pin)).toBe('1250000.50')
      expect(code(`1.250.000${comma}50`, { decimalSeparator: '.' })).toBe('multiple-decimal')
    }
    // The same answer whether there is one dot group or several.
    expect(parseNumber('1.250,50').suggestions.map((s) => s.canonical)).toEqual(['1250.50'])
    expect(parseNumber('12.345.678,9').suggestions.map((s) => s.canonical)).toEqual(['12345678.9'])
    // No reading is a number: still the comma question, with nothing on offer and no value.
    for (const text of ['1.2.3,4', '1.250.00,5', '1,2.3.4', `1${ARABIC_DECIMAL}5${ARABIC_DECIMAL}5,0`]) {
      const r = parseNumber(text)
      expect(r.error?.code, text).toBe('ambiguous-comma')
      expect(r.suggestions, text).toEqual([])
      expect(r.value, text).toBeNull()
    }
    // Without a comma nothing changed: two decimal marks are two decimal marks.
    expect(code('1.250.000')).toBe('multiple-decimal')
    expect(code(`1.5${ARABIC_DECIMAL}5`)).toBe('multiple-decimal')
    expect(code('1.250.000,50', { allowNegative: false })).toBe('ambiguous-comma')
  })

  test('NUM-43 «٫» next to a comma does not settle the comma silently: still an error, one reading offered', () => {
    const r = parseNumber(`1,250${ARABIC_DECIMAL}50`)
    expect(r.error?.code).toBe('ambiguous-comma')
    expect(r.value).toBeNull()
    expect(r.suggestions.map((s) => [s.kind, s.canonical])).toEqual([['comma-as-grouping', '1250.50']])
    // «٬» with a comma: the comma can only be the decimal, and it is still asked, not assumed.
    const g = parseNumber(`1${ARABIC_THOUSANDS}250${ARABIC_COMMA}5`)
    expect(g.error).toEqual({ code: 'ambiguous-comma', char: ARABIC_COMMA })
    expect(g.suggestions.map((s) => [s.kind, s.canonical])).toEqual([['comma-as-decimal', '1250.5']])
    // Bounds apply to suggestions too: a reading outside the range is not offered.
    expect(parseNumber('1,250', { max: 100 }).suggestions.map((s) => s.canonical)).toEqual(['1.250'])
    expect(parseNumber('1,250', { min: 100 }).suggestions.map((s) => s.canonical)).toEqual(['1250'])
    expect(parseNumber('1,250', { maxFractionDigits: 2 }).suggestions.map((s) => s.canonical)).toEqual(['1250'])
  })
})

describe('reviewer: characters that look like part of a number', () => {
  test('NUM-44 tashkeel, tatweel, zero-width characters and digits of other scripts are invalid-character, naming the whole character', () => {
    const cases: Array<[string, string]> = [
      ['\u0661\u0640\u0662', '\u0640'], // tatweel between Arabic-Indic digits
      ['\u0661\u064e\u0662', '\u064e'], // fatha
      ['\u0661\u0651', '\u0651'], // shadda after the digit
      ['\u0670\u0661', '\u0670'], // superscript alef before it
      ['5\u200b0', '\u200b'], // zero width space
      ['5\u200c0', '\u200c'], // ZWNJ
      ['5\u200d0', '\u200d'], // ZWJ
      ['5\u00ad0', '\u00ad'], // soft hyphen
      ['5\u20600', '\u2060'], // word joiner
      ['\uff11\uff12', '\uff11'], // fullwidth digits
      ['\u0967\u0968', '\u0967'], // Devanagari digits
      ['\u07c1', '\u07c1'], // NKo digit (right-to-left script)
      ['\ud835\udfcf\ud835\udfd0', '\ud835\udfcf'], // mathematical bold digits: one code point, two code units
      ['5\ud83d\ude00', '\ud83d\ude00'], // emoji
      ['5\ud835', '\ud835'], // lone high surrogate
      ['\ude005', '\ude00'], // lone low surrogate
      ['1\u2007234', '\u2007'], // figure space is not a group separator
      ['1\u2008234', '\u2008'], // punctuation space
      ['1\u3000234', '\u3000'], // ideographic space
      ['1\t234', '\t'],
      ['1\n234', '\n'],
      ["1'234", "'"],
      ['1\u2019234', '\u2019'],
      ['1_000', '_'],
      ['\u2013\u0665', '\u2013'], // en dash is not a minus
      ['\u2014\u0665', '\u2014'], // em dash
      ['\u2010\u0665', '\u2010'], // hyphen
      ['\ufe63\u0665', '\ufe63'], // small hyphen-minus
      ['\uff0d\u0665', '\uff0d'], // fullwidth hyphen-minus
      ['\u0665\u0609', '\u0609'], // Arabic per mille
      ['\u0665\u2030', '\u2030'], // per mille
      ['\u0663/\u0665', '/'], // Persian-style decimal slash
      ['\u00bd', '\u00bd'], // vulgar fraction
      ['5\u00b2', '\u00b2'], // superscript two
      ['\u0665\u06d4', '\u06d4'], // Arabic full stop (Urdu)
      ['0x10', 'x'],
      ['1e3', 'e'],
      ['Infinity', 'I'],
      ['NaN', 'N'],
      ['(50)', '('],
    ]
    for (const [text, char] of cases) {
      const r = parseNumber(text)
      const label = JSON.stringify(text)
      expect(r.status, label).toBe('invalid')
      expect(r.value, label).toBeNull()
      expect(r.canonical, label).toBeNull()
      expect(r.error, label).toEqual({ code: 'invalid-character', char })
      expect(r.input, label).toBe(text)
    }
  })

  test('NUM-45 blank input of every kind is empty (null), never zero and never an error', () => {
    const blanks = ['', ' ', '   ', '\t', '\n', '\r\n', NBSP, NNBSP, THIN, '\u3000', '\ufeff', RLM, LRM, ALM, `${RLM}${LRM}`, `${LRI}${PDI}`, `${RLE}${PDF}`, ` ${RLM} `, `${RLI} ${NBSP}${PDI}\n`]
    for (const text of blanks) {
      const r = parseNumber(text)
      const label = JSON.stringify(text)
      expect(r.status, label).toBe('empty')
      expect(r.value, label).toBeNull()
      expect(r.canonical, label).toBeNull()
      expect(r.error, label).toBeNull()
      expect(r.percent, label).toBe(false)
      expect(r.normalized, label).toBe('')
      expect(r.input, label).toBe(text)
    }
    expect(parseNumber(null).status).toBe('empty')
    expect(parseNumber(undefined).status).toBe('empty')
    // A mark with no number is not blank: it is a number that has no digits yet.
    for (const text of ['-', '+', MINUS_SIGN, '%', ARABIC_PERCENT, '.', ARABIC_DECIMAL, '-%', '- %', `${RLM}-${LRM}`, '..']) {
      expect(parseNumber(text).status, JSON.stringify(text)).toBe('invalid')
      expect(code(text), JSON.stringify(text)).toBe('no-digits')
    }
    // Separators with no digits: grouping characters alone are whitespace-like or the comma question, never zero.
    expect(parseNumber(ARABIC_THOUSANDS).value).toBeNull()
    expect(parseNumber(',').value).toBeNull()
    expect(parseNumber(ARABIC_COMMA).value).toBeNull()
    // Zero in every spelling is a value.
    for (const text of ['0', '00', '0.0', '.0', '0.', '-0', '0-', '+0', '\u0660', '\u06f0', `\u0660${ARABIC_DECIMAL}\u0660\u0660`, '0%', `0${NNBSP}000`]) {
      const r = parseNumber(text)
      expect(r.status, JSON.stringify(text)).toBe('valid')
      expect(r.value?.sign, JSON.stringify(text)).toBe(0)
      expect(r.value?.digits, JSON.stringify(text)).toBe('0')
    }
  })

  test('NUM-46 a group separator at the edge, doubled, or after the decimal mark is invalid-grouping for every grouping character', () => {
    for (const g of [ARABIC_THOUSANDS, NBSP, NNBSP, THIN, ' ']) {
      const label = `U+${g.charCodeAt(0).toString(16)}`
      expect(canon(`1${g}234${g}567`), label).toBe('1234567')
      expect(canon(`-12${g}345.5`), label).toBe('-12345.5')
      expect(code(`1${g}${g}234`), label).toBe('invalid-grouping')
      expect(code(`1234${g}567`), label).toBe('invalid-grouping')
      expect(code(`1${g}23`), label).toBe('invalid-grouping')
      expect(code(`1${g}2345`), label).toBe('invalid-grouping')
      expect(code(`1.234${g}567`), label).toBe('invalid-grouping')
      expect(code(`12${g}34${g}567`), label).toBe('invalid-grouping') // Indian 2-2-3 grouping is not guessed
      expect(code(`1${g}234${g}56`), label).toBe('invalid-grouping')
    }
    // Edges: outer whitespace-like separators are trimmed; «٬» is not whitespace and is reported.
    expect(code(`${ARABIC_THOUSANDS}234`)).toBe('invalid-grouping')
    expect(code(`1${ARABIC_THOUSANDS}`)).toBe('invalid-grouping')
    expect(code(`-${ARABIC_THOUSANDS}234`)).toBe('invalid-grouping')
    // A pinned group character obeys the same rule.
    expect(code('1,23', { groupSeparator: ',' })).toBe('invalid-grouping')
    expect(code(',234', { groupSeparator: ',' })).toBe('invalid-grouping')
    expect(code('1.23,5', { decimalSeparator: ',' })).toBe('invalid-grouping')
    expect(code('1,234.567,8', { groupSeparator: ',' })).toBe('invalid-grouping')
  })
})

describe('reviewer: direction symmetry, repetition, extremes', () => {
  test('NUM-47 seed 20261301: 600 numbers written the left-to-right way and the right-to-left way (sign and percent on the other side, wrapped in direction marks) are the same value', () => {
    const r = rng(20261301)
    const zeros = [0x30, 0x0660, 0x06f0]
    for (let i = 0; i < 600; i++) {
      const integer = String(int(r, 0, 9)) + digitString(r, int(r, 0, 11))
      const fraction = r() < 0.5 ? '' : digitString(r, int(r, 1, 6))
      const negative = r() < 0.5
      const percent = r() < 0.5
      const zero = pick(r, zeros)
      const body = Array.from(integer + (fraction ? pick(r, ['.', ARABIC_DECIMAL]) + fraction : ''), (ch) => (/[0-9]/.test(ch) ? String.fromCharCode(zero + Number(ch)) : ch)).join('')
      const minus = pick(r, ['-', MINUS_SIGN])
      const pct = pick(r, ['%', ARABIC_PERCENT])
      const ltr = (negative ? minus : '') + body + (percent ? pct : '')
      const rtl = (percent ? pct : '') + body + (negative ? minus : '')
      const wrap = pick(r, [
        (s: string) => s,
        (s: string) => RLM + s,
        (s: string) => s + LRM,
        (s: string) => LRI + s + PDI,
        (s: string) => RLI + s + PDI,
        (s: string) => RLE + s + PDF,
        (s: string) => ALM + s + ALM,
      ])
      const a = parseNumber(wrap(ltr))
      const b = parseNumber(wrap(rtl))
      // Naive model of the value.
      const isZero = /^0*$/.test(integer + fraction)
      const expected = `${negative && !isZero ? '-' : ''}${integer.replace(/^0+(?=\d)/, '')}${fraction ? '.' + fraction : ''}`
      const label = `${JSON.stringify(wrap(ltr))} / ${JSON.stringify(wrap(rtl))}`
      expect(a.status, label).toBe('valid')
      expect(a.canonical, label).toBe(expected)
      expect(b.canonical, label).toBe(expected)
      expect(b.value, label).toEqual(a.value)
      expect(a.percent, label).toBe(percent)
      expect(b.percent, label).toBe(percent)
    }
  })

  test('NUM-48 seed 20261302: for 500 random values parse and format are idempotent — canonical, normalized and every display form read back to the same value again and again', () => {
    const r = rng(20261302)
    for (let i = 0; i < 500; i++) {
      const text = `${r() < 0.4 ? '-' : ''}${String(int(r, 0, 9))}${digitString(r, int(r, 0, 13))}${r() < 0.5 ? '.' + digitString(r, int(r, 1, 9)) : ''}`
      const v = decimal(text)
      const once = parseNumber(toCanonical(v))
      expect(once.value, text).toEqual(v)
      expect(parseNumber(once.canonical).value, text).toEqual(v)
      expect(parseNumber(once.normalized).value, text).toEqual(v)
      expect(decimal(v), text).toBe(v) // a Decimal passes through untouched
      for (const numerals of NUMBER_NUMERALS) {
        const options = { numerals, groupSeparator: ',' as const, isolate: r() < 0.3 }
        const shown = formatNumber(v, options)
        const back = parseNumber(shown, { groupSeparator: ',' })
        expect(back.value, shown).toEqual(v)
        expect(formatNumber(back.value, options), shown).toBe(shown)
        // Display output never mixes digit systems and never carries an ASCII space.
        const systems = [/[0-9]/, /[\u0660-\u0669]/, /[\u06f0-\u06f9]/].filter((re) => re.test(shown)).length
        expect(systems, shown).toBe(1)
        expect(shown, shown).not.toContain(' ')
      }
      // Rounding twice is rounding once; a rounded value is never further than one unit from the original.
      const places = int(r, 0, 4)
      for (const mode of ROUNDING_MODES) {
        const rounded = roundDecimal(v, places, mode)
        expect(roundDecimal(rounded, places, mode), `${text} ${mode}`).toBe(rounded)
        const distance = subtractDecimal(rounded, v)
        const unit = decimal(`0.${'0'.repeat(Math.max(0, places - 1))}1`)
        if (places > 0) expect(compareDecimal(distance.sign < 0 ? subtractDecimal(0, distance) : distance, unit), `${text} ${mode}`).toBeLessThan(1)
        else expect(compareDecimal(distance.sign < 0 ? subtractDecimal(0, distance) : distance, 1), `${text} ${mode}`).toBeLessThan(1)
        expect(rounded.sign === 0 ? '0' : rounded.digits, `${text} ${mode}`).not.toMatch(/^0\d/)
      }
    }
  })

  test('NUM-49 extreme lengths are refused or read exactly, quickly, and never thrown', () => {
    const started = performance.now()
    const huge = parseNumber('9'.repeat(200_000))
    expect(huge.error).toEqual({ code: 'too-large', maxIntegerDigits: 15 })
    expect(parseNumber('0.' + '1'.repeat(200_000)).error).toEqual({ code: 'too-many-fraction-digits', maxFractionDigits: 20 })
    expect(parseNumber(RLM.repeat(100_000) + '5').canonical).toBe('5')
    expect(parseNumber(RLM.repeat(100_000) + '5').steps[0]).toEqual({ kind: 'bidi', count: 100_000 })
    expect(parseNumber(' '.repeat(100_000)).status).toBe('empty')
    expect(parseNumber('0'.repeat(50_000) + '7').canonical).toBe('7') // leading zeros are not integer digits
    expect(parseNumber('-'.repeat(50_000)).status).toBe('invalid')
    expect(parseNumber(','.repeat(50_000)).value).toBeNull()
    // The largest value the options allow survives a full round trip digit for digit.
    const digits = '9'.repeat(1000)
    const big = parseNumber(`${digits}.${digits}`, { maxIntegerDigits: 1000, maxFractionDigits: 1000 })
    expect(big.canonical).toBe(`${digits}.${digits}`)
    for (const numerals of NUMBER_NUMERALS) {
      const shown = formatNumber(big.value, { numerals })
      expect(parseNumber(shown, { maxIntegerDigits: 1000, maxFractionDigits: 1000, groupSeparator: ',' }).value).toEqual(big.value)
    }
    // Boundaries of the default limits: exactly at the limit is fine, one more digit is not.
    expect(canon('9'.repeat(15))).toBe('9'.repeat(15))
    expect(code('1' + '0'.repeat(15))).toBe('too-large')
    expect(canon('0.' + '1'.repeat(20))).toBe('0.' + '1'.repeat(20))
    expect(code('0.' + '1'.repeat(21))).toBe('too-many-fraction-digits')
    // Inclusive bounds, compared numerically whatever the scale.
    expect(canon('10.00', { min: 10, max: '10.0' })).toBe('10.00')
    expect(code('9.99999999999999999999', { min: 10 })).toBe('below-min')
    expect(code('10.00000000000000000001', { max: 10 })).toBe('above-max')
    expect(code('-0.00000000000000000001', { min: 0 })).toBe('below-min')
    expect(canon('-0.00', { min: 0 })).toBe('0.00')
    expect(performance.now() - started).toBeLessThan(5000)
  })

  test('NUM-50 toNumber and decimal(number) at the edges of a double', () => {
    expect(toNumber('9007199254740991')).toEqual({ value: 9007199254740991, lossy: false })
    expect(toNumber('9007199254740992')).toEqual({ value: 9007199254740992, lossy: false })
    expect(toNumber('9007199254740993').lossy).toBe(true)
    expect(toNumber('-9007199254740993').lossy).toBe(true)
    expect(toNumber('0.1')).toEqual({ value: 0.1, lossy: false })
    expect(toNumber('0.10000000000000001').lossy).toBe(true)
    expect(toNumber('1' + '0'.repeat(400))).toEqual({ value: Infinity, lossy: true })
    expect(toNumber('-1' + '0'.repeat(400))).toEqual({ value: -Infinity, lossy: true })
    expect(toNumber('0.' + '0'.repeat(400) + '1')).toEqual({ value: 0, lossy: true })
    expect(Object.is(toNumber('-0.00').value, 0)).toBe(true) // there is no negative zero
    expect(toNumber('1.50')).toEqual({ value: 1.5, lossy: false })
    // decimal(number) reads exponent notation exactly as printed, for both ends of the range.
    expect(toCanonical(decimal(1e21))).toBe('1' + '0'.repeat(21))
    expect(toCanonical(decimal(1.5e-7))).toBe('0.00000015')
    expect(toCanonical(decimal(-1e-7))).toBe('-0.0000001')
    expect(toCanonical(decimal(Number.MAX_VALUE))).toBe('17976931348623157' + '0'.repeat(292))
    expect(toCanonical(decimal(Number.MIN_VALUE))).toBe('0.' + '0'.repeat(323) + '5')
    expect(decimal(-0).sign).toBe(0)
    expect(toNumber(decimal(Number.MAX_VALUE))).toEqual({ value: Number.MAX_VALUE, lossy: false })
    for (const bad of [NaN, Infinity, -Infinity]) expect(usage(() => decimal(bad))).toBe('invalid-value')
    // Strings that look numeric to JavaScript but are not plain decimals are refused, not coerced.
    for (const bad of ['', ' ', ' 5', '5 ', '1e3', '0x10', '1,000', '\u0665', '5\u200f', '--5', '+-5', '.', '-', 'Infinity', '1_000']) {
      expect(usage(() => decimal(bad)), JSON.stringify(bad)).toBe('invalid-value')
    }
    // Rounding carries across every digit and never leaves a negative zero.
    expect(toCanonical(roundDecimal('9.995', 2, 'halfExpand'))).toBe('10.00')
    expect(toCanonical(roundDecimal('999.5', 0, 'halfEven'))).toBe('1000')
    for (const mode of ROUNDING_MODES) {
      const z = roundDecimal('-0.0001', 2, mode)
      if (z.digits === '0') expect(z.sign, mode).toBe(0)
      expect(formatNumber('-0.0001', { maxFractionDigits: 2, rounding: mode }), mode).toMatch(/^(0\.00|-0\.01)$/)
    }
  })
})

describe('reviewer: developer mistakes and messages', () => {
  test('NUM-51 a numerals name that exists on Object.prototype is an unknown numerals error, not garbage output', () => {
    for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__', '', 'ARAB', 'arab ']) {
      const numerals = name as NumberNumerals
      expect(usage(() => formatNumber(5, { numerals })), name).toBe('invalid-option')
      expect(usage(() => transliterateDigits('5', numerals)), name).toBe('invalid-option')
      expect(usage(() => describeNumberError({ code: 'too-large', maxIntegerDigits: 3 }, { numerals })), name).toBe('invalid-option')
    }
    for (const bad of [undefined, null, 5, {}] as unknown[]) {
      // `undefined` means "use the default"; everything else that is not a known name throws.
      const call = () => transliterateDigits('5', bad as NumberNumerals)
      expect(usage(call), String(bad)).toBe('invalid-option')
    }
    expect(formatNumber(5, { numerals: undefined })).toBe('5')
    try {
      formatNumber(5, { numerals: 'constructor' as NumberNumerals })
    } catch (e) {
      expect((e as NumberUsageError).fix).toContain('"latn", "arab" or "arabext"')
    }
  })

  test('NUM-52 a negative bound inside a message is isolated so its minus cannot move to the other side; a positive bound carries no invisible mark', () => {
    for (const numerals of NUMBER_NUMERALS) {
      for (const language of ['ar', 'en'] as const) {
        const below = describeNumberError(parseNumber('-5000', { min: '-1250.5' }).error!, { language, numerals })
        const shown = formatNumber('-1250.5', { numerals })
        expect(below.code).toBe('below-min')
        expect(below.fix, `${numerals} ${language}`).toContain(`${LRI}${shown}${PDI}`)
        // The isolate holds exactly the number: opening mark, minus first, closing mark right after the last digit.
        expect(below.fix.split(LRI).length, `${numerals} ${language}`).toBe(2)
        expect(below.fix.split(PDI).length, `${numerals} ${language}`).toBe(2)
        const above = describeNumberError(parseNumber('5000', { max: '1250.5' }).error!, { language, numerals })
        expect(above.fix, `${numerals} ${language}`).not.toMatch(/[\u2066-\u2069\u200e\u200f\u061c]/)
        expect(above.message, `${numerals} ${language}`).not.toMatch(/[\u2066-\u2069\u200e\u200f\u061c]/)
        // The number in the fix reads back to the bound (the isolate marks are stripped on input).
        const figure = below.fix.slice(below.fix.indexOf(LRI), below.fix.indexOf(PDI) + 1)
        expect(parseNumber(figure, { groupSeparator: ',' }).canonical, `${numerals} ${language}`).toBe('-1250.5')
      }
    }
    expect(describeNumberError({ code: 'below-min', bound: '0' }).fix).not.toContain(LRI)
  })

  test('NUM-53 options that contradict themselves throw with a code and a fix; user text with the same shape never throws', () => {
    expect(usage(() => parseNumber('5', { decimalSeparator: '.', groupSeparator: '.' }))).toBe('conflicting-separators')
    expect(usage(() => parseNumber('5', { decimalSeparator: ';' as ',' }))).toBe('invalid-option')
    expect(usage(() => parseNumber('5', { groupSeparator: ' ' as ',' }))).toBe('invalid-option')
    expect(usage(() => parseNumber('5', { maxFractionDigits: 1.5 }))).toBe('invalid-option')
    expect(usage(() => parseNumber('5', { maxIntegerDigits: -1 }))).toBe('invalid-option')
    expect(usage(() => parseNumber('5', { maxIntegerDigits: 1001 }))).toBe('invalid-option')
    expect(usage(() => parseNumber('5', { min: 'ten' }))).toBe('invalid-value')
    expect(usage(() => parseNumber('5', { max: NaN }))).toBe('invalid-value')
    expect(usage(() => formatNumber('1.005', { maxFractionDigits: 2 } as never))).toBe('rounding-required')
    expect(usage(() => formatNumber('1.005', { maxFractionDigits: 2, rounding: 'banker' as 'halfEven' }))).toBe('invalid-option')
    expect(usage(() => formatNumber('1.5', { minFractionDigits: 3, maxFractionDigits: 2, rounding: 'trunc' }))).toBe('invalid-option')
    expect(usage(() => formatNumber('\u0661\u0662'))).toBe('invalid-value')
    expect(usage(() => formatNumber('1,000'))).toBe('invalid-value')
    // Options are checked even when there is nothing to format or parse.
    expect(usage(() => formatNumber(null, { maxFractionDigits: 2 } as never))).toBe('rounding-required')
    expect(usage(() => parseNumber('', { decimalSeparator: ',', groupSeparator: ',' }))).toBe('conflicting-separators')
    // null and undefined bounds mean "no bound".
    expect(canon('5', { min: null, max: undefined })).toBe('5')
    // The same pair of pins said both ways is not a conflict.
    expect(canon('1.250,50', { decimalSeparator: ',', groupSeparator: '.' })).toBe('1250.50')
    expect(canon('1,250.50', { decimalSeparator: '.', groupSeparator: ',' })).toBe('1250.50')
  })
})
