/**
 * arabic.messages.v1 — adversarial tests added by the independent review: empty values, nested isolates with
 * `isolate: false`, hostile values at sentence level, mixed digit systems in counts, extreme lengths, the helpers
 * called with nothing to report. Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { parseAmount } from '../amount'
import { formatList } from '../list'
import { parsePhoneEG } from '../phone'
import { PluralError, counted } from '../plural'
import {
  MessageError,
  amountErrorMessage,
  builtinMessages,
  defineMessages,
  format,
  formatMessageParts,
  isolateValue,
  phoneErrorMessage,
  stripIsolates,
  type FormatOptions,
  type MessageParams,
} from './index'

const FSI = '\u2068'
const PDI = '\u2069'
const LRI = '\u2066'
const RLI = '\u2067'
const NBSP = '\u00a0'
const NNBSP = '\u202f'
const ISOLATE = /[\u2066-\u2069]/
const LOCALES = ['ar', 'en'] as const
const NUMERALS = ['latn', 'arab'] as const
const iso = (text: string) => `${FSI}${text}${PDI}`

/** Loose call for codes that are only strings here. */
const format_ = builtinMessages.format as (code: string, params?: MessageParams | null, options?: FormatOptions) => string
const parts_ = builtinMessages.parts as (code: string, params?: MessageParams | null, options?: FormatOptions) => ReturnType<typeof formatMessageParts>
/** One set of params that satisfies every built-in code. */
const ALL: MessageParams = { min: 3, max: 1234, region: 'AE', char: 'x', currency: 'KWD', bound: 150 }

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

function caught(run: () => unknown): MessageError {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(MessageError)
    return error as MessageError
  }
  throw new Error('expected a MessageError')
}

function balanced(text: string): boolean {
  let depth = 0
  for (const ch of text) {
    if (ch === LRI || ch === RLI || ch === FSI) depth++
    else if (ch === PDI && --depth < 0) return false
  }
  return depth === 0
}

const shop = defineMessages({
  'cart.added': { ar: 'أُضيف {product} إلى السلة.', en: '{product} was added to your cart.' },
  'cart.swap': { ar: 'استُبدل {old} بـ{new} في {count} من الطلبات.', en: 'Replaced {old} with {new} in {count} orders.' },
  'cart.count': {
    ar: { plural: 'count', zero: 'السلة فارغة.', one: 'في السلة منتج واحد.', two: 'في السلة منتجان.', few: 'في السلة {count} منتجات.', many: 'في السلة {count} منتجًا.', other: 'في السلة {count} منتج.' },
    en: { plural: 'count', one: 'Your cart has {count} item.', other: 'Your cart has {count} items.' },
  },
  'team.names': {
    ar: (p: { names: string[] }, t) => `الفريق: ${t.v(t.list(p.names))}، وفيه ${t.v(t.counted(p.names.length, { one: 'عضو واحد', two: 'عضوان', few: 'أعضاء', many: 'عضوًا', other: 'عضو' }))}.`,
    en: (p: { names: string[] }, t) => `Team: ${t.v(t.list(p.names))}, ${t.v(p.names.length)} in all.`,
  },
})

