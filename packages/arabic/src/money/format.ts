/**
 * arabic.money.v1 — display of a Money value.
 *
 * Contract:
 * - The stored value is never changed: every ISO 4217 minor digit is shown, nothing is rounded or hidden.
 * - Default form ('hayzo') follows the conventions of ../digits.ts and ../amount.ts: Latin digits group with «,»
 *   and use «.»; Arabic-Indic digits group with U+202F and use «٫» (never «٬», which common Arabic UI fonts draw
 *   like «٫»); the Arabic abbreviation is written without a final dot («ج.م»). No ASCII space is ever emitted in
 *   an Arabic-locale amount: digit groups are joined by a CS-class separator and the number is tied to its
 *   currency with U+00A0, so the groups cannot change order and the amount cannot wrap away from its unit.
 * - Bidi: in an Arabic locale a currency text with no Arabic letter (a code, «US$», «E£», «€») is wrapped in
 *   LRI … PDI. A sign is anchored to its number: U+061C before «-»/«+» with Arabic-Indic digits (the sign stays
 *   on the right of the number, where Arabic reads it first), U+200E with Latin digits (the sign stays on the
 *   left of a left-to-right number). `isolate: true` also wraps the whole string for use inside running text.
 * - `form: 'cldr'` reproduces the CLDR 49 patterns held in the generated table instead: leading U+200F, «٬»
 *   groups, the abbreviation with its dot and trailing U+200F, CLDR's count forms for names.
 * - Supported locales are 'ar-EG', 'ar-SA' and 'en-US'. Any other value throws `unsupported-locale`.
 */
import { NBSP, NNBSP, toDisplayDigits, type DisplayNumerals } from '../digits'
import { CLDR_AR_MONEY_FORMAT, type CldrSignedPattern, type CurrencyRecord } from '../generated/currencies'
import { plainArabicSymbol, requireCurrency } from './currency'
import { fail, show } from './errors'
import { minorOf, type Money } from './money'

export type MoneyLocale = 'ar-EG' | 'ar-SA' | 'en-US'
export const MONEY_LOCALES: readonly MoneyLocale[] = ['ar-EG', 'ar-SA', 'en-US']

export interface FormatMoneyOptions {
  /** Default 'ar-EG' (the project default context). */
  locale?: MoneyLocale
  /** Default 'latn' (the project default context). CLDR's own default for ar-EG and ar-SA is 'arab'. */
  numerals?: DisplayNumerals
  /** What stands for the currency. Default 'symbol'. */
  symbol?: 'symbol' | 'code' | 'name' | 'none'
  /**
   * Which symbol, when `symbol` is 'symbol'. 'standard' (default) is the abbreviation («ج.م», «ر.س», «$»);
   * 'narrow' is CLDR's narrow symbol; 'sign' is the dedicated currency sign where CLDR lists one as a variant
   * (U+20C1 for SAR, U+20C3 for AED, U+20C4 for OMR). A style the currency does not have falls back to 'standard'.
   */
  symbolStyle?: 'standard' | 'narrow' | 'sign'
  /** Group the integer part in threes. Default true. */
  grouping?: boolean
  /** Default 'auto': a sign on negative amounts only. */
  signDisplay?: 'auto' | 'always' | 'exceptZero' | 'never'
  /** Negative amounts in parentheses instead of with a minus sign. Default false. */
  accounting?: boolean
  /** 'hayzo' (default) or CLDR's patterns and symbol forms. */
  form?: 'hayzo' | 'cldr'
  /** Wrap the whole result in a directional isolate (RLI for Arabic locales, LRI for en-US). Default false. */
  isolate?: boolean
}

const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'
const LRM = '\u200e'
const ALM = '\u061c'

/**
 * en-US patterns. The corpus holds Arabic locale data only, so these are written here from the well-known CLDR
 * `en` currency patterns (¤#,##0.00 and (¤#,##0.00)); they are not generated from the corpus.
 */
const EN_NAME_SEPARATOR = ' '

type ArabicCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

/** CLDR plural category of a displayed amount in Arabic. An amount with a non-zero fraction is 'other'. */
function arabicCategory(magnitude: bigint, scale: bigint): ArabicCategory {
  if (magnitude % scale !== 0n) return 'other'
  const n = magnitude / scale
  if (n === 0n) return 'zero'
  if (n === 1n) return 'one'
  if (n === 2n) return 'two'
  const r = n % 100n
  if (r >= 3n && r <= 10n) return 'few'
  if (r >= 11n) return 'many'
  return 'other'
}

