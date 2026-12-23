/**
 * arabic.phone.v2 — display formatting and as-you-type formatting. Pure.
 *
 * Groups are joined with U+00A0 (bidi class CS), never U+0020: a single CS between two digit runs keeps them one
 * number for the bidi algorithm (UAX #9 W4), so groups cannot swap places in right-to-left text. See ../digits.ts.
 */
import { BIDI_CONTROLS, NBSP } from '../digits'
import type { PhonePlan } from '../generated/phone-plans'
import { parsePhoneWith } from './engine'
import { findCallingCode, groupSizes, planOfCallingCode, type PhoneTables } from './plan'

/** Numbering systems a phone number can be displayed in. Storage is always ASCII. */
export type PhoneNumerals = 'latn' | 'arab' | 'arabext'

export interface FormatPhoneOptions {
  /** `international` "+20 10 12345678" (default) or `national` "010 12345678". */
  style?: 'international' | 'national'
  /** Display digits. Default `latn`. */
  numerals?: PhoneNumerals
  /**
   * Wrap the result in U+2066 … U+2069 (an LTR isolate) for use inside running text. Default false: the caller
   * renders the number in an LTR element. Leave it off for `<input>` values.
   */
  isolate?: boolean
}

const ZERO: Record<Exclude<PhoneNumerals, 'latn'>, number> = { arab: 0x0660, arabext: 0x06f0 }
const LRI = '\u2066'
const PDI = '\u2069'

export function toPhoneNumerals(text: string, numerals: PhoneNumerals): string {
  if (numerals === 'latn') return text
  const zero = ZERO[numerals]
  return text.replace(/[0-9]/g, (d) => String.fromCodePoint(zero + Number(d)))
}

function cut(text: string, sizes: readonly number[]): string[] {
  const parts: string[] = []
  let at = 0
  for (const size of sizes) {
    parts.push(text.slice(at, at + size))
    at += size
  }
  if (at < text.length) parts.push(text.slice(at))
  return parts
}

/**
 * Formats a stored E.164 number for display. A value that is not a valid number of a supported region is returned
 * unchanged: no grouping is invented for it.
 */
export function formatPhoneWith(tables: PhoneTables, e164: string, options: FormatPhoneOptions = {}): string {
  const parsed = parsePhoneWith(tables, e164)
  if (parsed.status !== 'valid' || !parsed.region || !parsed.e164 || !parsed.callingCode || !parsed.national) return e164
  const plan = tables.plans[parsed.region]
  if (!plan) return e164
  const nsn = parsed.e164.slice(1 + parsed.callingCode.length)
  const groups = cut(nsn, groupSizes(plan, nsn, false))
  let parts: string[]
  if (options.style === 'national') {
    const trunk = parsed.national.slice(0, parsed.national.length - nsn.length)
    parts = groups.map((g, i) => (i === 0 ? trunk + g : g))
  } else {
    parts = [`+${plan.callingCode}`, ...groups]
  }
  const text = toPhoneNumerals(parts.join(NBSP), options.numerals ?? 'latn')
  return options.isolate ? `${LRI}${text}${PDI}` : text
}

// ---------------------------------------------------------------------------------------------------------
// As you type
// ---------------------------------------------------------------------------------------------------------

export interface FormatPartialOptions {
  /** Caret offset in the input (UTF-16 units). Default: the end. */
  caret?: number
  /** `preserve` (default) keeps every digit in the system it was typed in; the others convert for display. */
  numerals?: PhoneNumerals | 'preserve'
}

export interface PartialPhone {
  /** What the field should show: the typed characters, grouped with U+00A0 where the plan defines groups. */
  text: string
  /** Where the caret belongs in `text`: after the same number of typed characters as before. */
  caret: number
  /**
   * The typed characters in canonical form: an optional "+" and ASCII digits. `null` when nothing was typed or the
   * input could not be read (`formatted: false`). It is what was typed so far, not a stored value: use `parsePhone`.
   */
  digits: string | null
  /** False when the input holds a character that is not part of a phone number; `text` is then the input unchanged. */
  formatted: boolean
}

interface Significant {
  /** As typed. */
  shown: string
  /** ASCII digit or "+". */
  ascii: string
  /** Offset of the character in the scanned string. */
  index: number
}

const SEPARATOR = /[\s\-().]/
const BIDI_CONTROL = new RegExp(BIDI_CONTROLS.source)

function asciiDigit(ch: string): string | null {
  const code = ch.charCodeAt(0)
  if (code >= 0x30 && code <= 0x39) return ch
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660)
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0)
  return null
}

