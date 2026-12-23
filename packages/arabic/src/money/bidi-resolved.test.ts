/**
 * @hayzo/arabic/money — formatMoney output run through a bidi resolver.
 *
 * The first suite asserts bidi safety structurally (which characters are written and where). Here the output is
 * put through the UAX #9 implementation of this package (../bidi, `visualOrder`) in a right-to-left and in a
 * left-to-right paragraph, alone and inside sentences, and the drawn order is checked: the digits of the amount
 * stay in order, the number is one unbroken piece, the sign sits next to it, a Latin code reads left to right.
 *
 * This is still a unit test under Node: it shows what the algorithm resolves, not what a browser or a font draws.
 * The file is kept on its own because it is the only test of this module that depends on another module.
 */
import { describe, expect, test } from 'vitest'
import { visualOrder } from '../bidi'
import { formatMoney, money, type FormatMoneyOptions } from './index'

const CONTROLS = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g
const strip = (text: string): string => text.replace(CONTROLS, '')
const DIGIT = '[0-9\\u0660-\\u0669]'
const NUMBER = new RegExp(`${DIGIT}(?:[0-9\\u0660-\\u0669,.\\u066b\\u066c\\u202f]*${DIGIT})?`)
const digitsOf = (text: string): string => text.replace(/[^0-9\u0660-\u0669]/g, '')

/** The text as drawn from the left edge to the right edge, without the invisible controls. */
const drawn = (text: string, direction: 'rtl' | 'ltr'): string => strip(visualOrder(text, direction))

const CONTEXTS: [string, (amount: string) => string][] = [
  ['alone', (amount) => amount],
  ['after Arabic', (amount) => `الإجمالي ${amount}`],
  ['between Arabic', (amount) => `الإجمالي ${amount} فقط`],
  ['after Arabic and a colon', (amount) => `المبلغ: ${amount}`],
  ['after Latin', (amount) => `Total ${amount}`],
  ['between Latin', (amount) => `Total ${amount} due`],
  ['after another number', (amount) => `رقم 15 ${amount}`],
  ['before another number', (amount) => `${amount} 2026`],
]

interface Finding {
  digitsInOrder: boolean
  numberUnbroken: boolean
  signLeft: boolean
  signRight: boolean
  hasSign: boolean
  codeIntact: boolean
}

function examine(amount: string, logical: string, direction: 'rtl' | 'ltr', currencyCode: string): Finding {
  const visual = drawn(logical, direction)
  const plain = strip(amount)
  const number = NUMBER.exec(plain)?.[0] ?? ''
  const sign = plain.includes('-') ? '-' : plain.includes('+') ? '+' : ''
  return {
    digitsInOrder: digitsOf(visual).includes(digitsOf(amount)),
    numberUnbroken: number !== '' && visual.includes(number),
    hasSign: sign !== '',
    signLeft: sign !== '' && visual.includes(sign + number),
    signRight: sign !== '' && visual.includes(number + sign),
    codeIntact: !plain.includes(currencyCode) || visual.includes(currencyCode),
  }
}

