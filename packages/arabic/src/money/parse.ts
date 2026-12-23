/**
 * arabic.money.v1 — reading typed text into Money.
 *
 * parseMoney adds no parsing rules of its own: every decision about digits, decimal marks, grouping, ambiguous
 * commas and signs is made by parseAmount (../amount.ts). What it adds:
 * - any currency of the generated table, not only the three of the flat amount API. parseAmount needs only the
 *   number of minor digits, so it is called with a currency of the same precision (EGP for 2, KWD for 3); a
 *   currency with no minor unit is parsed at 2 digits and any typed fraction digit is then rejected, exactly as
 *   parseAmount rejects a third fraction digit for EGP;
 * - on request only (`allowCurrencyText`), the currency's own code, symbol or sign may stand before or after the
 *   number («١٥٠ ج.م», «SAR 150»): it is removed before parsing and reported in the result. By default it is an
 *   `invalid-character`, as the field contract requires («رمز العملة داخل الحقل لا يُحذف بصمت», corpus fixtures
 *   CI-F13, AM-060, AM-061). The option is for pasted or imported text, where the symbol is part of the data;
 * - a Money result, and an explanation of the error in Arabic and English.
 * User text never throws. Only a currency the table does not have does (it is a programming error).
 */
import { MAX_INTEGER_DIGITS, parseAmount, type AmountError, type AmountParseResult, type AmountSuggestion, type ParseStep } from '../amount'
import { stripBidiControls } from '../digits'
import type { CurrencyRecord } from '../generated/currencies'
import { plainArabicSymbol, requireCurrency, type CurrencyCodeInput } from './currency'
import type { Money } from './money'

export interface ParseMoneyOptions {
  /** Accept a leading minus. Default false. */
  allowNegative?: boolean
  /**
   * Accept this currency's own code, abbreviation or sign before or after the number («١٥٠ ج.م», «EGP 150»).
   * Default false: a typed symbol is an `invalid-character`, never deleted silently. When true, what was removed
   * is reported in `currencyText`. Another currency's text is an error either way.
   */
  allowCurrencyText?: boolean
  /** Inclusive bounds in minor units. */
  min?: number | null
  max?: number | null
}

export interface MoneyErrorExplanation {
  ar: string
  en: string
}

export interface MoneySuggestion {
  kind: AmountSuggestion['kind']
  money: Money<number>
  canonical: string
}

export interface MoneyParseResult {
  status: 'empty' | 'valid' | 'invalid'
  /** The value when status is 'valid', otherwise null. */
  money: Money<number> | null
  input: string
  /** The text that was parsed, after removing bidi controls and normalizing digits. */
  normalized: string
  /** Canonical decimal string, e.g. "1234.50". */
  canonical: string | null
  error: AmountError | null
  /** What is wrong and how to fix it, when status is 'invalid'. */
  message: MoneyErrorExplanation | null
  /** Explicit readings offered for an ambiguous comma. Never applied silently. */
  suggestions: MoneySuggestion[]
  /** With `allowCurrencyText`: the currency text that was removed from around the number, if any. */
  currencyText: string | null
  steps: ParseStep[]
}

const PROXY = { 0: 'EGP', 2: 'EGP', 3: 'KWD' } as const

/** Texts that may stand for this currency next to a typed amount, longest first, bidi controls removed. */
function currencyTexts(record: CurrencyRecord): string[] {
  const all = [
    record.code,
    record.symbol.ar,
    plainArabicSymbol(record.symbol.ar),
    record.symbol.en,
    record.narrowSymbol?.ar,
    record.narrowSymbol?.en,
    record.variantSymbol,
  ]
  const clean = all.filter((text): text is string => typeof text === 'string').map((text) => stripBidiControls(text).text)
  return [...new Set(clean)].filter((text) => text.length > 0).sort((a, b) => b.length - a.length)
}

function removeCurrencyText(input: string, record: CurrencyRecord): { text: string; removed: string; bidi: number } | null {
  const bidi = stripBidiControls(input)
  const body = bidi.text.trim()
  for (const candidate of currencyTexts(record)) {
    const probe = candidate.toUpperCase()
    if (body.length <= candidate.length) continue
    // The slice that would be removed is what is compared: upper-casing the whole text first can change its
    // length («ﬀ» becomes «FF»), and the offsets of the copy would then cut the original in the wrong place.
    const tail = body.slice(body.length - candidate.length)
    if (tail.toUpperCase() === probe) return { text: body.slice(0, body.length - candidate.length), removed: tail, bidi: bidi.removed }
    const head = body.slice(0, candidate.length)
    if (head.toUpperCase() === probe) return { text: body.slice(candidate.length), removed: head, bidi: bidi.removed }
  }
  return null
}