function checkOptions(options: FormatMoneyOptions): Required<FormatMoneyOptions> {
  const resolved: Required<FormatMoneyOptions> = {
    locale: options.locale ?? 'ar-EG',
    numerals: options.numerals ?? 'latn',
    symbol: options.symbol ?? 'symbol',
    symbolStyle: options.symbolStyle ?? 'standard',
    grouping: options.grouping ?? true,
    signDisplay: options.signDisplay ?? 'auto',
    accounting: options.accounting ?? false,
    form: options.form ?? 'hayzo',
    isolate: options.isolate ?? false,
  }
  if (!(MONEY_LOCALES as readonly string[]).includes(resolved.locale)) {
    fail(
      'unsupported-locale',
      {
        message: `formatMoney(): locale ${show(resolved.locale)} is not supported in this release.`,
        fix: `Use 'ar-EG', 'ar-SA' or 'en-US'. Other regions are reported as unsupported instead of being formatted by guesswork.`,
      },
      {
        message: `formatMoney(): الإعداد المحلي ${show(resolved.locale)} غير مدعوم في هذا الإصدار.`,
        fix: `استخدم 'ar-EG' أو 'ar-SA' أو 'en-US'. المناطق الأخرى يُبلَّغ عنها بأنها غير مدعومة ولا تُنسَّق بالتخمين.`,
      },
    )
  }
  const allowed: { [K in keyof FormatMoneyOptions]?: readonly unknown[] } = {
    numerals: ['latn', 'arab'],
    symbol: ['symbol', 'code', 'name', 'none'],
    symbolStyle: ['standard', 'narrow', 'sign'],
    grouping: [true, false],
    signDisplay: ['auto', 'always', 'exceptZero', 'never'],
    accounting: [true, false],
    form: ['hayzo', 'cldr'],
    isolate: [true, false],
  }
  for (const key of Object.keys(allowed) as (keyof FormatMoneyOptions)[]) {
    const values = allowed[key] ?? []
    if (!values.includes(resolved[key])) {
      fail(
        'invalid-option',
        { message: `formatMoney(): option ${key} is ${show(resolved[key])}.`, fix: `Use one of: ${values.map(show).join(', ')}.` },
        { message: `formatMoney(): قيمة الخيار ${key} هي ${show(resolved[key])}.`, fix: `استخدم إحدى القيم: ${values.map(show).join('، ')}.` },
      )
    }
  }
  return resolved
}

/** Digits of |minor| with grouping and decimal marks, no sign. */
function numberText(magnitude: bigint, minorDigits: number, numerals: DisplayNumerals, grouping: boolean, group: string, decimal: string): string {
  const digits = magnitude.toString().padStart(minorDigits + 1, '0')
  let int = minorDigits ? digits.slice(0, -minorDigits) : digits
  const frac = minorDigits ? digits.slice(-minorDigits) : ''
  if (grouping) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u0001')
  const text = toDisplayDigits(`${int}${minorDigits ? '\u0002' + frac : ''}`, numerals)
  return text.replace(/\u0001/g, group).replace(/\u0002/g, decimal)
}

function symbolText(record: CurrencyRecord, language: 'ar' | 'en', style: 'standard' | 'narrow' | 'sign', form: 'hayzo' | 'cldr'): string {
  if (style === 'sign' && record.variantSymbol !== null) return record.variantSymbol
  const cldr = style === 'narrow' && record.narrowSymbol !== null ? record.narrowSymbol[language] : record.symbol[language]
  return language === 'ar' && form === 'hayzo' ? plainArabicSymbol(cldr) : cldr
}

function nameText(record: CurrencyRecord, language: 'ar' | 'en', magnitude: bigint, scale: bigint): string {
  if (language === 'en') return magnitude === 1n && scale === 1n ? record.countForms.en.one : record.countForms.en.other
  return record.countForms.ar === null ? record.name.ar : record.countForms.ar[arabicCategory(magnitude, scale)]
}

type Sign = '' | '-' | '+'

function signOf(negative: boolean, zero: boolean, signDisplay: Required<FormatMoneyOptions>['signDisplay']): Sign {
  if (signDisplay === 'never') return ''
  if (negative) return '-'
  if (signDisplay === 'always') return '+'
  if (signDisplay === 'exceptZero' && !zero) return '+'
  return ''
}

