/**
 * arabic.messages.v1 — the catalogue over every message × locale × numerals, the engine (placeholders, plural
 * forms, isolation, typed errors) and the wording rules that can be checked mechanically. Unit-verified only.
 */
import { describe, expect, test } from 'vitest'
import { format as formatFromPackage } from '@hayzo/arabic/messages'
import { CURRENCIES, formatAmount, parseAmount, type AmountError, type AmountErrorCode, type CurrencyCode } from '../amount'
import { numericSpaces, toDisplayDigits, type DisplayNumerals } from '../digits'
import { parsePhoneEG, type PhoneErrorCode } from '../phone'
import { PluralError } from '../plural'
import {
  MessageError,
  amountErrorMessage,
  builtinMessages,
  defineMessages,
  format,
  formatMessage,
  formatMessageParts,
  isolateValue,
  phoneErrorMessage,
  stripIsolates,
  type MessageCode,
  type MessageLocale,
  type MessageParams,
} from './index'

const LRI = '\u2066'
const RLI = '\u2067'
const FSI = '\u2068'
const PDI = '\u2069'
const RLO = '\u202e'
const NBSP = '\u00a0'
const NNBSP = '\u202f'
const iso = (text: string) => FSI + text + PDI

const LOCALES: MessageLocale[] = ['ar', 'en']
const NUMERALS: DisplayNumerals[] = ['latn', 'arab']
const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[]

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

/**
 * Sample params for every code, several per code where the sentence changes with the value. String values are
 * chosen to be hostile to a sentence: Latin inside Arabic, Arabic inside English, digits with spaces.
 */
const SAMPLES: Record<MessageCode, MessageParams[]> = {
  required: [{}],
  'too-short': [0, 1, 2, 3, 10, 11, 99, 100, 101, 2500].map((min) => ({ min })),
  'too-long': [0, 1, 2, 3, 10, 11, 99, 100, 101, 2500].map((max) => ({ max })),
  min: [{ min: 5 }, { min: 1234567 }, { min: -40 }, { min: 0.75 }, { min: '18 سنة' }],
  max: [{ max: 5 }, { max: 1234567 }, { max: 12.5 }, { max: 'XL' }],
  pattern: [{}],
  'invalid-number': [{}],
  'invalid-date': [{}],
  'date-before-min': [{ min: '2026-01-01' }, { min: '١ يناير ٢٠٢٦' }, { min: '1 Rajab 1448 AH' }],
  'date-after-max': [{ max: '2027-12-31' }, { max: '٣١ ديسمبر ٢٠٢٧' }],
  'invalid-phone': [{}],
  'invalid-iban': [{}],
  'unsupported-region': [{ region: 'AE' }, { region: 'الإمارات' }],
  'amount.required': [{}],
  'amount.invalid-character': [{ char: 'x' }, { char: 'ج' }, { char: '$' }],
  'amount.ambiguous-comma': [{ char: ',' }, { char: '،' }],
  'amount.multiple-decimal': [{}],
  'amount.invalid-grouping': [{}],
  'amount.negative-not-allowed': [{}],
  'amount.sign-position': [{}],
  'amount.too-many-fraction-digits': CURRENCY_CODES.map((currency) => ({ currency })),
  'amount.too-large': [{}],
  'amount.no-digits': [{}],
  'amount.below-min': CURRENCY_CODES.flatMap((currency) => [100, 123456789].map((bound) => ({ currency, bound }))),
  'amount.above-max': CURRENCY_CODES.flatMap((currency) => [5_000_000, 999].map((bound) => ({ currency, bound }))),
  'phone.required': [{}],
  'phone.invalid-character': [{ char: 'x' }, { char: 'س' }],
  'phone.too-short': [{}],
  'phone.too-long': [{}],
  'phone.invalid-prefix': [{}],
}

const format_ = builtinMessages.format as (code: string, params?: MessageParams | null, options?: { locale?: string; numerals?: DisplayNumerals; isolate?: boolean }) => string
const parts_ = builtinMessages.parts as (code: string, params?: MessageParams | null, options?: { locale?: string; numerals?: DisplayNumerals }) => { type: string; value: string }[]

/** Every message × sample × locale × numerals. */
function matrix(): { code: MessageCode; params: MessageParams; locale: MessageLocale; numerals: DisplayNumerals; text: string; label: string }[] {
  const out = []
  for (const code of builtinMessages.codes) {
    for (const params of SAMPLES[code]) {
      for (const locale of LOCALES) {
        for (const numerals of NUMERALS) {
          const text = format_(code, params, { locale, numerals })
          out.push({ code, params, locale, numerals, text, label: `${code} ${locale} ${numerals} ${JSON.stringify(params)}: ${text}` })
        }
      }
    }
  }
  return out
}

/** The sentence without what was inserted into it: everything inside a top-level isolate removed. */
function sentenceOnly(text: string): string {
  let depth = 0
  let out = ''
  for (const ch of text) {
    if (ch === LRI || ch === RLI || ch === FSI) depth++
    else if (ch === PDI) depth--
    else if (depth === 0) out += ch
  }
  return out
}

