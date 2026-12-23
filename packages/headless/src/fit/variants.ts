/** What a shorter wording may leave out, and wordings made from numbers and from free text. */
import { formatMoney, getCurrency, type Money, type MoneyLocale } from '@hayzo/arabic/money'
import { compareDecimal, decimal, formatNumber, multiplyDecimal, roundDecimal, shiftDecimal, stripTrailingZeros, transliterateDigits, type Decimal, type DecimalInput } from '@hayzo/arabic/number'
import { shapeArabic, toPresentationForms } from '@hayzo/arabic/shaping'
import { graphemes } from '@hayzo/arabic/text'
import { FitError } from './errors'

/** One wording of a label. */
export type FitVariant =
  | string
  | {
      readonly text: string
      /** The author vouches that the meaning is the same although the negation is worded away («غير متاح» → «نفد»). */
      readonly keepsMeaning?: boolean
      /** A rounded number stands for the exact one («١٫٢ مليون»). Made by `numberVariants` when the caller allows it. */
      readonly approximate?: boolean
    }

export type RefusalReason =
  /** A number of the full wording is missing or different. */
  | 'drops-number'
  /** A «لا», «غير», «not» … was lost or added. */
  | 'changes-negation'
  | 'empty'

export interface RefusedVariant {
  readonly level: number
  readonly text: string
  readonly reason: RefusalReason
  /** The numbers or negation words concerned. */
  readonly missing: readonly string[]
}

export interface UsableVariant {
  readonly level: number
  readonly text: string
  readonly approximate: boolean
}

