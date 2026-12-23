/**
 * arabic.number.v1 — exact decimal values.
 *
 * A value is `sign × digits × 10^-scale`, held as a string of digits. No float ever takes part in building,
 * comparing, adding or rounding a value; `toNumber` is the one explicit lossy exit and says when it lost something.
 * Pure: no DOM, no locale data, no `Intl`.
 */

/** An exact decimal number. Plain, frozen, JSON-safe. Build one with {@link decimal} or `parseNumber`. */
export interface Decimal {
  /** -1, 0 or 1. Zero is always 0: there is no negative zero. */
  readonly sign: -1 | 0 | 1
  /** The coefficient in ASCII digits, without leading zeros ("0" for zero). */
  readonly digits: string
  /** How many of the digits are after the decimal point. "12.50" is digits "1250", scale 2. */
  readonly scale: number
}

/** Anything the developer-facing functions accept as a value. A string must be a plain ASCII decimal. */
export type DecimalInput = Decimal | string | number | bigint

/** Names follow `Intl.NumberFormat`'s `roundingMode`. */
export type RoundingMode = 'ceil' | 'floor' | 'expand' | 'trunc' | 'halfCeil' | 'halfFloor' | 'halfExpand' | 'halfTrunc' | 'halfEven'

export const ROUNDING_MODES: readonly RoundingMode[] = ['ceil', 'floor', 'expand', 'trunc', 'halfCeil', 'halfFloor', 'halfExpand', 'halfTrunc', 'halfEven']

export type NumberUsageErrorCode = 'invalid-value' | 'invalid-option' | 'conflicting-separators' | 'rounding-required'

/** Thrown for developer mistakes only (bad options, a value that is not a number). User input never throws. */
export class NumberUsageError extends Error {
  readonly code: NumberUsageErrorCode
  /** What to change in the calling code. */
  readonly fix: string
  constructor(code: NumberUsageErrorCode, problem: string, fix: string) {
    super(`[hayzo/number:${code}] ${problem} Fix: ${fix}`)
    this.name = 'NumberUsageError'
    this.code = code
    this.fix = fix
  }
}

const DIGITS_ONLY = /^[0-9]+$/
const CANONICAL_DIGITS = /^(?:0|[1-9][0-9]*)$/
const PLAIN_DECIMAL = /^([+-]?)(?:([0-9]+)(?:\.([0-9]*))?|\.([0-9]+))$/
const NUMBER_STRING = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:e([+-][0-9]+))?$/

/** Internal constructor: `digits` may carry leading zeros; `scale` digits of it are the fraction. */
export function buildDecimal(negative: boolean, digits: string, scale: number): Decimal {
  const stripped = digits.replace(/^0+(?=[0-9])/, '') || '0'
  const sign: -1 | 0 | 1 = stripped === '0' ? 0 : negative ? -1 : 1
  return Object.freeze({ sign, digits: stripped, scale })
}

export function isDecimal(value: unknown): value is Decimal {
  if (typeof value !== 'object' || value === null) return false
  const v = value as { sign?: unknown; digits?: unknown; scale?: unknown }
  if (v.sign !== -1 && v.sign !== 0 && v.sign !== 1) return false
  if (typeof v.digits !== 'string' || !CANONICAL_DIGITS.test(v.digits)) return false
  if (typeof v.scale !== 'number' || !Number.isInteger(v.scale) || v.scale < 0) return false
  return (v.sign === 0) === (v.digits === '0')
}

/**
 * Builds an exact decimal from developer data.
 * - string: a plain ASCII decimal such as "1250.50", "-0.5", ".5" (scale is kept: "1.50" has scale 2);
 * - bigint: an integer;
 * - number: the shortest decimal that reads back as the same double (what `String(n)` prints) — 0.1 becomes
 *   exactly 0.1, not 0.1000000000000000055…; NaN and ±Infinity throw;
 * - Decimal: returned as is after validation.
 * For text typed or pasted by a person use `parseNumber`, never this.
 */
