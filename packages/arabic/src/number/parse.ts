/**
 * arabic.number.v1 — parsing plain numbers typed or pasted by a person.
 *
 * Same contract family as arabic.amount.v1 (`../amount`): the same status values, the same error codes where the
 * situation is the same, the same trace of steps. Differences are listed in the README.
 *
 * - Digits: Latin 0-9, Arabic-Indic ٠-٩ and Extended Arabic-Indic ۰-۹, in any mix.
 * - Decimal: "." or "٫" (U+066B). Grouping: "٬" (U+066C), U+00A0, U+202F, U+2009 and the ASCII space, only in
 *   groups of three in the integer part.
 * - "," and "،" group thousands when they cannot be the decimal mark: «1,250.50», «1,234,567» (`../comma`).
 *   Any other comma is ambiguous and never read silently: the result is `ambiguous-comma` with the valid readings
 *   as suggestions, unless `decimalSeparator` / `groupSeparator` pins the convention.
 * - Sign: "+", "-" or U+2212, before the number or (the common Arabic habit) after it.
 * - Percent: "%" or "٪" on either side. The value is the figure as written (12.5 for «١٢٫٥٪»), with `percent: true`.
 * - Bidi controls are removed and counted. Nothing else is removed, guessed or rounded.
 */
import { isCommaGrouping } from '../comma'
import { normalizeDigits, stripBidiControls } from '../digits'
import { NumberUsageError, assertDigitCount, buildDecimal, compareDecimal, decimal, toCanonical, type Decimal, type DecimalInput } from './decimal'

export type NumberErrorCode =
  | 'invalid-character'
  | 'ambiguous-comma'
  | 'multiple-decimal'
  | 'invalid-grouping'
  | 'negative-not-allowed'
  | 'percent-not-allowed'
  | 'sign-position'
  | 'too-many-fraction-digits'
  | 'too-large'
  | 'no-digits'
  | 'below-min'
  | 'above-max'

export interface NumberError {
  code: NumberErrorCode
  /** The offending character (`invalid-character`, `ambiguous-comma`). */
  char?: string
  /** The limit that was exceeded (`too-many-fraction-digits`). */
  maxFractionDigits?: number
  /** The limit that was exceeded (`too-large`). */
  maxIntegerDigits?: number
  /** The bound as a canonical decimal string (`below-min`, `above-max`). */
  bound?: string
}

/** One valid reading of an ambiguous comma. Re-parse with `pin` to accept it. */
export interface NumberSuggestion {
  kind: 'comma-as-decimal' | 'comma-as-grouping'
  value: Decimal
  canonical: string
  /** Options that make this reading the only one: spread them into the next `parseNumber` call. */
  pin: { decimalSeparator: '.' | ',' }
}

export type NumberParseStepKind = 'bidi' | 'digits' | 'decimal' | 'grouping' | 'sign' | 'percent' | 'trim'
export interface NumberParseStep {
  kind: NumberParseStepKind
  count?: number
  detail?: string
}

export interface NumberParseResult {
  status: 'empty' | 'valid' | 'invalid'
  input: string
  /** Input after removing bidi controls, trimming and normalizing digits to ASCII. */
  normalized: string
  /** The exact value, or null when empty or invalid. Zero is a value, not empty. */
  value: Decimal | null
  /** Canonical ASCII decimal, e.g. "-1250.50". Fraction digits are kept as typed. */
  canonical: string | null
  /** True when a percent sign was written. The value is not divided by 100. */
  percent: boolean
  error: NumberError | null
  suggestions: NumberSuggestion[]
  /** What the parser did to the input, in order. */
  steps: NumberParseStep[]
}

export interface ParseNumberOptions {
  /** Pins the convention: "." reads 1,250.50 (comma groups); "," reads 1.250,50 (dot groups). */
  decimalSeparator?: '.' | ','
  /** The same pin said the other way round: "," is the same as decimalSeparator ".", and "." the same as ",". */
  groupSeparator?: ',' | '.'
  /** Default true. When false a minus sign is `negative-not-allowed` (even on zero). */
  allowNegative?: boolean
  /** Default true. When false a percent sign is `percent-not-allowed`. */
  allowPercent?: boolean
  /** Default "accept": «٥٠-» is minus fifty. "reject" reports `sign-position`, as the amount parser does. */
  trailingSign?: 'accept' | 'reject'
  /** Default 20. More fraction digits are an error; the parser never rounds. */
  maxFractionDigits?: number
  /** Default 15. More integer digits (leading zeros not counted) are `too-large`. */
  maxIntegerDigits?: number
  /** Inclusive bounds. */
  min?: DecimalInput | null
  max?: DecimalInput | null
}

export const DEFAULT_MAX_FRACTION_DIGITS = 20
export const DEFAULT_MAX_INTEGER_DIGITS = 15

type Convention = 'auto' | 'dot' | 'comma'
type Role = 'digit' | 'decimal' | 'group' | 'ambiguous' | null

