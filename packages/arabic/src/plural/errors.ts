import type { PluralCategory } from './rules'

export type PluralErrorCode = 'unsupported-locale' | 'missing-plural-form' | 'invalid-number' | 'invalid-count' | 'invalid-option'

/**
 * Thrown for developer mistakes (never for user input). `code` is stable; `message` (English) and `messageAr`
 * each say what is wrong and how to fix it; `fix` is the English fix on its own.
 */
export class PluralError extends Error {
  readonly code: PluralErrorCode
  readonly fix: string
  readonly messageAr: string
  /** For `missing-plural-form`: the categories the locale requires that were not supplied. */
  readonly missing: readonly PluralCategory[]
  constructor(code: PluralErrorCode, what: string, fix: string, messageAr: string, missing: readonly PluralCategory[] = []) {
    super(`[hayzo/plural:${code}] ${what} ${fix}`)
    this.name = 'PluralError'
    this.code = code
    this.fix = fix
    this.messageAr = messageAr
    this.missing = missing
  }
}

/** A value named in an error message. Never throws: JSON.stringify does for a BigInt and returns undefined for a symbol. */
export function describeValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'symbol' || typeof value === 'function' || value === undefined) return String(typeof value)
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return Object.prototype.toString.call(value)
  }
}