export function decimal(input: DecimalInput): Decimal {
  if (typeof input === 'string') {
    const m = PLAIN_DECIMAL.exec(input)
    if (!m) {
      throw new NumberUsageError('invalid-value', `"${input}" is not a plain decimal string.`, 'pass ASCII digits with an optional leading sign and one ".", e.g. "1250.50"; for text typed by a person call parseNumber(text).')
    }
    const frac = m[3] ?? m[4] ?? ''
    return buildDecimal(m[1] === '-', (m[2] ?? '') + frac, frac.length)
  }
  if (typeof input === 'bigint') return buildDecimal(input < 0n, (input < 0n ? -input : input).toString(), 0)
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new NumberUsageError('invalid-value', `${String(input)} is not a finite number.`, 'check for NaN/Infinity before formatting, or pass null for "no value".')
    }
    const m = NUMBER_STRING.exec(String(input))
    if (!m) throw new NumberUsageError('invalid-value', `Cannot read the number ${String(input)}.`, 'pass a decimal string instead.')
    const frac = m[3] ?? ''
    let digits = (m[2] ?? '') + frac
    let scale = frac.length - Number(m[4] ?? 0)
    if (scale < 0) {
      digits += '0'.repeat(-scale)
      scale = 0
    }
    return buildDecimal(m[1] === '-', digits, scale)
  }
  if (isDecimal(input)) return input
  throw new NumberUsageError('invalid-value', 'The value is not a Decimal, a decimal string, a finite number or a bigint.', 'build values with decimal("12.5") or take them from parseNumber(text).value.')
}

interface Parts {
  negative: boolean
  integer: string
  fraction: string
}

/** Integer and fraction digit strings. The integer part is never empty. */
export function decimalParts(d: Decimal): Parts {
  const padded = d.digits.padStart(d.scale + 1, '0')
  const cut = padded.length - d.scale
  return { negative: d.sign < 0, integer: padded.slice(0, cut), fraction: padded.slice(cut) }
}

/** Canonical ASCII form: "-1250.50". Reads back with {@link decimal} to an identical value. */
export function toCanonical(d: Decimal): string {
  const p = decimalParts(d)
  return `${p.negative ? '-' : ''}${p.integer}${d.scale > 0 ? '.' + p.fraction : ''}`
}

/** The signed coefficient: the value multiplied by 10^scale. */
export function unscaledValue(d: Decimal): bigint {
  const magnitude = BigInt(d.digits)
  return d.sign < 0 ? -magnitude : magnitude
}

/** Inverse of {@link unscaledValue}. */
export function fromUnscaled(unscaled: bigint, scale: number): Decimal {
  assertDigitCount('scale', scale)
  return buildDecimal(unscaled < 0n, (unscaled < 0n ? -unscaled : unscaled).toString(), scale)
}

const pow10 = (n: number): bigint => 10n ** BigInt(n)

function aligned(a: Decimal, b: Decimal): { a: bigint; b: bigint; scale: number } {
  const scale = Math.max(a.scale, b.scale)
  return { a: unscaledValue(a) * pow10(scale - a.scale), b: unscaledValue(b) * pow10(scale - b.scale), scale }
}

/** Numeric comparison; scale is ignored ("1.50" equals "1.5"). */
export function compareDecimal(a: DecimalInput, b: DecimalInput): -1 | 0 | 1 {
  const x = aligned(decimal(a), decimal(b))
  return x.a < x.b ? -1 : x.a > x.b ? 1 : 0
}

export function addDecimal(a: DecimalInput, b: DecimalInput): Decimal {
  const x = aligned(decimal(a), decimal(b))
  return fromUnscaled(x.a + x.b, x.scale)
}

export function subtractDecimal(a: DecimalInput, b: DecimalInput): Decimal {
  const x = aligned(decimal(a), decimal(b))
  return fromUnscaled(x.a - x.b, x.scale)
}

export function multiplyDecimal(a: DecimalInput, b: DecimalInput): Decimal {
  const x = decimal(a)
  const y = decimal(b)
  return fromUnscaled(unscaledValue(x) * unscaledValue(y), x.scale + y.scale)
}

export function negateDecimal(a: DecimalInput): Decimal {
  const x = decimal(a)
  return buildDecimal(x.sign > 0, x.digits, x.scale)
}

/** Multiplies by 10^places exactly. `shiftDecimal(v, -2)` turns the percent figure 12.5 into the ratio 0.125. */
export function shiftDecimal(a: DecimalInput, places: number): Decimal {
  if (!Number.isInteger(places)) throw new NumberUsageError('invalid-option', `places must be an integer, got ${String(places)}.`, 'pass a whole number of decimal places.')
  const x = decimal(a)
  const scale = x.scale - places
  if (scale >= 0) return buildDecimal(x.sign < 0, x.digits, scale)
  return buildDecimal(x.sign < 0, x.sign === 0 ? '0' : x.digits + '0'.repeat(-scale), 0)
}