const MINUS = '-\u2212'
const PERCENT = '%\u066a'
const GROUP_ALWAYS = '\u066c \u00a0\u202f\u2009'

function roleOf(ch: string, convention: Convention): Role {
  if (ch >= '0' && ch <= '9') return 'digit'
  if (ch === '\u066b') return 'decimal'
  if (GROUP_ALWAYS.includes(ch)) return 'group'
  if (ch === '.') return convention === 'comma' ? 'group' : 'decimal'
  if (ch === ',' || ch === '\u060c') return convention === 'auto' ? 'ambiguous' : convention === 'dot' ? 'group' : 'decimal'
  return null
}

/** Resolves the two pin options into one convention. Contradictory pins are a developer error. */
export function separatorConvention(options: { decimalSeparator?: '.' | ','; groupSeparator?: ',' | '.' }): Convention {
  const { decimalSeparator: d, groupSeparator: g } = options
  for (const [name, v] of [['decimalSeparator', d], ['groupSeparator', g]] as const) {
    if (v !== undefined && v !== '.' && v !== ',') {
      throw new NumberUsageError('invalid-option', `${name} must be "." or ",", got ${JSON.stringify(v)}.`, 'pass "." or ",", or leave it out. «٫», «٬» and the no-break spaces are always understood.')
    }
  }
  if (d !== undefined && g !== undefined && d === g) {
    throw new NumberUsageError('conflicting-separators', `decimalSeparator and groupSeparator are both ${JSON.stringify(d)}.`, 'give only one of them, or two different characters.')
  }
  if (d !== undefined) return d === '.' ? 'dot' : 'comma'
  if (g !== undefined) return g === ',' ? 'dot' : 'comma'
  return 'auto'
}

function isValidGrouping(groups: string[]): boolean {
  const first = groups[0] ?? ''
  if (first.length < 1 || first.length > 3) return false
  for (let i = 1; i < groups.length; i++) if (groups[i]?.length !== 3) return false
  return true
}

interface Limits {
  allowNegative: boolean
  maxFractionDigits: number
  maxIntegerDigits: number
  min: Decimal | null
  max: Decimal | null
}

interface Resolved {
  value: Decimal | null
  error: NumberError | null
  decimal: string | null
  groups: number
}

const failed = (error: NumberError): Resolved => ({ value: null, error, decimal: null, groups: 0 })

/** Reads a body made only of digits and separators under one fixed convention. Never recurses. */
function resolve(body: string, convention: Exclude<Convention, 'auto'>, negative: boolean, limits: Limits): Resolved {
  let integer = ''
  let fraction = ''
  let group = ''
  const groups: string[] = []
  let decimalChar: string | null = null
  let groupedFraction = false
  for (const ch of body) {
    const role = roleOf(ch, convention)
    if (role === 'digit') {
      if (decimalChar === null) group += ch
      else fraction += ch
    } else if (role === 'decimal') {
      if (decimalChar !== null) return failed({ code: 'multiple-decimal' })
      decimalChar = ch
    } else if (role === 'group') {
      if (decimalChar === null) {
        groups.push(group)
        group = ''
      } else groupedFraction = true
    }
  }
  if (groupedFraction) return failed({ code: 'invalid-grouping' })
  if (groups.length > 0) {
    groups.push(group)
    if (!isValidGrouping(groups)) return failed({ code: 'invalid-grouping' })
    integer = groups.join('')
  } else integer = group
  if (fraction.length > limits.maxFractionDigits) return failed({ code: 'too-many-fraction-digits', maxFractionDigits: limits.maxFractionDigits })
  const significant = integer.replace(/^0+/, '')
  if (significant.length > limits.maxIntegerDigits) return failed({ code: 'too-large', maxIntegerDigits: limits.maxIntegerDigits })
  const value = buildDecimal(negative, integer + fraction, fraction.length)
  if (limits.min && compareDecimal(value, limits.min) < 0) return failed({ code: 'below-min', bound: toCanonical(limits.min) })
  if (limits.max && compareDecimal(value, limits.max) > 0) return failed({ code: 'above-max', bound: toCanonical(limits.max) })
  const decimalDetail = decimalChar === null ? null : decimalChar === '.' ? 'dot' : decimalChar === '\u066b' ? 'arabic' : 'comma'
  return { value, error: null, decimal: decimalDetail, groups: Math.max(0, groups.length - 1) }
}

/**
 * Parses a plain number. Never throws on user input and never guesses.
 *
 * ```ts
 * parseNumber('١٬٢٥٠٫٥٠').canonical            // "1250.50"
 * parseNumber('1,250.50').canonical            // "1250.50"
 * parseNumber('1,250').error?.code             // "ambiguous-comma" (+ two suggestions)
 * parseNumber('1.250,50', { decimalSeparator: ',' }).canonical // "1250.50"
 * ```
 */