describe('messages review: a value that is not there', () => {
  test('MSG-26 an empty string where a count belongs is `missing-param`; as a text value it is inserted as nothing, with no empty isolate left behind', () => {
    for (const locale of LOCALES) {
      // The count of a plural message: an empty string is missing, not «not a number».
      const error = caught(() => format_('too-short', { min: '' }, { locale }))
      expect(error.code).toBe('missing-param')
      expect(error.message).toMatch(/chooses its form by \{min\}/)
      expect(error.messageAr).toMatch(/\{min\}/)
      expect(caught(() => shop.format('cart.count', { count: '' }, { locale })).message).toMatch(/chooses its form by \{count\}/)
    }
    // A text value typed by a person can be empty while they type. It is not refused (a field being cleared must
    // not throw in the middle of a render); the sentence then has a gap, which is the caller's to prevent.
    expect(format_('unsupported-region', { region: '' })).toBe('المنطقة  غير مدعومة في هذا الإصدار. المناطق المدعومة: مصر والسعودية.')
    expect(format_('min', { min: '' })).toBe('القيمة أقل من الحد الأدنى. أقل قيمة مقبولة .')
    expect(format_('min', { min: '' })).not.toMatch(ISOLATE)
    expect(parts_('min', { min: '' })).toEqual([{ type: 'text', value: 'القيمة أقل من الحد الأدنى. أقل قيمة مقبولة .' }])
    // A space is a value: it is what «" " is not a digit» has to show, isolated like any other.
    expect(format_('amount.invalid-character', { char: ' ' })).toBe(`«${iso(' ')}» ليس رقمًا ولا فاصلة مدعومة. اكتب المبلغ بالأرقام فقط؛ العملة محددة بجانب الحقل.`)
    expect(format_('min', { min: 0 }, { isolate: false })).toBe('القيمة أقل من الحد الأدنى. أقل قيمة مقبولة 0.')
    expect(format_('min', { min: '0' }, { isolate: false })).toBe('القيمة أقل من الحد الأدنى. أقل قيمة مقبولة 0.')
  })

  test('MSG-27 null and undefined are `missing-param`; a value of the wrong kind is `invalid-param`; text where a count belongs is the plural module’s `invalid-number`', () => {
    for (const nothing of [null, undefined]) {
      expect(caught(() => format_('min', { min: nothing as never })).code, String(nothing)).toBe('missing-param')
      expect(caught(() => format_('too-short', { min: nothing as never })).code, String(nothing)).toBe('missing-param')
      expect(caught(() => shop.format('cart.swap', { old: 'a', new: nothing as never, count: 1 })).message).toMatch(/\{new\}/)
    }
    expect(caught(() => format_('min')).code).toBe('missing-param')
    expect(caught(() => format_('min', null)).code).toBe('missing-param')
    expect(caught(() => format_('min', {})).code).toBe('missing-param')
    for (const wrong of [true, false, 5n, Symbol('x'), {}, [], [3], new Date(0), () => 3, NaN, Infinity, -Infinity]) {
      const error = caught(() => format_('min', { min: wrong as never }))
      expect(error.code, String(wrong)).toBe('invalid-param')
      expect(error.fix).toMatch(/pass the result as a string/)
    }
    for (const wrong of [true, 5n, {}, [], null]) expect(caught(() => format_('too-short', { min: wrong as never })).code, String(wrong)).toMatch(/^(missing|invalid)-param$/)
    for (const wrong of [NaN, Infinity]) expect(caught(() => format_('too-short', { min: wrong })).code, String(wrong)).toBe('invalid-param')
    for (const text of ['كثير', '1,000', '١٬٠٠٠', '3 أحرف', '1e3', ' ']) {
      let error: unknown
      try {
        format_('too-short', { min: text })
      } catch (thrown) {
        error = thrown
      }
      expect(error, text).toBeInstanceOf(PluralError)
      expect((error as PluralError).code, text).toBe('invalid-number')
      expect((error as PluralError).fix, text).toMatch(/at most one decimal separator/)
    }
  })

  test('MSG-28 the helpers called with nothing to report (error: null of a valid parse, no options) answer with a typed error and the fix', () => {
    const valid = parseAmount('12.50', { currency: 'EGP' })
    expect(valid.error).toBeNull()
    for (const nothing of [null, undefined, 5, true]) {
      const amount = caught(() => amountErrorMessage(nothing as never, { currency: 'EGP' }))
      expect(amount.code, String(nothing)).toBe('invalid-param')
      expect(amount.fix).toMatch(/parseAmount\(\) returns error: null/)
      expect(amount.messageAr).toMatch(/amountErrorMessage\(\)/)
      const phone = caught(() => phoneErrorMessage(nothing as never))
      expect(phone.code, String(nothing)).toBe('invalid-param')
      expect(phone.fix).toMatch(/parsePhoneEG\(\) returns error: null/)
    }
    expect(caught(() => amountErrorMessage(valid.error as never, { currency: 'EGP' })).code).toBe('invalid-param')
    expect(caught(() => phoneErrorMessage(parsePhoneEG('01012345678').error as never)).code).toBe('invalid-param')
    // No options at all: codes that need no currency still work, codes that need one say so.
    expect(amountErrorMessage({ code: 'no-digits' }, undefined as never)).toBe('أدخل رقمًا.')
    expect(caught(() => amountErrorMessage({ code: 'too-many-fraction-digits' }, undefined as never)).message).toMatch(/currency: undefined is not a supported currency/)
    expect(caught(() => amountErrorMessage({ code: 'below-min', bound: 100 }, { currency: 'USD' as never })).fix).toMatch(/EGP, SAR, KWD/)
    expect(caught(() => amountErrorMessage({ code: 'nope' as never }, { currency: 'EGP' })).code).toBe('unknown-message')
    expect(caught(() => phoneErrorMessage('nope' as never)).code).toBe('unknown-message')
    expect(caught(() => phoneErrorMessage({ code: 'invalid-character' })).code).toBe('missing-param')
    expect(phoneErrorMessage('required', null as never)).toBe('أدخل رقم المحمول.')
  })
})