const TASHKEEL_AND_MARKS = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640\p{Cf}]/gu
/** Words that turn a sentence around or limit it, with the conjunctions and prepositions written onto them. */
const NEGATION_AR = /^(?:[أوف]?(?:لا|لم|لن|ليس|ليست|ليسوا|لست|لسنا|لسن|مش|مو|إلا|الا|سوى|عدا|ماعدا|ممنوع|ممنوعة|محظور|محظورة|ليسا)|[وف]?[بلك]?(?:غير|عدم)|[وف]?(?:بدون|دون|بلا))$/u
const NEGATION_EN = /^(?:no|not|non|none|never|neither|nor|without|cannot|except|unless|forbidden|prohibited|[a-z]+n['’]t)$/i

const words = (text: string): string[] => text.normalize('NFC').replace(TASHKEEL_AND_MARKS, '').match(/[\p{L}\p{M}\p{N}]+(?:['’.][\p{L}\p{N}]+)*/gu) ?? []

/** Every number written in the text, as plain digits: «١ ٢٣٤٫٥٠» and "1,234.50" are both 1234.50. */
export function numbersIn(text: string): string[] {
  return (
    transliterateDigits(text, 'latn')
      .replace(/(\d)\u066b(?=\d)/g, '$1.')
      .replace(/(\d)[,\u066c\u00a0\u202f](?=\d{3}(?!\d))/g, '$1')
      .match(/\d+(?:\.\d+)?/g) ?? []
  )
}

/** The words that negate, forbid or limit. "No. 5" is a number, not a refusal. */
export function negationsIn(text: string): string[] {
  return words(text.replace(/\bno\.\s*(?=[\d#])/gi, '')).filter((word) => NEGATION_AR.test(word) || NEGATION_EN.test(word))
}

function missingFrom(full: readonly string[], shown: readonly string[]): string[] {
  const left = [...shown]
  return full.filter((item) => {
    const at = left.indexOf(item)
    if (at < 0) return true
    left.splice(at, 1)
    return false
  })
}

/** Words of the full wording that the shown one does not say. */
export const lostWords = (full: string, shown: string): string[] => missingFrom(words(full), words(shown))

/**
 * Sorts wordings into those that may stand for the first one and those that may not. The engine runs it on every
 * call and never shows a refused wording; run it in a test of your label catalogue to find them early.
 */
export function reviewVariants(variants: readonly FitVariant[]): { usable: UsableVariant[]; refused: RefusedVariant[] } {
  const first = variants[0]
  const full = typeof first === 'string' ? first : first?.text
  if (typeof full !== 'string' || full.trim() === '') {
    throw new FitError('invalid-variants', 'A label needs its full wording first.', `Write ['المبلغ المستحق شامل الضريبة', 'المبلغ المستحق', 'المستحق'], longest first.`, 'تبدأ صيغ العنوان بصيغته الكاملة، ثم الأقصر فالأقصر.')
  }
  const usable: UsableVariant[] = [{ level: 0, text: full, approximate: typeof first === 'object' && first.approximate === true }]
  const refused: RefusedVariant[] = []
  if (variants.length === 1) return { usable, refused }
  const numbers = numbersIn(full)
  const negations = negationsIn(full)
  for (let level = 1; level < variants.length; level++) {
    const variant = variants[level] as FitVariant
    const { text, keepsMeaning = false, approximate = false } = typeof variant === 'string' ? { text: variant } : (variant ?? { text: '' })
    if (typeof text !== 'string' || text.trim() === '') {
      refused.push({ level, text: String(text ?? ''), reason: 'empty', missing: [] })
      continue
    }
    const lostNumbers = approximate ? [] : missingFrom(numbers, numbersIn(text))
    if (lostNumbers.length > 0) {
      refused.push({ level, text, reason: 'drops-number', missing: lostNumbers })
      continue
    }
    const now = negationsIn(text)
    if (!keepsMeaning && now.length !== negations.length) {
      const changed = now.length < negations.length ? missingFrom(negations, now) : missingFrom(now, negations)
      refused.push({ level, text, reason: 'changes-negation', missing: changed })
      continue
    }
    usable.push({ level, text, approximate })
  }
  return { usable, refused }
}

// ------------------------------------------------------------------------------------------------ numbers

type Numerals = 'latn' | 'arab' | 'arabext'

export interface NumberVariantOptions {
  numerals?: Numerals
  /** 'ar' (default) or 'en'. */
  locale?: string
  /** Allow a rounded short form after the exact one («١٫٢ مليون»). Default false. */
  compact?: boolean
}

const UNITS: readonly (readonly [power: number, ar: string, few: string, en: string])[] = [
  [3, 'ألف', 'آلاف', 'K'],
  [6, 'مليون', 'ملايين', 'M'],
  [9, 'مليار', 'مليارات', 'B'],
  [12, 'تريليون', 'تريليونات', 'T'],
]
const NBSP = '\u00a0'

function languageOf(locale: string | undefined): 'ar' | 'en' {
  const value = locale ?? 'ar'
  if (/^ar\b/i.test(value)) return 'ar'
  if (/^en\b/i.test(value)) return 'en'
  throw new FitError('invalid-option', `locale: ${JSON.stringify(locale)} is not supported.`, `Use 'ar' or 'en'.`, `اللغة غير مدعومة. المتاح: 'ar' أو 'en'.`)
}

const magnitudeOf = (d: Decimal): Decimal => (d.sign < 0 ? { ...d, sign: 1 } : d)

/** «1.2 مليون» without its sign, or null below one thousand. One decimal under a hundred units, none above. */
function compactBody(value: Decimal, numerals: Numerals, language: 'ar' | 'en'): { text: string; exact: boolean } | null {
  const size = magnitudeOf(value)
  if (compareDecimal(size, 1000) < 0) return null
  for (let k = 0; k < UNITS.length; k++) {
    const [power, one, few, short] = UNITS[k] as (typeof UNITS)[number]
    const scaled = shiftDecimal(size, -power)
    const rounded = stripTrailingZeros(roundDecimal(scaled, compareDecimal(scaled, 100) < 0 ? 1 : 0, 'halfExpand'))
    // 999,950 is «1 مليون», not «1000 ألف».
    if (compareDecimal(rounded, 1000) >= 0 && k < UNITS.length - 1) continue
    const plural = rounded.scale === 0 && compareDecimal(rounded, 3) >= 0 && compareDecimal(rounded, 10) <= 0
    const number = formatNumber(rounded, { numerals })
    return { text: language === 'ar' ? `${number}${NBSP}${plural ? few : one}` : `${number}${short}`, exact: compareDecimal(shiftDecimal(rounded, power), size) === 0 }
  }
  return null
}

const RLI = '\u2067'
const LRI = '\u2066'
const PDI = '\u2069'

/** The exact number, then its compact form when `compact` allows it: 1234567 → «1,234,567», «1.2 مليون». */
export function numberVariants(value: DecimalInput, options: NumberVariantOptions = {}): FitVariant[] {
  const { numerals = 'latn', compact = false } = options
  const language = languageOf(options.locale)
  const exact = decimal(value)
  const variants: FitVariant[] = [formatNumber(exact, { numerals, isolate: true })]
  const body = compact ? compactBody(exact, numerals, language) : null
  if (body) variants.push({ text: `${language === 'ar' ? RLI : LRI}${exact.sign < 0 ? (language === 'ar' ? '\u200e-' : '-') : ''}${body.text}${PDI}`, approximate: true })
  return variants
}

export interface MoneyVariantOptions extends NumberVariantOptions {
  /**
   * What the amount is for. 'payable' (default): somebody pays, receives or is owed it, so every digit stays, always.
   * 'statistic': a figure in a report or a chart, which `compact: true` may round.
   */
  purpose?: 'payable' | 'statistic'
  /** The currency is written next to it (a column header, a caption), so the symbol may go before anything else. */
  currencyShown?: boolean
}

/** An amount with its symbol, then without it when the currency is shown elsewhere, then compact for a statistic. */
export function moneyVariants(amount: Money, options: MoneyVariantOptions = {}): FitVariant[] {
  const { purpose = 'payable', numerals = 'latn', compact = false, currencyShown = false } = options
  if (purpose !== 'payable' && purpose !== 'statistic') throw new FitError('invalid-option', `purpose: ${JSON.stringify(purpose)} is unknown.`, `Use 'payable' or 'statistic'.`, `الغرض غير معروف. المتاح: 'payable' أو 'statistic'.`)
  if (compact && purpose !== 'statistic') {
    throw new FitError('compact-payable', 'A compact form was asked for an amount that is paid.', `Drop compact, or say purpose: 'statistic' when nobody pays or receives this figure.`, `طُلبت صيغة مختصرة لمبلغ يُدفع. يُحذف الخيار compact، أو يُحدَّد purpose: 'statistic' حين يكون الرقم إحصائيًّا لا يدفعه أحد.`)
  }
  const language = languageOf(options.locale)
  const locale: MoneyLocale = language === 'en' ? 'en-US' : /-SA$/i.test(options.locale ?? '') ? 'ar-SA' : 'ar-EG'
  const base = numerals === 'latn' ? 'latn' : 'arab'
  const written = (symbol: 'symbol' | 'none', value: Money = amount) => {
    const text = formatMoney(value, { locale, numerals: base, symbol, isolate: true })
    return numerals === 'arabext' ? transliterateDigits(text, 'arabext') : text
  }
  const variants: FitVariant[] = [written('symbol')]
  if (currencyShown) variants.push(written('none'))
  if (compact) {
    const value = multiplyDecimal(BigInt(amount.minor), shiftDecimal(1, -(getCurrency(amount.currency)?.minorDigits ?? 0)))
    const body = compactBody(value, numerals, language)
    // The formatter's own sign, symbol and isolates around the short number.
    if (body) for (const symbol of currencyShown ? (['symbol', 'none'] as const) : (['symbol'] as const)) variants.push({ text: written(symbol).replace(/[0-9\u0660-\u0669\u06f0-\u06f9][0-9\u0660-\u0669\u06f0-\u06f9.,\u066b\u202f]*/, body.text), approximate: true })
  }
  return variants
}

// ---------------------------------------------------------------------------------------------- free text

export interface CutOptions {
  /** 'word' (default): between words only. 'letters': also inside a word, where two letters do not join. */
  at?: 'word' | 'letters'
  /** Default 60. Long text gets this many evenly spread wordings instead of one per place. */
  most?: number
}

/**
 * Shorter wordings of text nobody wrote variants for (a customer's name, an address), ending in «…». This is the last
 * resort: a wording by a person is always better. A cut never falls inside a grapheme or between two joined letters,
 * and stops before it would lose a number or a negation.
 */
export function cutVariants(text: string, options: CutOptions = {}): FitVariant[] {
  const { at = 'word', most = 60 } = options
  // Cutting between a control and its closer would change the direction of what is left.
  if (typeof text !== 'string' || /[\u202a-\u202e\u2066-\u2069]/.test(text)) return [text]
  const shaped = shapeArabic(text)
  const inWords = at === 'letters' && shaped.unshaped.length === 0
  const places: number[] = []
  let offset = 0
  let previous = ''
  for (const cluster of graphemes(text)) {
    if (offset > 0 && !/^\s/u.test(previous)) {
      const between = /^\s/u.test(cluster)
      if (between || (inWords && toPresentationForms(text.slice(0, offset)) + toPresentationForms(text.slice(offset)) === shaped.text)) places.push(offset)
    }
    previous = cluster
    offset += cluster.length
  }
  const numbers = numbersIn(text)
  const negations = negationsIn(text)
  const wordings: string[] = []
  for (const place of places.reverse()) {
    const kept = text.slice(0, place).replace(/[\s\p{P}]+$/u, '')
    if (kept === '') break
    if (missingFrom(numbers, numbersIn(kept)).length > 0 || negationsIn(kept).length !== negations.length) break
    const wording = `${kept}…`
    if (wording !== wordings[wordings.length - 1]) wordings.push(wording)
  }
  const every = Math.max(1, wordings.length / Math.max(1, most))
  const spread: string[] = []
  for (let k = every; k <= wordings.length + 1e-9; k += every) spread.push(wordings[Math.min(wordings.length, Math.round(k)) - 1] as string)
  return [text, ...spread]
}
