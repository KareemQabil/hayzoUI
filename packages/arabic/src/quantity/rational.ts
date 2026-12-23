/**
 * Exact rational numbers for quantities. «تلت كيلو» is one third, which no decimal and no float can hold.
 * The public shape is two integer strings, so a value survives JSON; arithmetic runs on BigInt.
 */
import { fromUnscaled, toCanonical, unscaledValue, type Decimal } from '../number/decimal'

/** `num / den` in lowest terms, `den` positive. ASCII integer strings: JSON-safe and exact. */
export interface Rational {
  readonly num: string
  readonly den: string
}

/** Working form. */
export interface Ratio {
  n: bigint
  d: bigint
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a
  let y = b < 0n ? -b : b
  while (y > 0n) [x, y] = [y, x % y]
  return x === 0n ? 1n : x
}

export function ratio(n: bigint, d: bigint = 1n): Ratio {
  if (d === 0n) throw new RangeError('[hayzo/quantity] a rational cannot have denominator 0. Fix: pass a non-zero denominator.')
  const g = gcd(n, d)
  return d < 0n ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g }
}

export const addRatio = (a: Ratio, b: Ratio): Ratio => ratio(a.n * b.d + b.n * a.d, a.d * b.d)
export const subRatio = (a: Ratio, b: Ratio): Ratio => ratio(a.n * b.d - b.n * a.d, a.d * b.d)
export const mulRatio = (a: Ratio, b: Ratio): Ratio => ratio(a.n * b.n, a.d * b.d)
export const cmpRatio = (a: Ratio, b: Ratio): -1 | 0 | 1 => {
  const l = a.n * b.d
  const r = b.n * a.d
  return l < r ? -1 : l > r ? 1 : 0
}

export const fromDecimal = (d: Decimal): Ratio => ratio(unscaledValue(d), 10n ** BigInt(d.scale))
export const toRational = (r: Ratio): Rational => ({ num: r.n.toString(), den: r.d.toString() })
export const toRatio = (r: Rational): Ratio => ratio(BigInt(r.num), BigInt(r.den))

/** Builds a {@link Rational} in lowest terms: `rational(6, 4)` is `{ num: '3', den: '2' }`. Integers only. */
export function rational(num: bigint | number | string, den: bigint | number | string = 1n): Rational {
  return toRational(ratio(BigInt(num), BigInt(den)))
}

/** -1, 0 or 1, exactly. */
export function compareRational(a: Rational, b: Rational): -1 | 0 | 1 {
  return cmpRatio(toRatio(a), toRatio(b))
}

/** The value as a plain decimal string («3.5»), or null when its decimal expansion never ends (one third). */
export function rationalToDecimal(value: Rational): string | null {
  const { n, d } = toRatio(value)
  let rest = d
  let twos = 0
  let fives = 0
  while (rest % 2n === 0n) {
    rest /= 2n
    twos++
  }
  while (rest % 5n === 0n) {
    rest /= 5n
    fives++
  }
  if (rest !== 1n) return null
  const scale = Math.max(twos, fives)
  return toCanonical(fromUnscaled((n * 10n ** BigInt(scale)) / d, scale))
}
