/**
 * arabic.money.v1 — errors.
 *
 * Misuse by the developer (a float where minor units are expected, two currencies in one sum, a region this
 * release does not cover) throws a MoneyError: a typed code, what is wrong, and how to fix it, in English and in
 * Arabic. Text typed by a user never throws: parseMoney returns a result object instead.
 */
export type MoneyErrorCode =
  | 'invalid-money'
  | 'invalid-minor'
  | 'invalid-currency'
  | 'unknown-currency'
  | 'currency-mismatch'
  | 'unsafe-result'
  | 'invalid-ratio'
  | 'invalid-rounding'
  | 'invalid-rate'
  | 'empty-sum'
  | 'unsupported-locale'
  | 'invalid-option'
  | 'words-unsupported-currency'
  | 'words-out-of-range'

export interface MoneyErrorText {
  /** What is wrong. */
  message: string
  /** How to fix it. */
  fix: string
}

export class MoneyError extends Error {
  readonly code: MoneyErrorCode
  /** How to fix it, in English. `message` holds what is wrong followed by this fix. */
  readonly fix: string
  /** The same explanation in Arabic. */
  readonly ar: MoneyErrorText
  /** The same explanation in English, split like `ar`. */
  readonly en: MoneyErrorText

  constructor(code: MoneyErrorCode, en: MoneyErrorText, ar: MoneyErrorText) {
    super(`[@hayzo/arabic/money:${code}] ${en.message} ${en.fix}`)
    this.name = 'MoneyError'
    this.code = code
    this.fix = en.fix
    this.en = en
    this.ar = ar
  }
}

/** Shows a value in an error message without throwing on bigint or on a cyclic object. */
export function show(value: unknown): string {
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return String(value)
  if (Array.isArray(value)) return `[${value.map(show).join(', ')}]`
  return Object.prototype.toString.call(value)
}

export function fail(code: MoneyErrorCode, en: MoneyErrorText, ar: MoneyErrorText): never {
  throw new MoneyError(code, en, ar)
}
