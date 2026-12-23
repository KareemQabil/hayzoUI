import { CURRENCIES, parseAmount, type CurrencyCode } from '@hayzo/arabic'
import { decidedExpectation } from '../../decisions'
import type { FixtureCase, ReadyAdapter, Skip } from '../../types'

interface AmountInput {
  text: string
  currency?: string
  kind?: string
  allowNegative?: boolean
}
type AmountExpected = { status: string; minor?: number | null; canonical?: string; error?: string; suggestions?: string[] }

const input = (c: FixtureCase) => c.input as AmountInput
/** Own keys only: `'constructor' in CURRENCIES` is true, and "constructor" is not a currency. */
const isKnownCurrency = (code: unknown): code is CurrencyCode => typeof code === 'string' && Object.hasOwn(CURRENCIES, code)

/**
 * Both amount sets run against `parseAmount` of the flat amount module.
 *
 * Input mapping     `{ text, currency, allowNegative }` → `parseAmount(text, { currency, allowNegative })`.
 * Result reshaping  only the keys the expectation states are compared: `status`, `minor`, `canonical`, the error
 *                   as its code, and suggestions as their canonical strings (the function returns objects).
 * Decisions         three expectations are replaced by ADR 0011, listed in ../../decisions.ts.
 * Comparison        deep equality. A thrown exception is a failure, never a skip.
 */
export function amountAdapter(set: string): ReadyAdapter {
  return {
    kind: 'ready',
    set,
    module: 'amount',
    functions: ['parseAmount'],
    skip(c): Skip | null {
      const { currency, kind } = input(c)
      if (isKnownCurrency(currency)) return null
      return {
        reason: 'needs-module',
        detail: currency === undefined ? `input is a ${kind ?? 'non-currency'} value; parseAmount parses currency amounts only` : `currency ${currency} is not in the CURRENCIES table of the amount module (EGP, SAR, KWD)`,
      }
    },
    run(c) {
      const { text, currency, allowNegative } = input(c)
      const expected = decidedExpectation(c.id, c.expected) as AmountExpected
      const result = parseAmount(text, { currency: currency as CurrencyCode, allowNegative })
      const actual: Record<string, unknown> = { status: result.status }
      if ('minor' in expected) actual.minor = result.minor
      if ('canonical' in expected) actual.canonical = result.canonical
      if ('error' in expected) actual.error = result.error?.code
      if ('suggestions' in expected) actual.suggestions = result.suggestions.map((s) => s.canonical)
      return actual
    },
    expected: (c) => decidedExpectation(c.id, c.expected),
  }
}