/** Raises the scale to at least `minFractionDigits` by appending zeros. Never removes digits. */
export function padDecimal(a: DecimalInput, minFractionDigits: number): Decimal {
  assertDigitCount('minFractionDigits', minFractionDigits)
  const x = decimal(a)
  if (x.scale >= minFractionDigits) return x
  return buildDecimal(x.sign < 0, x.sign === 0 ? '0' : x.digits + '0'.repeat(minFractionDigits - x.scale), minFractionDigits)
}

/** Drops trailing fraction zeros: "1.500" → "1.5", "2.00" → "2". The numeric value is unchanged. */
export function stripTrailingZeros(a: DecimalInput): Decimal {
  const x = decimal(a)
  if (x.scale === 0) return x
  if (x.sign === 0) return buildDecimal(false, '0', 0)
  const zeros = Math.min(x.scale, x.digits.length - x.digits.replace(/0+$/, '').length)
  return zeros === 0 ? x : buildDecimal(x.sign < 0, x.digits.slice(0, x.digits.length - zeros), x.scale - zeros)
}

/**
 * Rounds to `fractionDigits` digits after the point with an explicit mode. A value that already has that many
 * digits or fewer is returned unchanged (its scale is not raised; use {@link padDecimal} for that).
 */
export function roundDecimal(a: DecimalInput, fractionDigits: number, mode: RoundingMode): Decimal {
  assertDigitCount('fractionDigits', fractionDigits)
  if (!ROUNDING_MODES.includes(mode)) {
    throw new NumberUsageError('invalid-option', `Unknown rounding mode "${String(mode)}".`, `use one of ${ROUNDING_MODES.join(', ')}.`)
  }
  const x = decimal(a)
  if (x.scale <= fractionDigits) return x
  const u = unscaledValue(x)
  const divisor = pow10(x.scale - fractionDigits)
  const q = u / divisor
  const r = u % divisor
  if (r === 0n) return fromUnscaled(q, fractionDigits)
  const positive = u > 0n
  const away = positive ? q + 1n : q - 1n
  const twice = (r < 0n ? -r : r) * 2n
  let result: bigint
  switch (mode) {
    case 'trunc':
      result = q
      break
    case 'expand':
      result = away
      break
    case 'ceil':
      result = positive ? away : q
      break
    case 'floor':
      result = positive ? q : away
      break
    default: {
      if (twice > divisor) result = away
      else if (twice < divisor) result = q
      else if (mode === 'halfExpand') result = away
      else if (mode === 'halfTrunc') result = q
      else if (mode === 'halfCeil') result = positive ? away : q
      else if (mode === 'halfFloor') result = positive ? q : away
      else result = q % 2n === 0n ? q : away
    }
  }
  return fromUnscaled(result, fractionDigits)
}

export interface LossyNumber {
  /** The nearest double. */
  value: number
  /** True when the double no longer stands for the same decimal (digits lost, or out of range). */
  lossy: boolean
}

/** The exact decimal expansion of a finite double (every double is a finite decimal). */
function exactDecimalOf(value: number): Decimal {
  let scaled = Math.abs(value)
  let halvings = 0
  while (!Number.isInteger(scaled)) {
    scaled *= 2 // exact: a non-integer double is below 2^53
    halvings++
  }
  const unscaled = BigInt(scaled) * 5n ** BigInt(halvings)
  return fromUnscaled(value < 0 ? -unscaled : unscaled, halvings)
}

/**
 * The explicit lossy conversion to a JavaScript number. `lossy` is false when the double stands for this very
 * decimal: either it is exactly equal (2^60, 0.5), or it is the double JavaScript prints back as the same decimal
 * (0.1, 1250.5). It is true when digits were lost (0.1234567890123456789, 9007199254740993) or the value is out
 * of range (±Infinity).
 */
export function toNumber(a: DecimalInput): LossyNumber {
  const x = decimal(a)
  const value = Number(toCanonical(x))
  if (!Number.isFinite(value)) return { value, lossy: true }
  const lossy = compareDecimal(decimal(value), x) !== 0 && compareDecimal(exactDecimalOf(value), x) !== 0
  return { value, lossy }
}

export function assertDigitCount(name: string, value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 1000) {
    throw new NumberUsageError('invalid-option', `${name} must be a whole number from 0 to 1000, got ${String(value)}.`, `pass ${name} as a non-negative integer or leave it out.`)
  }
}

/** True for a string of ASCII digits only. */
export function isDigitString(text: string): boolean {
  return DIGITS_ONLY.test(text)
}