describe('formatMoney through the UAX #9 resolver', () => {
  test('MNY-93 control: the resolver does reorder Arabic-Indic groups joined by an ASCII space, and does not when they are joined by U+202F', () => {
    // The defect the module is built to avoid, reproduced with the resolver used below: it has teeth.
    expect(drawn('١ ٢٣٤ ٥٦٧', 'rtl')).toBe('٥٦٧ ٢٣٤ ١')
    expect(drawn('١\u202f٢٣٤\u202f٥٦٧', 'rtl')).toBe('١\u202f٢٣٤\u202f٥٦٧')
    expect(drawn('١\u202f٢٣٤\u202f٥٦٧', 'ltr')).toBe('١\u202f٢٣٤\u202f٥٦٧')
    // And a bare minus before Latin digits does move to the right of the number in a right-to-left paragraph.
    expect(drawn('-1,234.50', 'rtl')).toBe('1,234.50-')
    expect(drawn('\u200e-1,234.50', 'rtl')).toBe('-1,234.50')
  })

  test('MNY-94 default form, Arabic locales, 3072 amounts alone in a line: digits in order, number unbroken, sign beside it (left of Latin digits, right of Arabic-Indic), code intact, in both paragraph directions', () => {
    let cases = 0
    for (const currency of ['EGP', 'SAR', 'USD', 'KWD', 'DJF', 'EUR'] as const) {
      for (const minor of [123456789, -123456789, 5, -5]) {
        for (const locale of ['ar-EG', 'ar-SA'] as const) {
          for (const numerals of ['latn', 'arab'] as const) {
            for (const symbol of ['symbol', 'code', 'name', 'none'] as const) {
              for (const accounting of [false, true]) {
                for (const signDisplay of ['auto', 'always'] as const) {
                  for (const direction of ['rtl', 'ltr'] as const) {
                    const options: FormatMoneyOptions = { locale, numerals, symbol, accounting, signDisplay }
                    const amount = formatMoney(money(minor, currency), options)
                    const label = `${currency} ${minor} ${JSON.stringify(options)} ${direction}`
                    const found = examine(amount, amount, direction, currency)
                    expect(found.digitsInOrder, label).toBe(true)
                    expect(found.numberUnbroken, label).toBe(true)
                    expect(found.codeIntact, label).toBe(true)
                    if (found.hasSign) {
                      // Latin digits: the sign is drawn on the left of the number. Arabic-Indic digits: on its right,
                      // where a right-to-left reader meets it first. Either way it touches the number.
                      expect(numerals === 'latn' ? found.signLeft : found.signRight, label).toBe(true)
                    }
                    cases++
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(cases).toBe(3072)
  })

  test('MNY-95 isolate: true keeps the amount whole inside Arabic and Latin sentences, for every locale and both forms, in both paragraph directions', () => {
    let cases = 0
    for (const currency of ['EGP', 'SAR', 'USD', 'KWD'] as const) {
      for (const minor of [123456789, -5]) {
        for (const locale of ['ar-EG', 'ar-SA', 'en-US'] as const) {
          for (const numerals of ['latn', 'arab'] as const) {
            for (const symbol of ['symbol', 'code', 'none'] as const) {
              for (const form of ['hayzo', 'cldr'] as const) {
                const amount = formatMoney(money(minor, currency), { locale, numerals, symbol, form, isolate: true })
                // What the isolated amount looks like on its own, in its own direction.
                const own = drawn(amount, locale === 'en-US' ? 'ltr' : 'rtl')
                for (const [name, sentence] of CONTEXTS) {
                  for (const direction of ['rtl', 'ltr'] as const) {
                    const label = `${currency} ${minor} ${locale} ${numerals} ${symbol} ${form} / ${name} / ${direction}`
                    const visual = drawn(sentence(amount), direction)
                    // An isolate is laid out by itself: the sentence around it never changes how it is drawn.
                    expect(visual.includes(own), label).toBe(true)
                    const found = examine(amount, sentence(amount), direction, currency)
                    expect(found.digitsInOrder, label).toBe(true)
                    expect(found.numberUnbroken, label).toBe(true)
                    expect(found.codeIntact, label).toBe(true)
                    cases++
                  }
                }
              }
            }
          }
        }
      }
    }
    expect(cases).toBe(4608)
  })

  test('MNY-96 known limit, pinned: en-US output carries no marks, so in a right-to-left paragraph its sign moves to the far side unless isolate is set', () => {
    const plain = formatMoney(money(-123450, 'SAR'), { locale: 'en-US' })
    expect(plain).toBe('-SAR\u00a01,234.50')
    expect(drawn(plain, 'ltr')).toBe('-SAR\u00a01,234.50')
    expect(drawn(plain, 'rtl')).toBe('SAR\u00a01,234.50-')
    const isolated = formatMoney(money(-123450, 'SAR'), { locale: 'en-US', isolate: true })
    expect(drawn(isolated, 'rtl')).toBe('-SAR\u00a01,234.50')
    expect(drawn(`الرصيد ${isolated}`, 'rtl')).toBe('-SAR\u00a01,234.50 ديصرلا')
    // The Arabic locales do not have this limit: their sign is anchored without isolate.
    expect(drawn(formatMoney(money(-123450, 'SAR')), 'rtl')).toBe('س.ر\u00a0-1,234.50')
    expect(drawn(formatMoney(money(-123450, 'SAR')), 'ltr')).toBe('-1,234.50\u00a0س.ر')
    expect(drawn(formatMoney(money(-123450, 'SAR'), { numerals: 'arab' }), 'rtl')).toBe('س.ر\u00a0١\u202f٢٣٤\u066b٥٠-')
    expect(drawn(formatMoney(money(-123450, 'SAR'), { numerals: 'arab' }), 'ltr')).toBe('س.ر\u00a0١\u202f٢٣٤\u066b٥٠-')
  })
})
