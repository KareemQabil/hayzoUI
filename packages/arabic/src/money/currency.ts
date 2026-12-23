/**
 * arabic.money.v1 — currency lookup over the generated table.
 *
 * The table (../generated/currencies.ts) holds every currency the research corpus has. A code that is not in it
 * is reported as unknown; nothing about it is guessed.
 */
import { CURRENCY_CODES, CURRENCY_TABLE, type CurrencyRecord, type KnownCurrencyCode } from '../generated/currencies'
import { fail, show } from './errors'

/** A known code (with completion in the editor) or any other three-letter ISO 4217 code. */
export type CurrencyCodeInput = KnownCurrencyCode | (string & {})

const CODE_SHAPE = /^[A-Z]{3}$/

export function isCurrencyCodeShape(code: unknown): code is string {
  return typeof code === 'string' && CODE_SHAPE.test(code)
}

export function isKnownCurrency(code: unknown): code is KnownCurrencyCode {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(CURRENCY_TABLE, code)
}

/** The corpus record of a currency, or null when the corpus does not have it. */
export function getCurrency(code: string): CurrencyRecord | null {
  return isKnownCurrency(code) ? CURRENCY_TABLE[code] : null
}

/** The record, or a MoneyError('unknown-currency') that lists what is known. */
export function requireCurrency(code: string): CurrencyRecord {
  const record = getCurrency(code)
  if (record) return record
  return fail(
    'unknown-currency',
    {
      message: `Currency ${show(code)} is not in the currency table, so its minor digits, names and symbols are unknown.`,
      fix: `Use one of: ${CURRENCY_CODES.join(', ')}. Arithmetic (add, allocate, splitTax, …) works with any three-letter code; formatting, parsing and words need a known one.`,
    },
    {
      message: `العملة ${show(code)} غير موجودة في جدول العملات، فعدد خاناتها العشرية وأسماؤها ورموزها غير معروفة.`,
      fix: `استخدم أحد الرموز: ${CURRENCY_CODES.join('، ')}. العمليات الحسابية تعمل مع أي رمز من ثلاثة أحرف، أما التنسيق والقراءة والتفقيط فتحتاج عملة معروفة.`,
    },
  )
}

/**
 * The Arabic abbreviation as this library writes it by default: CLDR's abbreviation without its final dot and
 * without the trailing U+200F («ج.م», where CLDR has «ج.م.» + U+200F). This is the form the existing
 * `CURRENCIES` table of ../amount.ts uses. A symbol with no Arabic letter in it is returned unchanged.
 */
export function plainArabicSymbol(cldrSymbol: string): string {
  if (!/[\u0621-\u064a]/.test(cldrSymbol)) return cldrSymbol
  return cldrSymbol.replace(/\u200f$/, '').replace(/\.$/, '')
}