// ── Verbatim copy of the Arabic catalogue this module replaces (src/content/messages.ts on main, 9b4eb32),
//    used only as the reference for MSG-06. ───────────────────────────────────────────────────────────────────
function legacyDigitsWord(n: number): string {
  if (n === 1) return 'رقمًا واحدًا'
  if (n === 2) return 'رقمين'
  if (n === 3) return 'ثلاثة أرقام'
  return `${n} أرقام`
}
function legacyAmountErrorMessage(error: AmountError, currency: CurrencyCode, numerals: DisplayNumerals): string {
  const c = CURRENCIES[currency]
  const n = (s: string) => toDisplayDigits(s, numerals)
  switch (error.code) {
    case 'invalid-character':
      return `«${error.char}» ليس رقمًا ولا فاصلة مدعومة. اكتب المبلغ بالأرقام فقط؛ العملة محددة بجانب الحقل.`
    case 'ambiguous-comma':
      return `الفاصلة «${error.char}» قد تعني فاصلة عشرية أو فاصل آلاف، لذلك لم نفسّرها. استخدم «.» أو «٫» للكسور، أو اختر المعنى المقصود.`
    case 'multiple-decimal':
      return 'في المبلغ أكثر من فاصلة عشرية، فلا يمكن تحديد قيمته. أبقِ فاصلة واحدة فقط.'
    case 'invalid-grouping':
      return `فاصل الآلاف في غير موضعه. اكتب المبلغ دون فواصل، مثل ${n('1234.50')}.`
    case 'negative-not-allowed':
      return 'هذا الحقل لا يقبل المبالغ السالبة.'
    case 'sign-position':
      return 'ضع علامة السالب قبل الرقم، لا بعده.'
    case 'too-many-fraction-digits':
      return `يقبل ${c.nameAr} ${legacyDigitsWord(c.minorDigits)} بعد الفاصلة كحد أقصى. لم نقرّب المبلغ حتى لا تتغير قيمته.`
    case 'too-large':
      return `المبلغ أطول من الحد المدعوم (${n('12')} رقمًا قبل الفاصلة).`
    case 'no-digits':
      return 'أدخل رقمًا.'
    case 'below-min':
      return `أقل مبلغ مسموح به ${formatAmount(error.bound!, { currency, numerals, symbol: true })}.`
    case 'above-max':
      return `أعلى مبلغ مسموح به ${formatAmount(error.bound!, { currency, numerals, symbol: true })}.`
  }
}
function legacyPhoneErrorMessage(code: PhoneErrorCode | 'required', char?: string, numerals: DisplayNumerals = 'latn'): string {
  const n = (s: string) => toDisplayDigits(numericSpaces(s), numerals)
  const example = n('010 1234 5678')
  switch (code) {
    case 'required':
      return 'أدخل رقم المحمول.'
    case 'invalid-character':
      return `«${char}» ليس رقمًا. أدخل رقم المحمول بالأرقام فقط.`
    case 'too-short':
      return `الرقم أقصر من رقم المحمول المصري (${n('11')} رقمًا، مثل ${example}).`
    case 'too-long':
      return `الرقم أطول من رقم المحمول المصري (${n('11')} رقمًا، مثل ${example}).`
    case 'invalid-prefix':
      return `يبدأ رقم المحمول المصري بـ ${n('010')} أو ${n('011')} أو ${n('012')} أو ${n('015')}.`
  }
}

const AMOUNT_ERRORS: Record<AmountErrorCode, AmountError> = {
  'invalid-character': { code: 'invalid-character', char: 'x' },
  'ambiguous-comma': { code: 'ambiguous-comma', char: ',' },
  'multiple-decimal': { code: 'multiple-decimal' },
  'invalid-grouping': { code: 'invalid-grouping' },
  'negative-not-allowed': { code: 'negative-not-allowed' },
  'sign-position': { code: 'sign-position' },
  'too-many-fraction-digits': { code: 'too-many-fraction-digits', minorDigits: 2 },
  'too-large': { code: 'too-large' },
  'no-digits': { code: 'no-digits' },
  'below-min': { code: 'below-min', bound: 100 },
  'above-max': { code: 'above-max', bound: 5_000_000 },
}
const PHONE_ERRORS: Record<PhoneErrorCode | 'required', true> = { required: true, 'invalid-character': true, 'too-short': true, 'too-long': true, 'invalid-prefix': true }
const GENERIC_CODES = [
  ...['required', 'too-short', 'too-long', 'min', 'max', 'pattern', 'invalid-number', 'invalid-date'],
  ...['date-before-min', 'date-after-max', 'invalid-phone', 'invalid-iban', 'unsupported-region'],
]

describe('messages: smallest usage', () => {
  test('MSG-01 the README snippet works with one import, one call and no configuration', () => {
    expect(formatFromPackage('required')).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
    expect(formatFromPackage('too-short', { min: 3 })).toBe(`النص أقصر من المطلوب. أقل طول مقبول ${iso('3')} أحرف.`)
    expect(formatFromPackage('too-short', { min: 11 }, { numerals: 'arab' })).toBe(`النص أقصر من المطلوب. أقل طول مقبول ${iso('١١')} حرفًا.`)
    expect(formatFromPackage('too-short', { min: 2 })).toBe('النص أقصر من المطلوب. أقل طول مقبول حرفان.')
    expect(formatFromPackage('too-short', { min: 3 }, { locale: 'en' })).toBe(`This text is too short. Use at least ${iso('3')} characters.`)
    expect(formatFromPackage('unsupported-region', { region: 'AE' })).toBe(`المنطقة ${iso('AE')} غير مدعومة في هذا الإصدار. المناطق المدعومة: مصر والسعودية.`)
    expect(formatMessage).toBe(format)
  })
})

