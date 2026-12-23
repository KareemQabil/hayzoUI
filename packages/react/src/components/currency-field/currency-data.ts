/** Currency facts the field needs, read from the table of @hayzo/arabic/money. Pure. */
import { CURRENCIES, type AmountError, type CurrencyCode } from '@hayzo/arabic'
import { amountErrorMessage, format } from '@hayzo/arabic/messages'
import { CURRENCY_CODES, CURRENCY_TABLE, explainAmountError, formatMoney, plainArabicSymbol, type CurrencyRecord, type Money } from '@hayzo/arabic/money'
import { shiftDecimal, toCanonical } from '@hayzo/arabic/number'
import type { NumericInputError, PasteReport } from '@hayzo/headless/numeric-input'
import type { NumericEnvironment } from '../number-field/environment'
import { numberMessage } from '../number-field/numeric-messages'

/** The figure "1250.50" of a currency with two minor digits → 125050. Exact: the engine already limits the digits. */
export function minorOf(canonical: string, record: CurrencyRecord): number {
  return Number(toCanonical(shiftDecimal(canonical, record.minorDigits)))
}

export function symbolOf(record: CurrencyRecord, language: 'ar' | 'en'): string {
  return language === 'ar' ? plainArabicSymbol(record.symbol.ar) : record.symbol.en
}

const MARKS = /[\p{M}\u0640\u200e\u200f\u061c\u2066-\u2069]/gu
const fold = (text: string): string => text.replace(MARKS, '').replace(/^[\s.:]+|[\s.:]+$/gu, '').toUpperCase()

interface Writings {
  /** Code, symbols, name and counted names, whole. */
  exact: ReadonlySet<string>
  /** The unit word of each Arabic name without its ending: «دولار» also opens «دولارًا», «دولارات» and «دولارين». */
  stems: readonly string[]
}

function writings(record: CurrencyRecord): Writings {
  const names = [record.name.ar, record.name.en, ...Object.values(record.countForms.ar ?? {}), ...Object.values(record.countForms.en)].map(fold)
  const symbols = [record.code, record.symbol.ar, record.symbol.en, record.narrowSymbol?.ar, record.narrowSymbol?.en, record.variantSymbol].filter((s): s is string => typeof s === 'string').map(fold)
  // Arabic only: «دولار» names a currency, the "United" of an English name does not.
  const stems = names.filter((name) => /^[\u0621-\u064a]/.test(name)).map((name) => name.split(/\s+/)[0]!.replace(/[اة]$/, ''))
  return { exact: new Set([...symbols, ...names].filter(Boolean)), stems: [...new Set(stems)].filter((stem) => stem.length >= 3) }
}
const known = new Map<string, Writings>()
function names(code: (typeof CURRENCY_CODES)[number], text: string): boolean {
  const own = known.get(code) ?? writings(CURRENCY_TABLE[code])
  known.set(code, own)
  return own.exact.has(text) || (!/\s/.test(text) && own.stems.some((stem) => text.startsWith(stem)))
}

/** «بالدولار», «الجنيه الإسترليني»: the article, with or without its preposition, is not part of the name. */
const bare = (text: string): string => text.split(/\s+/).map((word) => word.replace(/^(?:[وفبك]?ال|و?لل)(?=\p{L}{2})/u, '')).join(' ')

/**
 * The text of another currency next to a pasted number («٥٠ دولار», "50 USD" in a field of pounds), or null.
 * A word that this currency uses too («جنيه», «ريال», "$") is this currency.
 */
export function foreignCurrencyIn(report: PasteReport, record: CurrencyRecord): string | null {
  const other = (text: string) => !names(record.code, text) && CURRENCY_CODES.some((code) => code !== record.code && names(code, text))
  const foreign = (text: string) => other(text) || other(bare(text))
  for (const side of [report.leading, report.trailing]) {
    const phrase = fold(side)
    if (phrase === '' || names(record.code, phrase)) continue
    if (foreign(phrase) || phrase.split(/\s+/).some((word) => foreign(fold(word)))) return side.trim()
  }
  return null
}

/** The sentence for an amount error in this currency. */
export function amountMessage(error: NumericInputError, record: CurrencyRecord, env: NumericEnvironment): string {
  const { code } = error
  if (code === 'percent-not-allowed' || code === 'too-short' || code === 'too-long') return numberMessage(error, env, (bound) => bound)
  const bound = error.bound === undefined ? undefined : minorOf(error.bound, record)
  const amount: AmountError = { code, ...(error.char !== undefined ? { char: error.char } : {}), ...(bound !== undefined ? { bound } : {}), minorDigits: record.minorDigits }
  const options = { locale: env.language, numerals: env.messageNumerals }
  // The catalogue writes amounts of three currencies; the others get the same facts from the money module.
  if (Object.hasOwn(CURRENCIES, record.code)) return amountErrorMessage(amount, { ...options, currency: record.code as CurrencyCode })
  if (bound !== undefined && (code === 'below-min' || code === 'above-max')) {
    const written = formatMoney({ minor: bound, currency: record.code } as Money<number>, { locale: env.language === 'ar' ? 'ar-EG' : 'en-US', numerals: env.messageNumerals })
    return code === 'below-min' ? format('min', { min: written }, options) : format('max', { max: written }, options)
  }
  return explainAmountError(amount, record.code)[env.language]
}

export function requiredAmountMessage(env: NumericEnvironment): string {
  return format('amount.required', null, { locale: env.language, numerals: env.messageNumerals })
}