function applyCldr(pattern: CldrSignedPattern, sign: Sign, minusSign: string, plusSign: string, number: string, currency: string): string {
  let shape: string
  if (sign === '') shape = pattern.positive
  else {
    const mark = sign === '-' ? minusSign : plusSign
    if (pattern.negative !== null && pattern.negative.includes('-')) shape = pattern.negative.replace('-', mark)
    else if (pattern.negative !== null && sign === '-') shape = pattern.negative
    else shape = mark + pattern.positive
  }
  return shape.replace('#,##0.00', number).replace('\u00a4', currency)
}

/**
 * A Money value as display text.
 *
 *   formatMoney(money(123450, 'EGP'))                         // 1,234.50 ج.م   (U+00A0 before the symbol)
 *   formatMoney(money(123450, 'EGP'), { numerals: 'arab' })   // ١ ٢٣٤٫٥٠ ج.م   (U+202F between groups)
 *   formatMoney(money(123450, 'SAR'), { locale: 'en-US' })    // SAR 1,234.50
 */
export function formatMoney(amount: Money, options: FormatMoneyOptions = {}): string {
  const value = minorOf(amount, 'formatMoney()')
  const record = requireCurrency(amount.currency)
  const o = checkOptions(options)
  const language = o.locale === 'en-US' ? 'en' : 'ar'
  const negative = value < 0n
  const magnitude = negative ? -value : value
  const scale = 10n ** BigInt(record.minorDigits)
  const sign = signOf(negative, magnitude === 0n, o.signDisplay)
  const parentheses = o.accounting && sign === '-'

  let currency: string | null = null
  if (o.symbol === 'code') currency = record.code
  else if (o.symbol === 'symbol') currency = symbolText(record, language, o.symbolStyle, o.form)
  else if (o.symbol === 'name') currency = nameText(record, language, magnitude, scale)

  let text: string
  if (language === 'en') {
    const arab = o.numerals === 'arab'
    const number = numberText(magnitude, record.minorDigits, o.numerals, o.grouping, arab ? (o.form === 'cldr' ? '\u066c' : NNBSP) : ',', arab ? '\u066b' : '.')
    let body: string
    if (currency === null) body = number
    else if (o.symbol === 'name') body = `${number}${EN_NAME_SEPARATOR}${currency}`
    else body = `${currency}${/\p{L}$/u.test(currency) ? NBSP : ''}${number}`
    text = parentheses ? `(${body})` : `${sign}${body}`
  } else if (o.form === 'cldr') {
    const format = CLDR_AR_MONEY_FORMAT[o.locale as 'ar-EG' | 'ar-SA'][o.numerals]
    const number = numberText(magnitude, record.minorDigits, o.numerals, o.grouping, format.group, format.decimal)
    if (o.symbol === 'name' && currency !== null) {
      const signed = `${sign === '-' ? format.minusSign : sign === '+' ? format.plusSign : ''}${number}`
      text = format.unitPattern.replace('{0}', signed).replace('{1}', currency)
    } else {
      const alpha = currency !== null && /^\p{L}/u.test(currency)
      const pattern =
        currency === null
          ? o.accounting ? format.accountingNoCurrency : format.standardNoCurrency
          : o.accounting ? (alpha ? format.accountingAlpha : format.accounting) : alpha ? format.standardAlpha : format.standard
      text = applyCldr(pattern, sign, format.minusSign, format.plusSign, number, currency ?? '')
    }
  } else {
    const arab = o.numerals === 'arab'
    const number = numberText(magnitude, record.minorDigits, o.numerals, o.grouping, arab ? NNBSP : ',', arab ? '\u066b' : '.')
    const token = currency === null ? '' : `${NBSP}${/[\u0621-\u064a]/.test(currency) ? currency : `${LRI}${currency}${PDI}`}`
    const anchor = arab ? ALM : LRM
    text = parentheses ? `(${number}${token})` : `${sign === '' ? '' : anchor + sign}${number}${token}`
  }
  return o.isolate ? `${language === 'en' ? LRI : RLI}${text}${PDI}` : text
}

/**
 * The exact decimal string of an amount, for APIs, exports and logs: toDecimalString(money(-123450, 'EGP')) is
 * "-1234.50". ASCII digits, «.» as the decimal mark, no grouping, every minor digit present.
 */
export function toDecimalString(amount: Money): string {
  const value = minorOf(amount, 'toDecimalString()')
  const record = requireCurrency(amount.currency)
  const negative = value < 0n
  return `${negative ? '-' : ''}${numberText(negative ? -value : value, record.minorDigits, 'latn', false, '', '.')}`
}
