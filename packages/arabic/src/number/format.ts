/**
 * arabic.number.v1 — display form of an exact decimal.
 *
 * - Never rounds unless told how: `maxFractionDigits` requires `rounding`.
 * - Arabic-Indic and Extended Arabic-Indic output groups with U+202F and uses «٫» for the decimal, for the reason
 *   given at `formatAmount` (`../amount`): «٬» and «٫» look the same in common Arabic UI fonts, and an ASCII space
 *   between two digit groups reverses their order on screen.
 * - No invisible marks are added by default. `isolate: true` wraps the text in U+2066 … U+2069 for plain-text
 *   destinations where the caller cannot use `<bdi>` / `dir="ltr"`.
 */
import { NNBSP } from '../digits'
import { NumberUsageError, assertDigitCount, decimal, decimalParts, padDecimal, roundDecimal, type DecimalInput, type RoundingMode } from './decimal'
import { separatorConvention } from './parse'

/** Display numerals. `arabext` (۰-۹) is the Persian/Urdu digit set; it is always accepted on input. */
export type NumberNumerals = 'latn' | 'arab' | 'arabext'

export const NUMBER_NUMERALS: readonly NumberNumerals[] = ['latn', 'arab', 'arabext']

export interface NumberSymbols {
  /** Code point of the digit zero. */
  zero: number
  decimal: string
  group: string
  percent: string
  minus: string
  plus: string
}

/**
 * Symbols written by `formatNumber`. `arab` decimal and percent agree with CLDR 49 (`ar`, numbering system arab);
 * the U+202F group is this project's decision (CLDR has «٬»). `arabext` reuses the `arab` symbols: CLDR provides
 * no `arabext` symbols for Arabic locales, so that row is a convention of this library and needs review.
 */
export const NUMBER_SYMBOLS: Readonly<Record<NumberNumerals, NumberSymbols>> = Object.freeze({
  latn: Object.freeze({ zero: 0x30, decimal: '.', group: ',', percent: '%', minus: '-', plus: '+' }),
  arab: Object.freeze({ zero: 0x0660, decimal: '\u066b', group: NNBSP, percent: '\u066a', minus: '-', plus: '+' }),
  arabext: Object.freeze({ zero: 0x06f0, decimal: '\u066b', group: NNBSP, percent: '\u066a', minus: '-', plus: '+' }),
})

const ANY_DIGIT = /[0-9\u0660-\u0669\u06f0-\u06f9]/g

/**
 * Rewrites every digit of the three systems in the requested numerals. One character in, one character out,
 * so caret offsets stay valid. Nothing else is touched.
 */
export function transliterateDigits(text: string, numerals: NumberNumerals): string {
  const zero = symbolsFor(numerals).zero
  return text.replace(ANY_DIGIT, (ch) => {
    const code = ch.charCodeAt(0)
    const digit = code <= 0x39 ? code - 0x30 : code <= 0x0669 ? code - 0x0660 : code - 0x06f0
    return String.fromCharCode(zero + digit)
  })
}

function symbolsFor(numerals: NumberNumerals): NumberSymbols {
  // Own keys only: "constructor" or "toString" must not find something on Object.prototype.
  const s = Object.hasOwn(NUMBER_SYMBOLS, numerals) ? (NUMBER_SYMBOLS as Partial<Record<string, NumberSymbols>>)[numerals] : undefined
  if (!s) throw new NumberUsageError('invalid-option', `Unknown numerals ${JSON.stringify(numerals)}.`, 'use "latn", "arab" or "arabext".')
  return s
}

interface FormatNumberBase {
  /** Default "latn". Display preference only; it never changes the value. */
  numerals?: NumberNumerals
  /** Default true: groups of three in the integer part. */
  grouping?: boolean
  /** Pads the fraction with zeros up to this many digits. */
  minFractionDigits?: number
  /** Appends the percent sign («٪» for arab/arabext). The value is printed as is, not multiplied by 100. */
  percent?: boolean
  /** Default "auto" (minus only). "always" also writes "+", "exceptZero" writes no sign on zero, "never" none. */
  signDisplay?: 'auto' | 'always' | 'exceptZero' | 'never'
  /** Latin digits only: "," writes 1.250,50. Pass the same pin to `parseNumber` to read the text back. */
  decimalSeparator?: '.' | ','
  /** Latin digits only: the same pin said the other way round. */
  groupSeparator?: ',' | '.'
  /** Wraps the output in LRI … PDI (U+2066, U+2069) so it keeps its order inside any plain text. */
  isolate?: boolean
}

/** `maxFractionDigits` and `rounding` come together: this library never picks a rounding mode for you. */
export type FormatNumberOptions = FormatNumberBase & ({ maxFractionDigits?: undefined; rounding?: RoundingMode } | { maxFractionDigits: number; rounding: RoundingMode })

/**
 * Formats an exact value for display. `null`/`undefined` (no value) gives ''.
 *
 * ```ts
 * formatNumber('1250.5', { numerals: 'arab' })                       // "١ ٢٥٠٫٥" (U+202F between groups)
 * formatNumber('2.345', { maxFractionDigits: 2, rounding: 'halfEven' }) // "2.34"
 * ```
 */
export function formatNumber(value: DecimalInput | null | undefined, options: FormatNumberOptions = {}): string {
  const numerals = options.numerals ?? 'latn'
  const symbols = symbolsFor(numerals)
  const convention = separatorConvention(options)
  const min = options.minFractionDigits ?? 0
  assertDigitCount('minFractionDigits', min)
  const max = options.maxFractionDigits
  if (max !== undefined) {
    assertDigitCount('maxFractionDigits', max)
    if (options.rounding === undefined) {
      throw new NumberUsageError('rounding-required', 'maxFractionDigits was given without a rounding mode.', 'add rounding: "halfEven" (or "halfExpand", "trunc", "floor", "ceil", …), or remove maxFractionDigits to print every digit.')
    }
    if (min > max) throw new NumberUsageError('invalid-option', `minFractionDigits (${min}) is greater than maxFractionDigits (${max}).`, 'make minFractionDigits less than or equal to maxFractionDigits.')
  }
  if (value === null || value === undefined) return ''

  let d = decimal(value)
  if (max !== undefined && options.rounding !== undefined) d = roundDecimal(d, max, options.rounding)
  d = padDecimal(d, min)

  const parts = decimalParts(d)
  const comma = numerals === 'latn' && convention === 'comma'
  const groupChar = comma ? '.' : symbols.group
  const decimalChar = comma ? ',' : symbols.decimal
  const integer = options.grouping === false ? parts.integer : parts.integer.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, '\u0001')
  const signDisplay = options.signDisplay ?? 'auto'
  let sign = ''
  if (signDisplay !== 'never') {
    if (d.sign < 0) sign = symbols.minus
    else if (signDisplay === 'always' || (signDisplay === 'exceptZero' && d.sign > 0)) sign = symbols.plus
  }
  const body = transliterateDigits(integer, numerals).replace(/\u0001/g, groupChar) + (d.scale > 0 ? decimalChar + transliterateDigits(parts.fraction, numerals) : '')
  const text = sign + body + (options.percent ? symbols.percent : '')
  return options.isolate ? `\u2066${text}\u2069` : text
}