/** The characters of a phone number in `text`, or null when something else is in it. */
function scan(text: string): Significant[] | null {
  const found: Significant[] = []
  for (let index = 0; index < text.length; index++) {
    const ch = text[index] as string
    if (SEPARATOR.test(ch) || BIDI_CONTROL.test(ch)) continue
    const digit = asciiDigit(ch)
    if (digit !== null) found.push({ shown: ch, ascii: digit, index })
    else if (ch === '+' && found.length === 0) found.push({ shown: ch, ascii: ch, index })
    else return null
  }
  return found
}

function partialSizes(tables: PhoneTables, digits: string, plan: PhonePlan | null): number[] {
  const international = (prefixLength: number): number[] => {
    const rest = digits.slice(prefixLength)
    const code = findCallingCode(tables, rest)
    // "00" stands apart from the calling code; "+" is written together with it.
    const lead = prefixLength > 1 ? [prefixLength] : []
    const glued = prefixLength > 1 ? 0 : prefixLength
    if (!code) return rest === '' ? [prefixLength] : [...lead, glued + rest.length]
    const codePlan = planOfCallingCode(tables, code)
    const nsn = rest.slice(code.callingCode.length)
    const tail = codePlan ? groupSizes(codePlan, nsn, true) : nsn.length > 0 ? [nsn.length] : []
    return [...lead, glued + code.callingCode.length, ...tail]
  }
  if (digits.startsWith('+')) return international(1)
  if (!plan) return [digits.length]
  if (digits.startsWith(plan.internationalPrefix)) return international(plan.internationalPrefix.length)
  if (plan.nationalPrefix && digits.startsWith(plan.nationalPrefix)) {
    const sizes = groupSizes(plan, digits.slice(plan.nationalPrefix.length), true)
    // The typed trunk prefix always stays with the first group: nothing the person typed is dropped.
    if (sizes.length === 0) return [plan.nationalPrefix.length]
    return [(sizes[0] ?? 0) + plan.nationalPrefix.length, ...sizes.slice(1)]
  }
  return groupSizes(plan, digits, true)
}

/**
 * Formats a number while it is being typed. Accepts what the field currently holds (digits of any system, the
 * separators this function inserted earlier, a leading "+", pasted bidi controls) and returns the text to show
 * and the caret position that keeps the caret after the same typed character.
 *
 * Nothing the person typed is changed or dropped: only separators are placed. When the input holds a character
 * that cannot be part of a phone number it is returned as it is (`formatted: false`), so `parsePhone` can report it.
 */
export function formatPartialWith(tables: PhoneTables, input: string, region?: string, options: FormatPartialOptions = {}): PartialPhone {
  const caretIn = Math.max(0, Math.min(input.length, options.caret ?? input.length))
  const significant = scan(input)
  if (significant === null) return { text: input, caret: caretIn, digits: null, formatted: false }
  const digits = significant.map((s) => s.ascii).join('')
  const plan = region !== undefined ? (tables.plans[region.toUpperCase()] ?? null) : null
  const sizes = digits === '' ? [] : partialSizes(tables, digits, plan)
  const numerals = options.numerals ?? 'preserve'

  const before = significant.filter((s) => s.index < caretIn).length
  let text = ''
  let caret = 0
  let placed = 0
  let groupEnd = sizes[0] ?? Infinity
  let group = 0
  for (const s of significant) {
    if (placed === groupEnd) {
      text += NBSP
      group++
      groupEnd += sizes[group] ?? Infinity
    }
    text += numerals === 'preserve' ? s.shown : toPhoneNumerals(s.ascii, numerals)
    placed++
    if (placed === before) caret = text.length
  }
  return { text, caret, digits: digits === '' ? null : digits, formatted: true }
}

/**
 * Maps a caret from one rendering of a number to another by counting typed characters (digits and a leading "+")
 * before it. For hooks that format with their own rules: `mapPhoneCaret(oldText, oldCaret, newText)`.
 */
export function mapPhoneCaret(from: string, caret: number, to: string): number {
  const clamp = Math.max(0, Math.min(from.length, caret))
  let before = 0
  for (let i = 0; i < clamp; i++) {
    const ch = from[i] as string
    if (asciiDigit(ch) !== null || (ch === '+' && before === 0)) before++
  }
  if (before === 0) return 0
  let seen = 0
  for (let i = 0; i < to.length; i++) {
    const ch = to[i] as string
    if (asciiDigit(ch) !== null || (ch === '+' && seen === 0)) seen++
    if (seen === before) return i + 1
  }
  return to.length
}
