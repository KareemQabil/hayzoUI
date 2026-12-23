/**
 * A number as it is written: sign, integer digits and the fraction digits that are visible.
 * Plural rules are defined on the written form (UTS #35 operands), not on the float: "1" and "1.0" are different
 * inputs in English, and 1.0004 shown with two decimals is "1.00".
 */
import { NNBSP, normalizeDigits, stripBidiControls, toDisplayDigits, type DisplayNumerals } from '../digits'
import { PluralError, describeValue } from './errors'

export interface WrittenNumber {
  negative: boolean
  /** Integer digits, ASCII, no leading zeros («0» for zero). */
  integer: string
  /** Visible fraction digits, ASCII, trailing zeros kept; empty when there is no decimal part. */
  fraction: string
}

/** Decimal expansion of a finite non-negative float, exactly the digits `String` would print, without an exponent. */
function expand(abs: number): string {
  const text = String(abs)
  const at = text.indexOf('e')
  if (at === -1) return text
  const exponent = Number(text.slice(at + 1))
  const [int = '0', frac = ''] = text.slice(0, at).split('.')
  if (exponent < 0) return `0.${'0'.repeat(-exponent - 1)}${int}${frac}`
  const digits = int + frac
  const point = int.length + exponent
  return point >= digits.length ? digits + '0'.repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`
}

const WRITTEN = /^([-+\u2212]?)(\d+)(?:\.(\d+))?$/

/**
 * Reads a number, or a decimal string in any supported numerals («١٫٥٠», "1.50", «۱۲»). Returns null for NaN and
 * ±Infinity. A string that is not a plain decimal is a developer error (`invalid-number`): grouping separators,
 * units and exponents are not accepted here — parse user input with the number or amount parser first.
 */
export function readWritten(value: number | string): WrittenNumber | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    const [integer = '0', fraction = ''] = expand(Math.abs(value)).split('.')
    return { negative: value < 0, integer, fraction }
  }
  if (typeof value === 'string') {
    const plain = normalizeDigits(stripBidiControls(value).text.trim()).text.replace('\u066b', '.')
    const match = WRITTEN.exec(plain)
    if (match) {
      const integer = (match[2] as string).replace(/^0+(?=\d)/, '')
      const fraction = match[3] ?? ''
      const isZero = integer === '0' && /^0*$/.test(fraction)
      return { negative: (match[1] === '-' || match[1] === '\u2212') && !isZero, integer, fraction }
    }
  }
  throw new PluralError(
    'invalid-number',
    `${describeValue(value)} is not a number or a plain decimal string.`,
    'Pass a number, or digits with at most one decimal separator such as "12.50" or "١٢٫٥٠" (no grouping, no unit).',
    `القيمة ${describeValue(value)} ليست رقمًا ولا نصًّا عشريًّا بسيطًا. المقبول: رقم، أو أرقام بفاصلة عشرية واحدة على الأكثر مثل "12.50" أو "١٢٫٥٠"، دون فواصل آلاف ولا وحدات.`,
  )
}

/** True when the written number has a non-zero fraction («1.50» yes, «1.00» no). */
export function hasFractionValue(written: WrittenNumber): boolean {
  return !/^0*$/.test(written.fraction)
}

/**
 * Display form in the requested numerals, written the way `formatAmount` writes: Latin 1,234.5 — Arabic-Indic
 * «١ ٢٣٤٫٥» with U+202F between groups (never an ASCII space, which would reverse the groups) and «٫» for the decimal.
 */
export function displayWritten(written: WrittenNumber, numerals: DisplayNumerals, grouping = true): string {
  const arab = numerals === 'arab'
  const integer = grouping ? written.integer.replace(/\B(?=(\d{3})+(?!\d))/g, arab ? NNBSP : ',') : written.integer
  const text = `${written.negative ? '-' : ''}${integer}${written.fraction === '' ? '' : (arab ? '\u066b' : '.') + written.fraction}`
  return toDisplayDigits(text, numerals)
}