/** What is wrong with typed text and how to fix it, in Arabic and English. */
export function explainAmountError(error: AmountError, currency: CurrencyCodeInput): MoneyErrorExplanation {
  const record = requireCurrency(currency)
  const digits = error.minorDigits ?? record.minorDigits
  const char = error.char === undefined ? '' : error.char
  switch (error.code) {
    case 'invalid-character':
      return {
        en: `"${char}" cannot be part of an amount. Type digits only, with one decimal mark (. or ٫).`,
        ar: `الحرف «${char}» لا يصح في مبلغ. اكتب أرقامًا فقط مع علامة عشرية واحدة (. أو ٫).`,
      }
    case 'ambiguous-comma':
      return {
        en: `"${char}" can mean a decimal mark or a thousands separator, so the amount was not guessed. Use . or ٫ for decimals and no separator between thousands.`,
        ar: `الفاصلة «${char}» قد تكون علامة عشرية أو فاصل آلاف، لذلك لم يُخمَّن المبلغ. استخدم . أو ٫ للكسور ولا تفصل بين الآلاف.`,
      }
    case 'multiple-decimal':
      return { en: `There is more than one decimal mark. Keep one.`, ar: `في المبلغ أكثر من علامة عشرية. أبقِ على واحدة.` }
    case 'invalid-grouping':
      return {
        en: `The digit groups are not groups of three. Remove the separators or group the thousands in threes.`,
        ar: `مجموعات الأرقام ليست ثلاثية. احذف الفواصل أو اجعل الآلاف في مجموعات من ثلاثة أرقام.`,
      }
    case 'negative-not-allowed':
      return { en: `A negative amount is not accepted here. Remove the minus sign.`, ar: `لا يُقبل مبلغ سالب هنا. احذف علامة السالب.` }
    case 'sign-position':
      return { en: `The minus sign must come before the number.`, ar: `علامة السالب تُكتب قبل الرقم.` }
    case 'too-many-fraction-digits':
      return digits === 0
        ? { en: `${record.code} has no minor unit, so the amount cannot have decimals. Remove the fraction.`, ar: `العملة ${record.code} ليس لها كسور، فلا يصح مبلغ بخانات عشرية. احذف الكسر.` }
        : {
            en: `${record.code} has ${digits} decimal places and the amount has more. It is not rounded for you: remove the extra digits.`,
            ar: `العملة ${record.code} لها ${digits} خانات عشرية والمبلغ فيه أكثر. لا يُقرَّب تلقائيًّا: احذف الأرقام الزائدة.`,
          }
    case 'too-large':
      return {
        en: `The amount is too large. Use at most ${MAX_INTEGER_DIGITS} digits before the decimal mark.`,
        ar: `المبلغ أكبر من المسموح. اكتب ${MAX_INTEGER_DIGITS} رقمًا على الأكثر قبل العلامة العشرية.`,
      }
    case 'no-digits':
      return { en: `There is no number in the text. Type the amount in digits.`, ar: `لا يوجد رقم في النص. اكتب المبلغ بالأرقام.` }
    case 'below-min':
      return { en: `The amount is below the minimum allowed.`, ar: `المبلغ أقل من الحد الأدنى المسموح.` }
    case 'above-max':
      return { en: `The amount is above the maximum allowed.`, ar: `المبلغ أكبر من الحد الأقصى المسموح.` }
  }
}

/**
 * Reads typed text as an amount of the given currency.
 *
 *   parseMoney('١٬٢٣٤٫٥٠', 'EGP').money   // { minor: 123450, currency: 'EGP' }
 *   parseMoney('1,234', 'EGP')            // invalid: ambiguous-comma, with the one reading offered as a suggestion
 */
export function parseMoney(input: string, currency: CurrencyCodeInput, options: ParseMoneyOptions = {}): MoneyParseResult {
  const record = requireCurrency(currency)
  const digits = record.minorDigits
  const scale = digits === 0 ? 100 : 1
  const stripped = options.allowCurrencyText === true ? removeCurrencyText(input, record) : null

  const raw: AmountParseResult = parseAmount(stripped ? stripped.text : input, {
    currency: PROXY[digits],
    allowNegative: options.allowNegative ?? false,
    min: options.min == null ? null : options.min * scale,
    max: options.max == null ? null : options.max * scale,
  })
  const steps: ParseStep[] = stripped && stripped.bidi > 0 ? [{ kind: 'bidi', count: stripped.bidi }, ...raw.steps] : raw.steps

  const toMoney = (minor: number): Money<number> => ({ minor: minor / scale, currency: record.code })
  const toCanonical = (canonical: string): string => (digits === 0 ? canonical.replace(/\.00$/, '') : canonical)
  const base = { input, normalized: raw.normalized, currencyText: stripped ? stripped.removed : null, steps }

  let error: AmountError | null = raw.error
  if (digits === 0) {
    // parseAmount ran at two digits. Fraction digits typed for a currency without minor units are an error that
    // it would have reported at this point of its own checks, had it known the real precision.
    const typedFraction = /[.\u066b]\d/.test(raw.normalized)
    const reachedFractionCheck = raw.status === 'valid' || ['too-many-fraction-digits', 'too-large', 'below-min', 'above-max'].includes(raw.error?.code ?? '')
    if (typedFraction && reachedFractionCheck) error = { code: 'too-many-fraction-digits', minorDigits: 0 }
    else if (error?.bound !== undefined) error = { ...error, bound: error.bound / scale }
  }

  if (raw.status === 'empty') return { ...base, status: 'empty', money: null, canonical: null, error: null, message: null, suggestions: [] }
  if (error !== null || raw.minor === null || raw.canonical === null) {
    const failure: AmountError = error ?? { code: 'no-digits' }
    // For a currency without minor units a comma read as a decimal mark with digits after it («1,00») is the
    // typed fraction that «1.00» is rejected for, so it is not offered as a reading either.
    const fractionAfterComma = digits === 0 && /[,\u060c]\d/.test(raw.normalized)
    const suggestions = raw.suggestions
      .filter((s) => s.minor % scale === 0 && !(fractionAfterComma && s.kind === 'comma-as-decimal'))
      .map((s) => ({ kind: s.kind, money: toMoney(s.minor), canonical: toCanonical(s.canonical) }))
    return { ...base, status: 'invalid', money: null, canonical: null, error: failure, message: explainAmountError(failure, record.code), suggestions }
  }
  return { ...base, status: 'valid', money: toMoney(raw.minor), canonical: toCanonical(raw.canonical), error: null, message: null, suggestions: [] }
}