describe('messages review: isolation', () => {
  test('MSG-29 `isolate: false` leaves no isolate control at all, also when a value is itself a list or a counted phrase that carries its own', () => {
    const names = ['أحمد', 'Sara', '٠١٠']
    const text = shop.format('team.names', { names }, { isolate: false })
    expect(text).toBe('الفريق: أحمد وSara و٠١٠، وفيه 3 أعضاء.')
    expect(text).not.toMatch(ISOLATE)
    expect(shop.format('team.names', { names }, { locale: 'en', isolate: false })).toBe('Team: أحمد, Sara, and ٠١٠, 3 in all.')
    // The output of another formatter passed as a plain string param.
    const list = formatList(names)
    const phrase = counted(11, { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' })
    expect(list).toMatch(ISOLATE)
    expect(shop.format('cart.added', { product: list }, { isolate: false })).toBe('أُضيف أحمد وSara و٠١٠ إلى السلة.')
    expect(shop.format('cart.added', { product: `${list} (${phrase})` }, { isolate: false })).toBe('أُضيف أحمد وSara و٠١٠ (11 يومًا) إلى السلة.')
    // With isolation on, the nested value is one value whose own isolates are kept inside it.
    const isolated = shop.format('cart.added', { product: `${list} (${phrase})` })
    expect(isolated).toBe(`أُضيف ${iso(`${list} (${phrase})`)} إلى السلة.`)
    expect(shop.parts('cart.added', { product: `${list} (${phrase})` })[1]).toEqual({ type: 'value', value: `${list} (${phrase})`, dir: 'auto' })
    expect(stripIsolates(isolated)).toBe(shop.format('cart.added', { product: `${list} (${phrase})` }, { isolate: false }))
  })

  test('MSG-30 every built-in message × locale × numerals: `isolate: false` equals the default with its isolates removed, the same call twice gives the same text, and parts rebuild it', () => {
    let checked = 0
    for (const code of builtinMessages.codes) {
      for (const locale of LOCALES) {
        for (const numerals of NUMERALS) {
          const label = `${code} ${locale} ${numerals}`
          const text = format_(code, ALL, { locale, numerals })
          expect(format_(code, ALL, { locale, numerals }), label).toBe(text)
          expect(balanced(text), label).toBe(true)
          const bare = format_(code, ALL, { locale, numerals, isolate: false })
          expect(bare, label).toBe(stripIsolates(text))
          expect(bare, label).not.toMatch(ISOLATE)
          const parts = parts_(code, ALL, { locale, numerals })
          expect(parts.map((part) => (part.type === 'value' ? iso(part.value) : part.value)).join(''), label).toBe(text)
          for (const part of parts) if (part.type === 'text') expect(part.value, label).not.toMatch(ISOLATE)
          // No ASCII space between two digits anywhere, and no Latin digit in an Arabic-Indic sentence outside a value.
          expect(bare, label).not.toMatch(/[0-9٠-٩۰-۹] [0-9٠-٩۰-۹]/)
          if (numerals === 'arab') for (const part of parts) if (part.type === 'text') expect(part.value, label).not.toMatch(/[0-9]/)
          checked++
        }
      }
    }
    expect(checked).toBe(builtinMessages.codes.length * 4)
    expect(checked).toBe(120)
  })

  test('MSG-31 direction symmetry: for every string message the same values are isolated, in the same number, in Arabic and in English', () => {
    for (const code of builtinMessages.codes) {
      for (const numerals of NUMERALS) {
        const ar = parts_(code, ALL, { locale: 'ar', numerals }).filter((part) => part.type === 'value')
        const en = parts_(code, ALL, { locale: 'en', numerals }).filter((part) => part.type === 'value')
        // The amount messages write the amount their own way per language (symbol in Arabic, ISO code in English).
        if (code.startsWith('amount.')) continue
        // The sample counts are 3 and 1234, which carry a numeral in both languages (Arabic 1 and 2 are words).
        expect(ar, `${code} ${numerals}`).toEqual(en)
      }
    }
    // A Latin value in an Arabic sentence and an Arabic value in an English one are both one FSI…PDI, `dir: auto`.
    expect(shop.parts('cart.added', { product: 'MacBook' })[1]).toEqual({ type: 'value', value: 'MacBook', dir: 'auto' })
    expect(shop.parts('cart.added', { product: 'قهوة' }, { locale: 'en' })[0]).toEqual({ type: 'value', value: 'قهوة', dir: 'auto' })
    // A value at the very start or end of the sentence is isolated like one in the middle.
    expect(shop.format('cart.added', { product: 'قهوة' }, { locale: 'en' }).startsWith(`${FSI}قهوة${PDI} was`)).toBe(true)
  })

  test('MSG-32 seed 8086: for 800 random hostile values (stray isolates, overrides, marks) the sentence stays balanced, has exactly its three values, and its own words are untouched', () => {
    const random = mulberry32(8086)
    const alphabet = ['a', 'Z', 'ب', 'ة', 'ً', 'ـ', '1', '٢', '۳', ' ', '-', '{', '}', '$', LRI, RLI, FSI, PDI, PDI, '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u200e', '\u200f', '\u061c']
    const pick = () => {
      let out = 'س'
      for (let c = Math.floor(random() * 9); c >= 0; c--) out += alphabet[Math.floor(random() * alphabet.length)]
      return out
    }
    for (let i = 0; i < 800; i++) {
      const params = { old: pick(), new: pick(), count: Math.floor(random() * 2_000_000) }
      for (const locale of LOCALES) {
        const label = `${locale} ${JSON.stringify(params)}`
        const text = shop.format('cart.swap', params, { locale, numerals: 'arab' })
        expect(balanced(text), label).toBe(true)
        const parts = shop.parts('cart.swap', params, { locale, numerals: 'arab' })
        expect(parts.filter((part) => part.type === 'value').length, label).toBe(3)
        expect(parts.filter((part) => part.type === 'text').map((part) => part.value), label).toEqual(
          locale === 'ar' ? ['استُبدل ', ' بـ', ' في ', ' من الطلبات.'] : ['Replaced ', ' with ', ' in ', ' orders.'],
        )
        // Each value part is the value made safe: the same visible characters, and nothing in it can close the wrapper.
        const [oldPart, newPart, countPart] = parts.filter((part) => part.type === 'value')
        expect(stripIsolates(oldPart?.value ?? ''), label).toBe(stripIsolates(params.old).replace(/([0-9٠-٩۰-۹]) (?=[0-9٠-٩۰-۹])/g, `$1${NBSP}`))
        expect(stripIsolates(newPart?.value ?? ''), label).toBe(stripIsolates(params.new).replace(/([0-9٠-٩۰-۹]) (?=[0-9٠-٩۰-۹])/g, `$1${NBSP}`))
        expect(balanced(oldPart?.value ?? ''), label).toBe(true)
        expect(countPart?.value, label).toMatch(/^[٠-٩\u202f]+$/)
        // Formatting the already-formatted value again changes nothing (idempotent).
        expect(shop.format('cart.swap', { ...params, old: isolateValue(params.old) }, { locale, numerals: 'arab' }), label).toBe(text)
      }
    }
  })

  test('MSG-33 a value that looks like a placeholder or a replacement pattern is inserted as text and never expanded again', () => {
    expect(shop.format('cart.swap', { old: '{new}', new: '{old}', count: 5 }, { isolate: false })).toBe('استُبدل {new} بـ{old} في 5 من الطلبات.')
    expect(shop.format('cart.swap', { old: '$&', new: '$1 $$ $`', count: '{count}' }, { isolate: false })).toBe('استُبدل $& بـ$1 $$ $` في {count} من الطلبات.')
    expect(shop.format('cart.added', { product: '{product}{product}' })).toBe(`أُضيف ${iso('{product}{product}')} إلى السلة.`)
    // Names that live on Object.prototype are not values.
    const proto = defineMessages({ p: { ar: 'قيمة {constructor} ثم {toString}.', en: 'Value {constructor} then {toString}.' } })
    expect(caught(() => proto.format('p', {} as never)).code).toMatch(/^(missing|invalid)-param$/)
    expect(proto.format('p', { constructor: 'أ', toString: 'ب' } as never, { isolate: false })).toBe('قيمة أ ثم ب.')
    for (const code of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '']) {
      expect(builtinMessages.has(code), code).toBe(false)
      expect(caught(() => format_(code)).code, code).toBe('unknown-message')
    }
  })

  test('MSG-34 surrogate pairs, a lone surrogate, tashkeel, tatweel and a ZWJ sequence are inserted code unit for code unit', () => {
    for (const value of ['😀', '👨‍👩‍👧', '🇸🇦', '\ud83d', '\ude00x', 'مُحَمَّدٌ', 'عـــلي', 'c\u0301', 'لا إله', 'ﷺ', '\ufeff', 'a\u0000b']) {
      for (const locale of LOCALES) {
        const parts = shop.parts('cart.added', { product: value }, { locale })
        expect(parts.find((part) => part.type === 'value')?.value, JSON.stringify(value)).toBe(value)
        expect(shop.format('cart.added', { product: value }, { locale }), JSON.stringify(value)).toContain(iso(value))
      }
    }
  })
})

describe('messages review: numbers and sizes', () => {
  test('MSG-35 a count in Arabic-Indic, Extended, Latin or mixed digits picks the same sentence and is written in the requested numerals only', () => {
    const eleven = [11, '11', '١١', '۱۱', '1١', '۱1', '\u200f١١\u200f', '011', '+11']
    for (const count of eleven) {
      expect(format_('too-short', { min: count }, { isolate: false }), String(count)).toBe('النص أقصر من المطلوب. أقل طول مقبول 11 حرفًا.')
      expect(format_('too-short', { min: count }, { numerals: 'arab', isolate: false }), String(count)).toBe('النص أقصر من المطلوب. أقل طول مقبول ١١ حرفًا.')
      expect(format_('too-short', { min: count }, { locale: 'en', isolate: false }), String(count)).toBe('This text is too short. Use at least 11 characters.')
    }
    // 1 and 2 are words in Arabic; 101 and 102 are not; 103 is the plural again.
    const ar = (min: number | string) => format_('too-long', { max: min }, { numerals: 'arab', isolate: false }).replace('النص أطول من المسموح. أقصى طول مقبول ', '')
    expect(['١', '۲', 3, 10, 11, 99, 100, '١٠١', 102, 103, 111, 1000, 2003].map(ar)).toEqual([
      'حرف واحد.',
      'حرفان.',
      '٣ أحرف.',
      '١٠ أحرف.',
      '١١ حرفًا.',
      '٩٩ حرفًا.',
      '١٠٠ حرف.',
      '١٠١ حرف.',
      '١٠٢ حرف.',
      '١٠٣ أحرف.',
      '١١١ حرفًا.',
      `١${NNBSP}٠٠٠ حرف.`,
      `٢${NNBSP}٠٠٣ أحرف.`,
    ])
    // English: only the integer 1 written without a fraction is singular.
    const en = (min: number | string) => format_('too-short', { min }, { locale: 'en', isolate: false }).replace('This text is too short. Use at least ', '')
    expect([0, 1, '١', '1.0', 2, 21, 101].map(en)).toEqual(['0 characters.', '1 character.', '1 character.', '1.0 characters.', '2 characters.', '21 characters.', '101 characters.'])
  })

  test('MSG-36 negative and fractional numbers keep their sign and digits inside one isolate, grouped without an ASCII space', () => {
    expect(format_('min', { min: -1234.5 })).toBe(`القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ${iso('-1,234.5')}.`)
    expect(format_('min', { min: -1234.5 }, { numerals: 'arab' })).toBe(`القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ${iso(`-١${NNBSP}٢٣٤٫٥`)}.`)
    expect(format_('max', { max: 0.000001 }, { numerals: 'arab', isolate: false })).toBe('القيمة أعلى من الحد الأقصى. أعلى قيمة مقبولة ٠٫٠٠٠٠٠١.')
    expect(format_('max', { max: 1e21 }, { locale: 'en', isolate: false })).toBe('This value is too high. The highest value accepted is 1,000,000,000,000,000,000,000.')
    expect(format_('max', { max: -0 }, { isolate: false })).toBe('القيمة أعلى من الحد الأقصى. أعلى قيمة مقبولة 0.')
    // Text is not a number: its digits and its spaces between digit groups are the caller's, made order-safe only.
    expect(format_('min', { min: '١٢ ٣٤٥ ٦٧٨' })).toBe(`القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ${iso(`١٢${NBSP}٣٤٥${NBSP}٦٧٨`)}.`)
    expect(format_('date-before-min', { min: '2026-12-23' }, { numerals: 'arab', isolate: false })).toBe('التاريخ قبل أول موعد مسموح. أول تاريخ مقبول 2026-12-23.')
  })

  test('MSG-37 a 200000-character value and a 3000-digit count are formatted whole and quickly (under 500 ms together)', () => {
    const start = performance.now()
    const long = 'منتج '.repeat(40000).trim()
    const text = shop.format('cart.added', { product: long })
    expect(text).toBe(`أُضيف ${iso(long)} إلى السلة.`)
    const digits = `${'9'.repeat(2998)}11`
    const counted_ = shop.format('cart.count', { count: digits }, { numerals: 'arab', isolate: false })
    expect(counted_.startsWith('في السلة ٩')).toBe(true)
    expect(counted_.endsWith('١١ منتجًا.')).toBe(true)
    expect(counted_.replace(/[^٠-٩]/g, '').length).toBe(3000)
    expect(shop.format('cart.count', { count: `${'9'.repeat(2998)}03` }, { isolate: false }).endsWith(' منتجات.')).toBe(true)
    expect(performance.now() - start).toBeLessThan(500)
  })

  test('MSG-38 real parser errors with Arabic-Indic, Extended and mixed input become sentences that quote the rejected character exactly', () => {
    const amount = (input: string) => parseAmount(input, { currency: 'SAR' })
    const bad = amount('١٢٣ـ٤')
    expect(bad.status).toBe('invalid')
    expect(amountErrorMessage(bad.error as NonNullable<typeof bad.error>, { currency: 'SAR' })).toBe(`«${iso('ـ')}» ليس رقمًا ولا فاصلة مدعومة. اكتب المبلغ بالأرقام فقط؛ العملة محددة بجانب الحقل.`)
    const fractions = amount('۱۲٫۳۴۵')
    expect(fractions.status).toBe('invalid')
    expect(amountErrorMessage(fractions.error as NonNullable<typeof fractions.error>, { currency: 'SAR', numerals: 'arab' })).toBe('يقبل الريال السعودي رقمين بعد الفاصلة كحد أقصى. لم نقرّب المبلغ حتى لا تتغير قيمته.')
    const phone = parsePhoneEG('٠١٠١٢٣٤x٦٧٨')
    expect(phone.status).toBe('invalid')
    expect(phoneErrorMessage(phone.error as NonNullable<typeof phone.error>, { locale: 'en' })).toBe(`“${iso('x')}” is not a digit. Enter the mobile number in digits only.`)
    const short = parsePhoneEG('۰۱۰۱۲۳')
    expect(phoneErrorMessage(short.error as NonNullable<typeof short.error>, { numerals: 'arab', isolate: false })).toBe(`الرقم أقصر من رقم المحمول المصري (١١ رقمًا، مثل ٠١٠${NBSP}١٢٣٤${NBSP}٥٦٧٨).`)
  })
})