describe('messages: the built-in catalogue', () => {
  test('MSG-02 the catalogue has a message for every amount code, every phone code and every form validation code', () => {
    const expected = [
      ...GENERIC_CODES,
      'amount.required',
      ...Object.keys(AMOUNT_ERRORS).map((code) => `amount.${code}`),
      ...Object.keys(PHONE_ERRORS).map((code) => `phone.${code}`),
    ]
    expect([...builtinMessages.codes].sort()).toEqual([...expected].sort())
    expect(Object.keys(SAMPLES).sort()).toEqual([...builtinMessages.codes].sort())
    for (const code of expected) expect(builtinMessages.has(code), code).toBe(true)
    expect(builtinMessages.has('nope')).toBe(false)
    expect(builtinMessages.has(undefined)).toBe(false)
    expect(builtinMessages.has('toString')).toBe(false)
  })

  test('MSG-03 every message × locale × numerals: no ASCII space between two digit groups, and only the requested digits in the sentence', () => {
    const all = matrix()
    expect(all.length).toBe(300)
    for (const { text, numerals, label } of all) {
      // UAX #9: a space between two digit runs can reverse them. U+00A0 and U+202F are used instead.
      expect(text, label).not.toMatch(/[0-9٠-٩۰-۹] +[0-9٠-٩۰-۹]/)
      // The sentence itself (outside inserted values) uses the display numerals only.
      expect(sentenceOnly(text), label).not.toMatch(numerals === 'arab' ? /[0-9]/ : /[٠-٩۰-۹]/)
    }
  })

  test('MSG-04 every message × locale × numerals: every inserted value sits inside its own isolate and the isolates are balanced', () => {
    for (const { code, params, locale, numerals, text, label } of matrix()) {
      // Balanced, never nested by the engine itself, nothing left open.
      let depth = 0
      for (const ch of text) {
        if (ch === FSI || ch === LRI || ch === RLI) depth++
        else if (ch === PDI) depth--
        expect(depth === 0 || depth === 1, label).toBe(true)
      }
      expect(depth, label).toBe(0)
      const outside = sentenceOnly(text)
      const inside = parts_(code, params, { locale, numerals })
        .filter((part) => part.type === 'value')
        .map((part) => part.value)
      for (const [name, value] of Object.entries(params)) {
        if (typeof value === 'string' && name !== 'currency') {
          // A text value appears inside an isolate, exactly as given, and never in the sentence outside one.
          expect(inside, label).toContain(value)
          if (value.length > 1) expect(outside, label).not.toContain(value)
        }
      }
      // No message leaves a placeholder behind or leaks an English param name.
      expect(text, label).not.toMatch(/\{[A-Za-z_]\w*\}|undefined|null|NaN|\[object/)
      expect(text, label).toBe(text.trim())
      // With isolation off the same sentence comes back without any isolate control.
      const bare = format_(code, params, { locale, numerals, isolate: false })
      expect(bare, label).toBe(stripIsolates(text))
      expect(bare, label).not.toMatch(/[\u2066-\u2069]/)
    }
  })

  test('MSG-05 numbers are inserted in the requested numerals, grouped without an ASCII space, each in its own isolate', () => {
    expect(format('min', { min: 1234567 })).toBe(`القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ${iso('1,234,567')}.`)
    expect(format('min', { min: 1234567 }, { numerals: 'arab' })).toBe(`القيمة أقل من الحد الأدنى. أقل قيمة مقبولة ${iso(`١${NNBSP}٢٣٤${NNBSP}٥٦٧`)}.`)
    expect(format('max', { max: 12.5 }, { numerals: 'arab' })).toBe(`القيمة أعلى من الحد الأقصى. أعلى قيمة مقبولة ${iso('١٢٫٥')}.`)
    // A negative number is isolated with its sign, so the minus cannot jump to the other side in an RTL line.
    expect(format('min', { min: -40 })).toContain(iso('-40'))
    expect(format('max', { max: 12.5 }, { locale: 'en' })).toBe(`This value is too high. The highest value accepted is ${iso('12.5')}.`)
    for (const { code, params, numerals, text, label } of matrix()) {
      if (code !== 'min' && code !== 'max' && code !== 'too-short' && code !== 'too-long') continue
      const value = Object.values(params)[0]
      if (typeof value !== 'number') continue
      const digits = stripIsolates(text).match(numerals === 'arab' ? /[٠-٩]/g : /[0-9]/g) ?? []
      const expected = String(Math.abs(value)).replace(/\D/g, '')
      // Counts 1 and 2 are written in words in Arabic («حرف واحد», «حرفان»); every other number shows all its digits.
      if (digits.length > 0) expect(toDisplayDigits(expected, numerals), label).toBe(digits.join(''))
      else expect([1, 2], label).toContain(value)
    }
  })

  test('MSG-06 Arabic amount and phone sentences are word for word the existing catalogue, for every code × currency × numerals', () => {
    let compared = 0
    for (const numerals of NUMERALS) {
      for (const currency of CURRENCY_CODES) {
        for (const error of Object.values(AMOUNT_ERRORS)) {
          const text = amountErrorMessage(error, { currency, numerals })
          expect(stripIsolates(text), `${error.code} ${currency} ${numerals}`).toBe(legacyAmountErrorMessage(error, currency, numerals))
          compared++
        }
      }
      for (const code of Object.keys(PHONE_ERRORS) as (PhoneErrorCode | 'required')[]) {
        const text = phoneErrorMessage({ code, char: 'x' }, { numerals })
        expect(stripIsolates(text), `${code} ${numerals}`).toBe(legacyPhoneErrorMessage(code, 'x', numerals))
        compared++
      }
    }
    expect(compared).toBe(2 * (3 * 11 + 5))
    expect(format('amount.required')).toBe('أدخل المبلغ.')
    // The phone example keeps U+00A0 between its groups, in both numeral systems, and is isolated as a typed value.
    expect(phoneErrorMessage('too-short')).toContain(iso(`010${NBSP}1234${NBSP}5678`))
    expect(phoneErrorMessage('too-short', { numerals: 'arab' })).toContain(iso(`٠١٠${NBSP}١٢٣٤${NBSP}٥٦٧٨`))
  })

  test('MSG-07 real parser results become sentences in either language with one call', () => {
    const comma = parseAmount('12,5', { currency: 'EGP' })
    expect(comma.error?.code).toBe('ambiguous-comma')
    expect(amountErrorMessage(comma.error as AmountError, { currency: 'EGP' })).toBe(
      `الفاصلة «${iso(',')}» قد تعني فاصلة عشرية أو فاصل آلاف، لذلك لم نفسّرها. استخدم «.» أو «٫» للكسور، أو اختر المعنى المقصود.`,
    )
    const low = parseAmount('٠٫٥٠', { currency: 'SAR', min: 100 })
    expect(amountErrorMessage(low.error as AmountError, { currency: 'SAR', numerals: 'arab' })).toBe(`أقل مبلغ مسموح به ${iso('١٫٠٠ ر.س')}.`)
    expect(amountErrorMessage(low.error as AmountError, { currency: 'SAR', locale: 'en' })).toBe(`The lowest amount allowed is ${iso(`1.00${NBSP}SAR`)}.`)
    const digits = parseAmount('1.234', { currency: 'EGP' })
    expect(amountErrorMessage(digits.error as AmountError, { currency: 'EGP' })).toBe('يقبل الجنيه المصري رقمين بعد الفاصلة كحد أقصى. لم نقرّب المبلغ حتى لا تتغير قيمته.')
    expect(amountErrorMessage(digits.error as AmountError, { currency: 'KWD', locale: 'en' })).toBe(
      `${iso('KWD')} accepts at most 3 decimal places. The amount was not rounded, so its value has not changed.`,
    )
    const phone = parsePhoneEG('٠١٠ ١٢٣٤')
    expect(phone.error?.code).toBe('too-short')
    expect(phoneErrorMessage(phone.error as { code: PhoneErrorCode })).toMatch(/^الرقم أقصر من رقم المحمول المصري \(11 رقمًا/)
    expect(phoneErrorMessage(parsePhoneEG('0101234567x').error as { code: PhoneErrorCode; char?: string }, { locale: 'en' })).toBe(
      `“${iso('x')}” is not a digit. Enter the mobile number in digits only.`,
    )
    expect(phoneErrorMessage('invalid-prefix', { locale: 'en' })).toBe(`Egyptian mobile numbers start with ${iso('010')}, ${iso('011')}, ${iso('012')}, or ${iso('015')}.`)
  })

  test('MSG-08 the length messages use all six Arabic forms of «حرف» and both English forms', () => {
    const ar = (min: number) => format('too-short', { min }, { isolate: false })
    expect(ar(0)).toBe('النص أقصر من المطلوب. أقل طول مقبول 0 حرف.')
    expect(ar(1)).toBe('النص أقصر من المطلوب. أقل طول مقبول حرف واحد.')
    expect(ar(2)).toBe('النص أقصر من المطلوب. أقل طول مقبول حرفان.')
    expect(ar(8)).toBe('النص أقصر من المطلوب. أقل طول مقبول 8 أحرف.')
    expect(ar(20)).toBe('النص أقصر من المطلوب. أقل طول مقبول 20 حرفًا.')
    expect(ar(100)).toBe('النص أقصر من المطلوب. أقل طول مقبول 100 حرف.')
    expect(ar(103)).toBe('النص أقصر من المطلوب. أقل طول مقبول 103 أحرف.')
    expect(format('too-long', { max: 280 }, { numerals: 'arab', isolate: false })).toBe('النص أطول من المسموح. أقصى طول مقبول ٢٨٠ حرفًا.')
    expect(format('too-long', { max: 1 }, { locale: 'en', isolate: false })).toBe('This text is too long. Use at most 1 character.')
    expect(format('too-long', { max: 280 }, { locale: 'en', isolate: false })).toBe('This text is too long. Use at most 280 characters.')
    // The count may arrive as a string of Arabic-Indic digits from a form: it is still a number.
    expect(format('too-short', { min: '١١' }, { isolate: false })).toBe('النص أقصر من المطلوب. أقل طول مقبول 11 حرفًا.')
  })
})

describe('messages: wording rules that can be checked', () => {
  /** Imperative verbs that address one (male) reader. New Arabic sentences avoid them; see README for the kept ones. */
  const IMPERATIVES = /(?:^|[\s«(])(?:أدخل|اكتب|اختر|استخدم|ضع|أبقِ|راجع|تأكد|حاول|أعد|انقر|اضغط|املأ)(?=[\s.،؛])/u
  /** Arabic sentences kept word for word from the existing catalogue that still use an imperative. */
  const KEPT_IMPERATIVES = [
    ...['amount.required', 'amount.invalid-character', 'amount.ambiguous-comma', 'amount.multiple-decimal', 'amount.invalid-grouping'],
    ...['amount.sign-position', 'amount.no-digits', 'phone.required', 'phone.invalid-character'],
  ]

  test('MSG-09 Arabic sentences have no Latin letters, Latin punctuation next to Arabic letters, or three-dot ellipsis', () => {
    for (const { locale, text, label } of matrix()) {
      if (locale !== 'ar') continue
      const sentence = sentenceOnly(text)
      expect(sentence, label).not.toMatch(/[A-Za-z]/)
      // R-CNT-007: «،» «؛» «؟», not their Latin counterparts, next to Arabic letters.
      expect(sentence, label).not.toMatch(/[\u0600-\u06ff][,;?]|[,;?]\s*[\u0600-\u06ff]/)
      expect(sentence, label).not.toMatch(/\.\.\./)
      expect(sentence, label).not.toMatch(/["'“”]/)
      // R-CNT-002: no doubled gender forms.
      expect(sentence, label).not.toMatch(/[\u0600-\u06ff]\/[\u0600-\u06ff]/)
      expect(sentence, label).toMatch(/[.؟!]$/)
    }
  })

  test('MSG-10 English sentences have no Arabic letters outside inserted values and end with a full stop', () => {
    for (const { locale, numerals, text, label } of matrix()) {
      if (locale !== 'en') continue
      const sentence = sentenceOnly(text)
      expect(sentence, label).not.toMatch(/[\u0621-\u064a]/)
      if (numerals === 'latn') expect(sentence, label).not.toMatch(/[\u0600-\u06ff]/)
      expect(sentence, label).toMatch(/\.$/)
    }
  })

  test('MSG-11 no Arabic sentence written for this module uses an imperative; the ones kept from the existing catalogue are exactly the listed ones', () => {
    const withImperative = new Set<string>()
    for (const { code, locale, text } of matrix()) {
      if (locale === 'ar' && IMPERATIVES.test(sentenceOnly(text))) withImperative.add(code)
    }
    expect([...withImperative].sort()).toEqual([...KEPT_IMPERATIVES].sort())
    for (const code of GENERIC_CODES) expect(withImperative.has(code), code).toBe(false)
  })

  test('MSG-12 every sentence says what is wrong and, unless it is a kept one-liner, what to do: two sentences or a stated limit', () => {
    for (const code of GENERIC_CODES) {
      for (const locale of LOCALES) {
        const text = format_(code, SAMPLES[code as MessageCode][0], { locale, isolate: false })
        expect(text.split(/[.؟!](?:\s|$)/).filter(Boolean).length, `${code} ${locale}: ${text}`).toBeGreaterThanOrEqual(2)
      }
    }
  })
})

describe('messages: your own catalogue', () => {
  const shop = defineMessages({
    'cart.added': { ar: 'أُضيف {product} إلى السلة.', en: '{product} was added to your cart.' },
    'cart.count': {
      ar: {
        plural: 'count',
        zero: 'السلة فارغة.',
        one: 'في السلة منتج واحد.',
        two: 'في السلة منتجان.',
        few: 'في السلة {count} منتجات.',
        many: 'في السلة {count} منتجًا.',
        other: 'في السلة {count} منتج.',
      },
      en: { plural: 'count', one: 'Your cart has {count} item.', other: 'Your cart has {count} items.' },
    },
    'order.ready': {
      ar: (p: { id: string; days: number; branches: string[] }, t) =>
        `الطلب ${t.v(p.id)} جاهز خلال ${t.counted(p.days, { one: 'يوم واحد', two: 'يومين', few: 'أيام', many: 'يومًا', other: 'يوم' })} في ${t.list(p.branches, 'disjunction')}.`,
      en: (p: { id: string; days: number; branches: string[] }, t) =>
        `Order ${t.v(p.id)} will be ready in ${t.v(p.days)} ${t.plural(p.days, { one: 'day', other: 'days' })} at ${t.list(p.branches, 'disjunction')}.`,
    },
    'plan.limit': { ar: 'الحد الأقصى 5 ملفات بحجم 25 MB، بترميز UTF-8.', en: 'Up to 5 files of 25 MB each, UTF-8 encoded.' },
    'rank.place': {
      ar: (p: { place: number }, t) => `المركز ${t.v(p.place)}.`,
      en: (p: { place: number }, t) => `${t.n(p.place)}${t.ordinal(p.place, { one: 'st', two: 'nd', few: 'rd', other: 'th' })} place.`,
    },
  })

  test('MSG-13 a Latin product name or an LTR code inside an Arabic sentence is isolated, and so is Arabic inside English', () => {
    expect(shop.format('cart.added', { product: 'iPhone 16 Pro (256 GB)' })).toBe(`أُضيف ${iso('iPhone 16 Pro (256 GB)')} إلى السلة.`)
    expect(shop.format('cart.added', { product: 'قهوة عربية ١٢ كبسولة' }, { locale: 'en' })).toBe(`${iso('قهوة عربية ١٢ كبسولة')} was added to your cart.`)
    // The value is text: its digits are the product's own and do not follow the display numerals.
    expect(shop.format('cart.added', { product: 'iPhone 16 Pro' }, { numerals: 'arab' })).toContain('iPhone 16 Pro')
    expect(shop.format('cart.added', { product: 'iPhone 16 Pro' }, { isolate: false })).toBe('أُضيف iPhone 16 Pro إلى السلة.')
    // Digit groups inside a text value are kept in order with U+00A0; nothing else in the value changes.
    expect(shop.format('cart.added', { product: 'بطاقة ٤٥٦٧ ٨٩٠١' })).toBe(`أُضيف ${iso(`بطاقة ٤٥٦٧${NBSP}٨٩٠١`)} إلى السلة.`)
  })

  test('MSG-14 a value cannot break the sentence: stray PDI, an unclosed isolate or an RLO override stay inside the value’s isolate', () => {
    const hostile = `${PDI}${RLO}drow${RLI}`
    const text = shop.format('cart.added', { product: hostile })
    expect(text).toBe(`أُضيف ${FSI}${RLO}drow${RLI}${PDI}${PDI} إلى السلة.`)
    expect(shop.parts('cart.added', { product: hostile })).toEqual([
      { type: 'text', value: 'أُضيف ' },
      { type: 'value', value: `${RLO}drow${RLI}${PDI}`, dir: 'auto' },
      { type: 'text', value: ' إلى السلة.' },
    ])
    // A value that is already one isolate is not wrapped twice.
    expect(shop.format('cart.added', { product: `${LRI}SKU-7${PDI}` })).toBe(`أُضيف ${LRI}SKU-7${PDI} إلى السلة.`)
    expect(shop.format('cart.added', { product: isolateValue('SKU-7') })).toBe(`أُضيف ${iso('SKU-7')} إلى السلة.`)
  })

  test('MSG-15 plural messages pick one of six Arabic sentences and one of two English ones by the CLDR rule', () => {
    const ar = (count: number | string) => shop.format('cart.count', { count }, { isolate: false })
    expect([0, 1, 2, 3, 10, 11, 99, 100, 102, 103].map(ar)).toEqual([
      'السلة فارغة.',
      'في السلة منتج واحد.',
      'في السلة منتجان.',
      'في السلة 3 منتجات.',
      'في السلة 10 منتجات.',
      'في السلة 11 منتجًا.',
      'في السلة 99 منتجًا.',
      'في السلة 100 منتج.',
      'في السلة 102 منتج.',
      'في السلة 103 منتجات.',
    ])
    expect(shop.format('cart.count', { count: 1500 }, { numerals: 'arab' })).toBe(`في السلة ${iso(`١${NNBSP}٥٠٠`)} منتج.`)
    expect(shop.format('cart.count', { count: 1 }, { locale: 'en', isolate: false })).toBe('Your cart has 1 item.')
    expect(shop.format('cart.count', { count: 0 }, { locale: 'en', isolate: false })).toBe('Your cart has 0 items.')
    expect(shop.format('cart.count', { count: '١٢' }, { isolate: false })).toBe('في السلة 12 منتجًا.')
    expect(() => shop.format('cart.count', { count: 'كثير' })).toThrowError(PluralError)
  })

  test('MSG-16 message functions get tools that already follow the locale and numerals: values, counted nouns, lists, ordinals', () => {
    const params = { id: 'ORD-2041', days: 3, branches: ['المعادي', 'Zamalek', 'مدينة نصر'] }
    expect(shop.format('order.ready', params)).toBe(
      `الطلب ${iso('ORD-2041')} جاهز خلال ${iso('3 أيام')} في ${iso('المعادي')} أو ${iso('Zamalek')} أو ${iso('مدينة نصر')}.`,
    )
    expect(shop.format('order.ready', { ...params, days: 2 }, { isolate: false })).toBe('الطلب ORD-2041 جاهز خلال يومين في المعادي أو Zamalek أو مدينة نصر.')
    expect(shop.format('order.ready', { ...params, days: 12 }, { numerals: 'arab', isolate: false })).toBe('الطلب ORD-2041 جاهز خلال ١٢ يومًا في المعادي أو Zamalek أو مدينة نصر.')
    expect(shop.format('order.ready', { ...params, days: 1 }, { locale: 'en', isolate: false })).toBe('Order ORD-2041 will be ready in 1 day at المعادي, Zamalek, or مدينة نصر.')
    expect([1, 2, 3, 4, 11, 22].map((place) => shop.format('rank.place', { place }, { locale: 'en' }))).toEqual([
      '1st place.', '2nd place.', '3rd place.', '4th place.', '11th place.', '22nd place.',
    ]) // prettier-ignore
  })

  test('MSG-17 digits written in the sentence follow the display numerals; digits that belong to a Latin word do not', () => {
    expect(shop.format('plan.limit')).toBe('الحد الأقصى 5 ملفات بحجم 25 MB، بترميز UTF-8.')
    expect(shop.format('plan.limit', null, { numerals: 'arab' })).toBe('الحد الأقصى ٥ ملفات بحجم ٢٥ MB، بترميز UTF-8.')
    expect(shop.format('plan.limit', null, { locale: 'en', numerals: 'arab' })).toBe('Up to ٥ files of ٢٥ MB each, UTF-8 encoded.')
    const written = defineMessages({ a: { ar: 'الحد ٥ محاولات من 010 1234.', en: 'Limit: ٥ tries.' } })
    expect(written.format('a')).toBe(`الحد 5 محاولات من 010${NNBSP}1234.`)
    expect(written.format('a', null, { numerals: 'arab' })).toBe(`الحد ٥ محاولات من ٠١٠${NNBSP}١٢٣٤.`)
    expect(written.format('a', null, { locale: 'en' })).toBe('Limit: 5 tries.')
    const english = defineMessages({ a: { ar: 'نص.', en: 'Call 010 1234 or use React 18 at 16px.' } })
    expect(english.format('a', null, { locale: 'en' })).toBe(`Call 010${NBSP}1234 or use React 18 at 16px.`)
    expect(english.format('a', null, { locale: 'en', numerals: 'arab' })).toBe(`Call ٠١٠${NBSP}١٢٣٤ or use React ١٨ at 16px.`)
  })

  test('MSG-18 parts() gives the sentence and its values separately, and joining them is the unisolated sentence', () => {
    expect(shop.parts('cart.added', { product: 'MacBook Air' })).toEqual([
      { type: 'text', value: 'أُضيف ' },
      { type: 'value', value: 'MacBook Air', dir: 'auto' },
      { type: 'text', value: ' إلى السلة.' },
    ])
    expect(formatMessageParts('too-short', { min: 3 }, { numerals: 'arab' })).toEqual([
      { type: 'text', value: 'النص أقصر من المطلوب. أقل طول مقبول ' },
      { type: 'value', value: '٣', dir: 'auto' },
      { type: 'text', value: ' أحرف.' },
    ])
    expect(formatMessageParts('required')).toEqual([{ type: 'text', value: 'هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.' }])
    for (const { code, params, locale, numerals, label } of matrix()) {
      const joined = parts_(code, params, { locale, numerals })
        .map((part) => part.value)
        .join('')
      expect(joined, label).toBe(format_(code, params, { locale, numerals, isolate: false }))
    }
  })

  test('MSG-19 extend() adds and replaces messages in a new catalogue and leaves the original alone', () => {
    const mine = builtinMessages.extend({
      required: { ar: 'هذه الخانة مطلوبة.', en: 'Required.' },
      'coupon.expired': { ar: 'انتهت صلاحية القسيمة {code}.', en: 'The coupon {code} has expired.' },
    })
    expect(mine.format('required')).toBe('هذه الخانة مطلوبة.')
    expect(mine.format('coupon.expired', { code: 'EID25' })).toBe(`انتهت صلاحية القسيمة ${iso('EID25')}.`)
    expect(mine.format('too-short', { min: 3 }, { isolate: false })).toBe('النص أقصر من المطلوب. أقل طول مقبول 3 أحرف.')
    expect(mine.codes).toContain('coupon.expired')
    expect(mine.codes.length).toBe(builtinMessages.codes.length + 1)
    expect(format('required')).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
    expect(builtinMessages.has('coupon.expired')).toBe(false)
  })

  test('MSG-20 seed 5150: for 1000 random mixed-script values, the unisolated sentence equals plain substitution and the value part is the value', () => {
    const random = mulberry32(5150)
    const alphabet = [...'abcXYZ', ...'أبجدهوزحطي', 'َ', 'ّ', 'ـ', ...'0123456789', ...'٠١٢٣٤٥٦٧٨٩', ...'۰۱۲', '-', '.', '/', '(', ')', '%', '+', '#', ' ']
    const catalogue = defineMessages({ m: { ar: 'تم حفظ {a} بدل {b}.', en: 'Saved {a} instead of {b}.' } })
    const pick = () => {
      const length = 1 + Math.floor(random() * 14)
      let out = ''
      for (let i = 0; i < length; i++) out += alphabet[Math.floor(random() * alphabet.length)]
      // Naive model inputs: no space between two digits (the one documented change), no outer whitespace.
      return out.trim().replace(/([0-9٠-٩۰-۹]) (?=[0-9٠-٩۰-۹])/g, '$1_') || 'x'
    }
    for (let i = 0; i < 1000; i++) {
      const a = pick()
      const b = pick()
      for (const locale of LOCALES) {
        const template = locale === 'ar' ? 'تم حفظ {a} بدل {b}.' : 'Saved {a} instead of {b}.'
        const naive = template.replace('{a}', a).replace('{b}', b)
        expect(catalogue.format('m', { a, b }, { locale, isolate: false }), `${a} | ${b}`).toBe(naive)
        const isolated = catalogue.format('m', { a, b }, { locale, numerals: 'arab' })
        expect(isolated).toBe(template.replace('{a}', iso(a)).replace('{b}', iso(b)))
        expect(catalogue.parts('m', { a, b }, { locale }).filter((part) => part.type === 'value').map((part) => part.value)).toEqual([a, b])
      }
    }
  })
})

describe('messages: errors that teach', () => {
  function caught(run: () => unknown): MessageError {
    try {
      run()
    } catch (error) {
      expect(error).toBeInstanceOf(MessageError)
      return error as MessageError
    }
    throw new Error('expected a MessageError')
  }

  test('MSG-21 an unknown code, a missing value and a value of the wrong kind each give a code, what is wrong and the fix, in English and Arabic', () => {
    const unknown = caught(() => format_('no-such-code'))
    expect(unknown.code).toBe('unknown-message')
    expect(unknown.message).toMatch(/no message with the code "no-such-code"/)
    expect(unknown.fix).toMatch(/catalogue\.has\(code\)/)
    expect(unknown.messageAr).toMatch(/لا توجد رسالة بالرمز/)

    const missing = caught(() => format_('too-short', {}))
    expect(missing.code).toBe('missing-param')
    expect(missing.fix).toMatch(/format\("too-short", \{ min: 3 \}\)/)
    const missingText = caught(() => format_('unsupported-region'))
    expect(missingText.code).toBe('missing-param')
    expect(missingText.message).toMatch(/needs a value for \{region\}/)
    expect(missingText.messageAr).toMatch(/\{region\}/)

    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, {}, [], true, new Date(0)]) {
      const invalid = caught(() => format_('min', { min: bad as unknown as number }))
      expect(invalid.code, String(bad)).toBe('invalid-param')
      expect(invalid.fix).toMatch(/pass the result as a string/)
    }
    expect(caught(() => format_('amount.below-min', { currency: 'USD', bound: 100 })).message).toMatch(/not a supported currency.*EGP, SAR, KWD/)
    expect(caught(() => format_('amount.below-min', { currency: 'EGP', bound: 1.5 })).fix).toMatch(/integer number of minor units/)
    expect(caught(() => format_('amount.too-many-fraction-digits', { currency: 'toString' })).code).toBe('invalid-param')
  })

  test('MSG-22 a language other than Arabic or English and a numbering system that does not exist are refused, not guessed', () => {
    const locale = caught(() => format_('required', null, { locale: 'fr' }))
    expect(locale.code).toBe('unsupported-locale')
    expect(locale.fix).toMatch(/locale: 'ar' or locale: 'en'/)
    expect(caught(() => format_('required', null, { locale: 'arabic' })).code).toBe('unsupported-locale')
    const numerals = caught(() => format_('required', null, { numerals: 'arabext' as DisplayNumerals }))
    expect(numerals.code).toBe('invalid-option')
    expect(numerals.fix).toMatch(/'latn'.*'arab'/)
    // Region subtags of the two languages are fine.
    expect(format_('required', null, { locale: 'ar-SA' })).toBe(format('required'))
    expect(format_('required', null, { locale: 'en-GB' })).toBe('This field is required. Fill it in to continue.')
  })

  test('MSG-23 a definition with a missing language, a missing plural form or a sentence fragment fails when it is defined', () => {
    const noEnglish = caught(() => defineMessages({ a: { ar: 'نص.' } } as never))
    expect(noEnglish.code).toBe('invalid-definition')
    expect(noEnglish.message).toMatch(/"a" \(en\): the text is missing/)
    const fiveForms = caught(() => defineMessages({ a: { ar: { plural: 'n', one: '١', two: '٢', few: '٣', many: '١١', other: '١٠٠' }, en: 'x' } } as never))
    expect(fiveForms.message).toMatch(/plural forms missing: zero/)
    expect(fiveForms.fix).toMatch(/Arabic needs all six forms/)
    const fragment = caught(() => defineMessages({ a: { ar: 'لديك ', en: 'You have ' } }))
    expect(fragment.message).toMatch(/starts or ends with a space/)
    expect(fragment.fix).toMatch(/whole sentence/)
    expect(fragment.messageAr).toMatch(/تُكتب الجملة كاملة/)
    expect(caught(() => defineMessages({ a: { ar: '', en: 'x' } })).code).toBe('invalid-definition')
    expect(caught(() => defineMessages({ a: { ar: 5, en: 'x' } } as never)).code).toBe('invalid-definition')
    expect(caught(() => defineMessages({ a: { ar: { plural: 'the count', zero: '0', one: '1', two: '2', few: '3', many: '11', other: '100' }, en: 'x' } })).message).toMatch(/`plural` must name the param/)
    const notText = defineMessages({ a: { ar: (() => 5) as unknown as () => string, en: 'x' } })
    expect(caught(() => notText.format('a')).message).toMatch(/did not return a string/)
  })

  test('MSG-24 mistakes are caught by the compiler too: unknown codes, missing params and incomplete plural forms', () => {
    // @ts-expect-error `min` is required
    expect(() => format('too-short')).toThrowError(MessageError)
    // @ts-expect-error the param is called `min`
    expect(() => format('too-short', { minimum: 3 })).toThrowError(MessageError)
    // @ts-expect-error not a code of the catalogue
    expect(() => format('to-short', { min: 3 })).toThrowError(MessageError)
    // @ts-expect-error `currency` and `bound` are required
    expect(() => format('amount.below-min', { bound: 100 })).toThrowError(MessageError)
    // @ts-expect-error Arabic plural messages need all six forms
    expect(() => defineMessages({ a: { ar: { plural: 'n', one: '١', other: '١٠٠' }, en: 'x' } })).toThrowError(MessageError)
    // @ts-expect-error both languages are required
    expect(() => defineMessages({ a: { ar: 'نص.' } })).toThrowError(MessageError)
    // Codes that are only known at run time (a server, a form engine) compile with loose params.
    const fromServer: string = 'required'
    expect(format(fromServer)).toBe('هذا الحقل مطلوب. يلزم ملؤه قبل المتابعة.')
    expect(format('required', null, { locale: 'en' })).toBe('This field is required. Fill it in to continue.')
    const code: MessageCode = 'pattern'
    expect(format(code)).toMatch(/^الصيغة المكتوبة/)
  })

  test('MSG-25 budget: the whole matrix formatted fifty times takes well under two seconds', () => {
    const start = performance.now()
    let length = 0
    for (let i = 0; i < 50; i++) for (const { text } of matrix()) length += text.length
    expect(length).toBeGreaterThan(0)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