export function parseNumber(input: string | null | undefined, options: ParseNumberOptions = {}): NumberParseResult {
  const pinned = separatorConvention(options)
  const maxFractionDigits = options.maxFractionDigits ?? DEFAULT_MAX_FRACTION_DIGITS
  const maxIntegerDigits = options.maxIntegerDigits ?? DEFAULT_MAX_INTEGER_DIGITS
  assertDigitCount('maxFractionDigits', maxFractionDigits)
  assertDigitCount('maxIntegerDigits', maxIntegerDigits)
  const limits: Limits = {
    allowNegative: options.allowNegative !== false,
    maxFractionDigits,
    maxIntegerDigits,
    min: options.min == null ? null : decimal(options.min),
    max: options.max == null ? null : decimal(options.max),
  }

  const raw = input ?? ''
  const steps: NumberParseStep[] = []
  const bidi = stripBidiControls(raw)
  if (bidi.removed) steps.push({ kind: 'bidi', count: bidi.removed })
  const trimmed = bidi.text.trim()
  if (trimmed !== bidi.text) steps.push({ kind: 'trim' })
  const digits = normalizeDigits(trimmed)
  if (digits.arab) steps.push({ kind: 'digits', count: digits.arab, detail: 'arab' })
  if (digits.arabext) steps.push({ kind: 'digits', count: digits.arabext, detail: 'arabext' })
  const normalized = digits.text

  let percent = false
  const done = (status: NumberParseResult['status'], value: Decimal | null, error: NumberError | null, suggestions: NumberSuggestion[] = []): NumberParseResult => ({
    status,
    input: raw,
    normalized,
    value,
    canonical: value ? toCanonical(value) : null,
    percent,
    error,
    suggestions,
    steps,
  })

  if (normalized === '') return done('empty', null, null)

  // Sign and percent sign, on either side, each at most once.
  let body = normalized
  let negative = false
  let signSeen = false
  for (;;) {
    const first = body.charAt(0)
    if (first !== '' && !signSeen && (first === '+' || MINUS.includes(first))) {
      signSeen = true
      negative = first !== '+'
      steps.push({ kind: 'sign', detail: negative ? 'minus' : 'plus' })
      body = body.slice(1).trimStart()
    } else if (first !== '' && !percent && PERCENT.includes(first)) {
      percent = true
      steps.push({ kind: 'percent', detail: 'leading' })
      body = body.slice(1).trimStart()
    } else break
  }
  for (;;) {
    const last = body.charAt(body.length - 1)
    if (last !== '' && (last === '+' || MINUS.includes(last))) {
      if (signSeen || options.trailingSign === 'reject') return done('invalid', null, { code: 'sign-position' })
      signSeen = true
      negative = last !== '+'
      steps.push({ kind: 'sign', detail: negative ? 'minus-trailing' : 'plus-trailing' })
      body = body.slice(0, -1).trimEnd()
    } else if (last !== '' && !percent && PERCENT.includes(last)) {
      percent = true
      steps.push({ kind: 'percent', detail: 'trailing' })
      body = body.slice(0, -1).trimEnd()
    } else break
  }

  const convention: Convention = pinned === 'auto' && isCommaGrouping(body) ? 'dot' : pinned
  let hasDigit = false
  let hasAmbiguous: string | null = null
  let decimals = 0
  for (const ch of body) {
    const role = roleOf(ch, convention)
    if (role === null) return done('invalid', null, { code: 'invalid-character', char: ch })
    if (role === 'digit') hasDigit = true
    else if (role === 'decimal') decimals++
    else if (role === 'ambiguous' && hasAmbiguous === null) hasAmbiguous = ch
  }
  if (!hasDigit) return done('invalid', null, { code: 'no-digits' })
  if (negative && !limits.allowNegative) return done('invalid', null, { code: 'negative-not-allowed' })
  if (percent && options.allowPercent === false) return done('invalid', null, { code: 'percent-not-allowed' })
  // With an unpinned comma present the role of "." is not known yet («1.250.000,50» has one decimal, the comma),
  // so the decimals are counted per reading below, not here.
  if (decimals > 1 && hasAmbiguous === null) return done('invalid', null, { code: 'multiple-decimal' })

  if (hasAmbiguous !== null) {
    const suggestions: NumberSuggestion[] = []
    for (const reading of ['comma', 'dot'] as const) {
      const r = resolve(body, reading, negative, limits)
      if (r.value && !suggestions.some((s) => s.canonical === toCanonical(r.value!))) {
        suggestions.push({
          kind: reading === 'comma' ? 'comma-as-decimal' : 'comma-as-grouping',
          value: r.value,
          canonical: toCanonical(r.value),
          pin: { decimalSeparator: reading === 'comma' ? ',' : '.' },
        })
      }
    }
    return done('invalid', null, { code: 'ambiguous-comma', char: hasAmbiguous }, suggestions)
  }

  const r = resolve(body, convention === 'auto' ? 'dot' : convention, negative, limits)
  if (r.error) return done('invalid', null, r.error)
  if (r.decimal) steps.push({ kind: 'decimal', detail: r.decimal })
  if (r.groups) steps.push({ kind: 'grouping', count: r.groups })
  return done('valid', r.value, null)
}
