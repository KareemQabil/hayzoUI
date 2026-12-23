/**
 * Exact fractions. A value keeps its remainder until a rounding step removes it, so «rounding» is always a step
 * somebody wrote and never something the arithmetic did by itself.
 */
import { money, multiplyByRatio, type RoundingMode } from '@hayzo/arabic/money'
import { fromUnscaled, type Decimal } from '@hayzo/arabic/number'

/** `n / d`, reduced, `d > 0`. `currency` is null for a plain number; for money the unit is one minor unit. */
export interface Exact {
  readonly n: bigint
  readonly d: bigint
  readonly currency: string | null
}

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a
  while (b !== 0n) [a, b] = [b, a % b]
  return a
}

/** `d` must be positive. */
export function exact(n: bigint, d: bigint, currency: string | null): Exact {
  if (d === 1n) return { n, d, currency }
  const g = gcd(n, d)
  return { n: n / g, d: d / g, currency }
}

export function add(a: Exact, b: Exact): Exact {
  return a.d === b.d ? exact(a.n + b.n, a.d, a.currency) : exact(a.n * b.d + b.n * a.d, a.d * b.d, a.currency)
}

export const negate = (a: Exact): Exact => ({ n: -a.n, d: a.d, currency: a.currency })
export const subtract = (a: Exact, b: Exact): Exact => add(a, negate(b))
export const same = (a: Exact, b: Exact): boolean => a.n === b.n && a.d === b.d && a.currency === b.currency
export const compare = (a: Exact, b: Exact): number => {
  const x = a.n * b.d
  const y = b.n * a.d
  return x < y ? -1 : x > y ? 1 : 0
}

/** The multiple of `step` that `mode` picks. The rounding itself is the money module's, so there is one rule set. */
export function roundTo(a: Exact, stepN: bigint, stepD: bigint, mode: RoundingMode): Exact {
  const units = multiplyByRatio(money(a.n * stepD, 'XXX'), 1n, a.d * stepN, mode).minor
  return exact(units * stepN, stepD, a.currency)
}

/** The decimal that equals `n / d`, or null when the fraction never ends (1/3) or needs more than 18 places. */
export function terminating(n: bigint, d: bigint): Decimal | null {
  for (let scale = 0, factor = 1n; scale <= 18; scale++, factor *= 10n) {
    if ((n * factor) % d === 0n) return fromUnscaled((n * factor) / d, scale)
  }
  return null
}

/** For documents: "12", "-7/3". */
export const ratioText = (a: Exact): string => (a.d === 1n ? String(a.n) : `${a.n}/${a.d}`)
