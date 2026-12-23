/**
 * @hayzo/headless/numeric-input — the framework-free engine behind every numeric field
 * (number, money, percent, quantity, and digit strings such as an OTP).
 *
 * Pure: no DOM, no React, no timers. State is a frozen plain object; every reducer returns the next state and the
 * caret position for it. See README.md. Evidence level: unit-verified only.
 *
 * What the engine guarantees:
 * - the draft is the text as the person typed it — never regrouped, padded, rounded or "fixed" while editing.
 *   The only rewrites are same-length ones: an ASCII space becomes U+202F (so digit groups keep their order in
 *   right-to-left text) and, if asked, digits are transliterated to the display numerals;
 * - empty is `null`, zero is "0";
 * - an invalid draft is kept, reported with a typed error, and never turned into a value;
 * - formatting happens on blur, the plain editing form returns on focus, and the caret survives both.
 */
import { normalizeDigits, stripBidiControls } from '@hayzo/arabic'
import {
  NumberUsageError,
  addDecimal,
  compareDecimal,
  decimal,
  describeNumberError,
  formatNumber,
  multiplyDecimal,
  parseNumber,
  stripTrailingZeros,
  subtractDecimal,
  toCanonical,
  transliterateDigits,
  type Decimal,
  type DecimalInput,
  type NumberErrorCode,
  type NumberErrorText,
  type NumberNumerals,
  type NumberSuggestion,
  type ParseNumberOptions,
} from '@hayzo/arabic/number'
import { mapCaret } from './caret'
import { sanitizeNumericPaste, type PasteReport } from './paste'

export { mapCaret } from './caret'
export { sanitizeNumericPaste, type PasteReport } from './paste'

/** Bidi-safe space written in place of a typed ASCII space. Same length, so offsets stay valid. */
export const NUMERIC_SPACE = '\u202f'

export type NumericInputKind = 'decimal' | 'integer' | 'percent' | 'digits'
export type NumericInputStatus = 'empty' | 'incomplete' | 'valid' | 'invalid'
export type NumericInputErrorCode = NumberErrorCode | 'too-short' | 'too-long'

export interface NumericInputError {
  code: NumericInputErrorCode
  char?: string
  maxFractionDigits?: number
  maxIntegerDigits?: number
  /** Canonical decimal string of the violated bound. */
  bound?: string
  /** Required length (`too-short`, `too-long`). */
  length?: number
}

export interface NumericInputState {
  /** The draft exactly as the field shows it. */
  readonly text: string
  /**
   * The value of the draft, or null. Number kinds: a canonical decimal string ("1250.50", fraction digits as
   * typed). `digits` kind: the ASCII digit string ("004512"). Null when the draft is empty, incomplete or invalid —
   * `status` says which.
   */
  readonly value: string | null
  readonly status: NumericInputStatus
  /** Set whenever status is `invalid` or `incomplete`. */
  readonly error: NumericInputError | null
  /** Readings offered for an ambiguous comma. Apply one with `applySuggestion`. */
  readonly suggestions: readonly NumberSuggestion[]
  readonly focused: boolean
}

export interface NumericInputConfig {
  /** Default "decimal". "integer" refuses a fraction, "percent" accepts a percent sign, "digits" is a digit string. */
  kind?: NumericInputKind
  /** Display numerals used on blur and by `transliterate`. Default "latn". Input accepts all three systems always. */
  numerals?: NumberNumerals
  /** Default false. When true, typed and pasted digits are rewritten in `numerals` as they arrive. */
  transliterate?: boolean
  /** Default true. Number kinds only. */
  allowNegative?: boolean
  /** Inclusive bounds. A typed value outside them is an error, never clamped. */
  min?: DecimalInput | null
  max?: DecimalInput | null
  /** Step size. Default 1. Must be positive. */
  step?: DecimalInput
  /**
   * What `step` does at a bound. Default "clamp": stop at the bound and report it. "reject": leave the value alone
   * and report it. "none": apply the step even past the bound (the state then carries the range error).
   */
  stepClamp?: 'clamp' | 'reject' | 'none'
  /** More fraction digits than this is an error (never rounded). "integer" forces 0. */
  maxFractionDigits?: number
  maxIntegerDigits?: number
  /** Display only: zeros padded on blur. */
  minFractionDigits?: number
  /** Display only: group the integer part on blur. Default true. */
  grouping?: boolean
  /** Default true. When false the draft is left as typed on blur. */
  formatOnBlur?: boolean
  /** Pins how "," and "." are read and written. Unpinned, a comma is an explicit error with suggestions. */
  decimalSeparator?: '.' | ','
  groupSeparator?: ',' | '.'
  /** `digits` kind: exact length (sets both bounds). */
  length?: number
  /** `digits` kind. */
  minLength?: number
  maxLength?: number
}

export type CaretSelection = number | { start: number; end: number }

export interface RejectedInput {
  /** The text that was not inserted. Nothing of it was: insertion is all or nothing. */
  text: string
  /** The first character that is not accepted. */
  char: string
  reason: 'invalid-character' | 'negative-not-allowed' | 'percent-not-allowed' | 'decimal-not-allowed' | 'too-long'
}

export interface StepReport {
  applied: boolean
  /** The bound the result was stopped at ("clamp"), or would have crossed ("reject"). */
  clamped: 'min' | 'max' | null
  reason: null | 'invalid-draft' | 'out-of-range' | 'not-steppable'
}

export interface NumericInputUpdate {
  /** The next state. The same object as the input state when nothing changed. */
  state: NumericInputState
  /** Caret offset (UTF-16) to set in `state.text`. */
  caret: number
  textChanged: boolean
  valueChanged: boolean
  /** Typed input that was refused, with the reason. */
  rejected: RejectedInput | null
  /** What a paste removed or why it was refused. */
  paste: PasteReport | null
  /** What a step did. */
  step: StepReport | null
}

export interface BeforeInputEventLike {
  inputType: string
  data?: string | null
  selectionStart: number
  selectionEnd: number
}

export interface BeforeInputUpdate extends NumericInputUpdate {
  /** True: prevent the default and apply `state.text` + `caret`. False: let it happen, then call `input`. */
  handled: boolean
}

export interface NumericInput {
  readonly config: Readonly<NumericInputConfig>
  /** The starting state, optionally with a committed value. */
  initial(value?: DecimalInput | null): NumericInputState
  /** Routes a DOM `beforeinput` event to insert / delete / paste. */
  beforeInput(state: NumericInputState, event: BeforeInputEventLike): BeforeInputUpdate
  insert(state: NumericInputState, text: string, selection?: CaretSelection): NumericInputUpdate
  delete(state: NumericInputState, direction: 'backward' | 'forward', selection?: CaretSelection, unit?: 'character' | 'word' | 'line'): NumericInputUpdate
  paste(state: NumericInputState, pasted: string, selection?: CaretSelection): NumericInputUpdate
  /** For changes the DOM already made (IME composition, autofill, undo): takes the field's new text as is. */
  input(state: NumericInputState, text: string, caret?: number): NumericInputUpdate
  focus(state: NumericInputState, caret?: number): NumericInputUpdate
  blur(state: NumericInputState, caret?: number): NumericInputUpdate
  step(state: NumericInputState, direction: 1 | -1, options?: { multiplier?: number; clamp?: 'clamp' | 'reject' | 'none' }): NumericInputUpdate
  /** Replaces the value from outside (controlled usage, reset). */
  setValue(state: NumericInputState, value: DecimalInput | null): NumericInputUpdate
  /** Accepts one reading of an ambiguous comma. */
  applySuggestion(state: NumericInputState, suggestion: NumberSuggestion): NumericInputUpdate
  /** Blurred display form of a value (grouped, padded, display numerals). */
  display(value: DecimalInput): string
  /** Focused editing form of a value (no grouping). */
  editing(value: DecimalInput): string
}

const ANY_DIGIT = /[0-9\u0660-\u0669\u06f0-\u06f9]/
const ANY_DIGITS_ONLY = /^[0-9\u0660-\u0669\u06f0-\u06f9]*$/
const GROUP_CHARS = '\u066c\u00a0\u202f\u2009'
const MINUS = '-\u2212'
const PERCENT = '%\u066a'
const KINDS: readonly NumericInputKind[] = ['decimal', 'integer', 'percent', 'digits']

function assertCount(name: string, value: number | undefined): void {
  if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
    throw new NumberUsageError('invalid-option', `${name} must be a whole number of 0 or more, got ${String(value)}.`, `pass ${name} as a non-negative integer or leave it out.`)
  }
}

const freeze = <T extends object>(value: T): Readonly<T> => Object.freeze(value)
const EMPTY_SUGGESTIONS: readonly NumberSuggestion[] = Object.freeze([])

/**
 * Creates the engine. Every option has a default; `createNumericInput()` is a correct decimal field.
 *
 * ```ts
 * const field = createNumericInput()
 * const typed = field.insert(field.initial(), '١٢٫٥')
 * typed.state.value // "12.5"
 * ```
 */
export function createNumericInput(config: NumericInputConfig = {}): NumericInput {
  const kind = config.kind ?? 'decimal'
  if (!KINDS.includes(kind)) throw new NumberUsageError('invalid-option', `Unknown kind ${JSON.stringify(kind)}.`, `use one of ${KINDS.join(', ')}.`)
  const isDigits = kind === 'digits'
  const numerals = config.numerals ?? 'latn'
  transliterateDigits('', numerals) // validates numerals
  const transliterate = config.transliterate === true
  const allowNegative = !isDigits && config.allowNegative !== false
  const fractionAllowed = kind !== 'integer' && config.maxFractionDigits !== 0
  const maxFractionDigits = kind === 'integer' ? 0 : config.maxFractionDigits
  for (const [name, v] of [['maxFractionDigits', config.maxFractionDigits], ['maxIntegerDigits', config.maxIntegerDigits], ['minFractionDigits', config.minFractionDigits], ['length', config.length], ['minLength', config.minLength], ['maxLength', config.maxLength]] as const) {
    assertCount(name, v)
  }
  if (maxFractionDigits !== undefined && (config.minFractionDigits ?? 0) > maxFractionDigits) {
    throw new NumberUsageError('invalid-option', `minFractionDigits (${config.minFractionDigits}) is greater than the allowed fraction digits (${maxFractionDigits}).`, 'lower minFractionDigits or raise maxFractionDigits.')
  }
  const min = config.min == null ? null : decimal(config.min)
  const max = config.max == null ? null : decimal(config.max)
  if (min && max && compareDecimal(min, max) > 0) throw new NumberUsageError('invalid-option', `min (${toCanonical(min)}) is greater than max (${toCanonical(max)}).`, 'swap or correct the bounds.')
  const stepGiven = decimal(config.step ?? 1)
  // "1.0" in an integer field is the whole number one: its padding zeros must not reach the draft as a fraction.
  const stepSize = maxFractionDigits !== undefined && stepGiven.scale > maxFractionDigits ? stripTrailingZeros(stepGiven) : stepGiven
  if (stepSize.sign <= 0) throw new NumberUsageError('invalid-option', `step must be greater than zero, got ${toCanonical(stepSize)}.`, 'pass a positive step; the direction comes from step(state, 1 | -1).')
  // A step finer than the field allows would write a draft the field itself rejects ("0.5" in an integer field).
  if (!isDigits && maxFractionDigits !== undefined && stepSize.scale > maxFractionDigits) {
    throw new NumberUsageError('invalid-option', `step (${toCanonical(stepSize)}) has ${stepSize.scale} fraction digits but the field allows ${maxFractionDigits}.`, 'use a step with no more fraction digits than maxFractionDigits (a whole number for kind "integer"), or raise maxFractionDigits.')
  }
  const minLength = config.length ?? config.minLength ?? 0
  const maxLength = config.length ?? config.maxLength ?? Infinity
  if (minLength > maxLength) throw new NumberUsageError('invalid-option', `minLength (${minLength}) is greater than maxLength (${maxLength}).`, 'correct the lengths, or use length for an exact size.')

  const pin: { decimalSeparator?: '.' | ','; groupSeparator?: ',' | '.' } = {}
  if (config.decimalSeparator !== undefined) pin.decimalSeparator = config.decimalSeparator
  if (config.groupSeparator !== undefined) pin.groupSeparator = config.groupSeparator
  const parseOptions: ParseNumberOptions = { ...pin, allowNegative, allowPercent: kind === 'percent', min, max }
  if (maxFractionDigits !== undefined) parseOptions.maxFractionDigits = maxFractionDigits
  if (config.maxIntegerDigits !== undefined) parseOptions.maxIntegerDigits = config.maxIntegerDigits
  parseNumber('', parseOptions) // validates the pins once, at creation
  const commaDecimal = pin.decimalSeparator === ',' || (pin.decimalSeparator === undefined && pin.groupSeparator === '.')

  const editing = (value: DecimalInput): string => (isDigits ? transliterateDigits(String(value), numerals) : formatNumber(value, { numerals, grouping: false, ...pin }))
  const display = (value: DecimalInput): string =>
    isDigits
      ? transliterateDigits(String(value), numerals)
      : formatNumber(value, { numerals, grouping: config.grouping !== false, minFractionDigits: config.minFractionDigits ?? 0, percent: kind === 'percent', ...pin })

  if (!isDigits) display(0) // validates the display options once, at creation, so blur can never throw

  type Evaluation = Pick<NumericInputState, 'value' | 'status' | 'error' | 'suggestions'>

  function evaluate(text: string, focused: boolean): Evaluation {
    if (isDigits) {
      const digits = normalizeDigits(stripBidiControls(text).text.trim()).text
      if (digits === '') return { value: null, status: 'empty', error: null, suggestions: EMPTY_SUGGESTIONS }
      const bad = Array.from(digits).find((ch) => ch < '0' || ch > '9')
      if (bad !== undefined) return { value: null, status: 'invalid', error: { code: 'invalid-character', char: bad }, suggestions: EMPTY_SUGGESTIONS }
      if (digits.length > maxLength) return { value: null, status: 'invalid', error: { code: 'too-long', length: maxLength }, suggestions: EMPTY_SUGGESTIONS }
      if (digits.length < minLength) return { value: null, status: focused ? 'incomplete' : 'invalid', error: { code: 'too-short', length: minLength }, suggestions: EMPTY_SUGGESTIONS }
      return { value: digits, status: 'valid', error: null, suggestions: EMPTY_SUGGESTIONS }
    }
    const r = parseNumber(text, parseOptions)
    if (r.status === 'empty') return { value: null, status: 'empty', error: null, suggestions: EMPTY_SUGGESTIONS }
    if (r.status === 'valid') return { value: r.canonical, status: 'valid', error: null, suggestions: EMPTY_SUGGESTIONS }
    const error = r.error ?? { code: 'no-digits' as const }
    return {
      value: null,
      status: focused && error.code === 'no-digits' ? 'incomplete' : 'invalid',
      error,
      suggestions: r.suggestions.length ? Object.freeze(r.suggestions.slice()) : EMPTY_SUGGESTIONS,
    }
  }

  function sameError(a: NumericInputError | null, b: NumericInputError | null): boolean {
    if (a === null || b === null) return a === b
    return a.code === b.code && a.char === b.char && a.bound === b.bound && a.length === b.length && a.maxFractionDigits === b.maxFractionDigits && a.maxIntegerDigits === b.maxIntegerDigits
  }

  function next(state: NumericInputState, text: string, focused: boolean, caret: number, extra: Partial<Pick<NumericInputUpdate, 'rejected' | 'paste' | 'step'>> = {}, keepEvaluation = false): NumericInputUpdate {
    const e: Evaluation = keepEvaluation ? state : evaluate(text, focused)
    const same = text === state.text && focused === state.focused && e.value === state.value && e.status === state.status && sameError(e.error, state.error) && e.suggestions.length === state.suggestions.length
    const state2: NumericInputState = same ? state : freeze({ text, value: e.value, status: e.status, error: e.error ? freeze({ ...e.error }) : null, suggestions: e.suggestions, focused })
    return {
      state: state2,
      caret: Math.max(0, Math.min(text.length, caret)),
      textChanged: text !== state.text,
      valueChanged: e.value !== state.value,
      rejected: extra.rejected ?? null,
      paste: extra.paste ?? null,
      step: extra.step ?? null,
    }
  }

  const unchanged = (state: NumericInputState, caret: number, extra: Partial<Pick<NumericInputUpdate, 'rejected' | 'paste' | 'step'>> = {}): NumericInputUpdate => ({
    state,
    caret: Math.max(0, Math.min(state.text.length, caret)),
    textChanged: false,
    valueChanged: false,
    rejected: extra.rejected ?? null,
    paste: extra.paste ?? null,
    step: extra.step ?? null,
  })

  function range(text: string, selection: CaretSelection | undefined): { start: number; end: number } {
    const clamp = (n: number) => Math.max(0, Math.min(text.length, Number.isFinite(n) ? Math.trunc(n) : text.length))
    if (selection === undefined) return { start: text.length, end: text.length }
    if (typeof selection === 'number') return { start: clamp(selection), end: clamp(selection) }
    const a = clamp(selection.start)
    const b = clamp(selection.end)
    return a <= b ? { start: a, end: b } : { start: b, end: a }
  }

  /** Why a typed character is refused, or null when it may enter the draft. */
  function refusal(ch: string): RejectedInput['reason'] | null {
    if (ANY_DIGIT.test(ch)) return null
    if (isDigits) return 'invalid-character'
    if (GROUP_CHARS.includes(ch)) return null
    if (ch === '+') return null
    if (MINUS.includes(ch)) return allowNegative ? null : 'negative-not-allowed'
    if (PERCENT.includes(ch)) return kind === 'percent' ? null : 'percent-not-allowed'
    if (ch === '\u066b') return fractionAllowed ? null : 'decimal-not-allowed'
    if (ch === '.') return fractionAllowed || commaDecimal ? null : 'decimal-not-allowed'
    if (ch === ',' || ch === '\u060c') return fractionAllowed || !commaDecimal ? null : 'decimal-not-allowed'
    return 'invalid-character'
  }

  const prepare = (text: string): string => {
    const spaced = text.replace(/ /g, NUMERIC_SPACE)
    return transliterate ? transliterateDigits(spaced, numerals) : spaced
  }

  const digitCount = (text: string): number => {
    let n = 0
    for (const ch of text) if (ANY_DIGIT.test(ch)) n++
    return n
  }

  function splice(state: NumericInputState, inserted: string, sel: { start: number; end: number }, extra: Partial<Pick<NumericInputUpdate, 'paste'>> = {}): NumericInputUpdate {
    const text = state.text.slice(0, sel.start) + inserted + state.text.slice(sel.end)
    return next(state, text, true, sel.start + inserted.length, extra)
  }

  function insert(state: NumericInputState, typed: string, selection?: CaretSelection): NumericInputUpdate {
    const sel = range(state.text, selection)
    if (typed === '') return unchanged(state, sel.end)
    for (const ch of typed) {
      const reason = refusal(ch === ' ' ? NUMERIC_SPACE : ch)
      if (reason) return unchanged(state, sel.end, { rejected: { text: typed, char: ch, reason } })
    }
    const inserted = prepare(typed)
    if (isDigits && digitCount(state.text) - digitCount(state.text.slice(sel.start, sel.end)) + digitCount(inserted) > maxLength) {
      return unchanged(state, sel.end, { rejected: { text: typed, char: Array.from(typed)[0] ?? '', reason: 'too-long' } })
    }
    return splice(state, inserted, sel)
  }

  function previousBoundary(text: string, at: number, unit: 'character' | 'word' | 'line'): number {
    if (unit === 'line') return 0
    let i = at
    if (unit === 'word') {
      while (i > 0 && /\s/u.test(text.charAt(i - 1))) i--
      while (i > 0 && !/\s/u.test(text.charAt(i - 1))) i--
      return i
    }
    if (i === 0) return 0
    i--
    const low = text.charCodeAt(i)
    const high = text.charCodeAt(i - 1)
    if (i > 0 && low >= 0xdc00 && low <= 0xdfff && high >= 0xd800 && high <= 0xdbff) i--
    return i
  }

  function nextBoundary(text: string, at: number, unit: 'character' | 'word' | 'line'): number {
    if (unit === 'line') return text.length
    let i = at
    if (unit === 'word') {
      while (i < text.length && /\s/u.test(text.charAt(i))) i++
      while (i < text.length && !/\s/u.test(text.charAt(i))) i++
      return i
    }
    if (i >= text.length) return text.length
    const high = text.charCodeAt(i)
    const low = text.charCodeAt(i + 1)
    return i + (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff ? 2 : 1)
  }

  function remove(state: NumericInputState, direction: 'backward' | 'forward', selection?: CaretSelection, unit: 'character' | 'word' | 'line' = 'character'): NumericInputUpdate {
    let sel = range(state.text, selection)
    if (sel.start === sel.end) {
      sel = direction === 'backward' ? { start: previousBoundary(state.text, sel.start, unit), end: sel.end } : { start: sel.start, end: nextBoundary(state.text, sel.end, unit) }
    }
    if (sel.start === sel.end) return unchanged(state, sel.start)
    return splice(state, '', sel)
  }

  function paste(state: NumericInputState, pasted: string, selection?: CaretSelection): NumericInputUpdate {
    const sel = range(state.text, selection)
    const clean = sanitizeNumericPaste(pasted, isDigits ? 'digits' : 'number')
    if (clean.rejected) return unchanged(state, sel.end, { paste: clean })
    const inserted = prepare(clean.inserted)
    if (isDigits && digitCount(state.text) - digitCount(state.text.slice(sel.start, sel.end)) + digitCount(inserted) > maxLength) {
      return unchanged(state, sel.end, { paste: { ...clean, inserted: '', rejected: 'too-long' } })
    }
    return splice(state, inserted, sel, { paste: { ...clean, inserted } })
  }

  function input(state: NumericInputState, text: string, caret?: number): NumericInputUpdate {
    const prepared = prepare(text)
    // Nothing changed (an `input` event for the text already shown): keep the state. Re-reading a blurred display
    // text would turn a valid «1,250.5» into an ambiguous comma.
    if (prepared === state.text) return unchanged(state, caret ?? prepared.length)
    return next(state, prepared, state.focused, caret ?? prepared.length)
  }

  function focus(state: NumericInputState, caret?: number): NumericInputUpdate {
    const at = caret ?? state.text.length
    if (state.focused) return unchanged(state, at)
    if (state.status === 'valid' && state.value !== null && config.formatOnBlur !== false) {
      const text = editing(state.value)
      return next(state, text, true, mapCaret(state.text, text, at), {}, true)
    }
    return next(state, state.text, true, at)
  }

  function blur(state: NumericInputState, caret?: number): NumericInputUpdate {
    const at = caret ?? state.text.length
    if (!state.focused) return unchanged(state, at)
    const e = evaluate(state.text, false)
    if (e.status === 'valid' && e.value !== null && config.formatOnBlur !== false) {
      const text = display(e.value)
      return next(state, text, false, mapCaret(state.text, text, at), {}, true)
    }
    if (e.status === 'empty') return next(state, '', false, 0)
    return next(state, state.text, false, at)
  }

  function showValue(state: NumericInputState, value: Decimal | string, extra: Partial<Pick<NumericInputUpdate, 'step'>> = {}): NumericInputUpdate {
    const plain = editing(value)
    const e = evaluate(plain, state.focused)
    const text = !state.focused && e.status === 'valid' && e.value !== null && config.formatOnBlur !== false ? display(e.value) : plain
    const same = text === state.text && e.value === state.value && e.status === state.status && sameError(e.error, state.error)
    const state2: NumericInputState = same ? state : freeze({ text, value: e.value, status: e.status, error: e.error ? freeze({ ...e.error }) : null, suggestions: e.suggestions, focused: state.focused })
    return { state: state2, caret: text.length, textChanged: text !== state.text, valueChanged: e.value !== state.value, rejected: null, paste: null, step: extra.step ?? null }
  }

  function step(state: NumericInputState, direction: 1 | -1, options: { multiplier?: number; clamp?: 'clamp' | 'reject' | 'none' } = {}): NumericInputUpdate {
    const at = state.text.length
    if (isDigits) return unchanged(state, at, { step: { applied: false, clamped: null, reason: 'not-steppable' } })
    const multiplier = options.multiplier ?? 1
    if (!Number.isInteger(multiplier) || multiplier < 1) throw new NumberUsageError('invalid-option', `multiplier must be a whole number of 1 or more, got ${String(multiplier)}.`, 'pass e.g. 10 for a page step.')
    let base: Decimal | null = null
    let settled = false
    if (state.status === 'valid' && state.value !== null) {
      base = decimal(state.value)
      settled = true
    } else if (state.status === 'empty') base = decimal(0)
    else if (state.error?.code === 'below-min' || state.error?.code === 'above-max') base = parseNumber(state.text, { ...parseOptions, min: null, max: null }).value
    if (base === null) return unchanged(state, at, { step: { applied: false, clamped: null, reason: 'invalid-draft' } })

    const delta = multiplyDecimal(stepSize, multiplier)
    let result = direction > 0 ? addDecimal(base, delta) : subtractDecimal(base, delta)
    const floor = min ?? (allowNegative ? null : decimal(0))
    const crossed: 'min' | 'max' | null = max && compareDecimal(result, max) > 0 ? 'max' : floor && compareDecimal(result, floor) < 0 ? 'min' : null
    const policy = options.clamp ?? config.stepClamp ?? 'clamp'
    let clamped: 'min' | 'max' | null = null
    if (crossed && policy !== 'none') {
      // A draft that was empty or already out of range is always brought inside: "reject" would trap it there.
      if (policy === 'reject' && settled) return unchanged(state, at, { step: { applied: false, clamped: crossed, reason: 'out-of-range' } })
      result = crossed === 'max' ? (max as Decimal) : (floor as Decimal)
      clamped = crossed
    }
    return showValue(state, result, { step: { applied: true, clamped, reason: null } })
  }

  function setValue(state: NumericInputState, value: DecimalInput | null): NumericInputUpdate {
    if (value === null || value === undefined) return next(state, '', state.focused, 0)
    if (isDigits) {
      const digits = String(value)
      if (!ANY_DIGITS_ONLY.test(digits)) throw new NumberUsageError('invalid-value', `${JSON.stringify(digits)} is not a digit string.`, 'pass digits only, e.g. "004512", or null for empty.')
      return showValue(state, normalizeDigits(digits).text)
    }
    return showValue(state, decimal(value))
  }

  const BLANK: NumericInputState = freeze({ text: '', value: null, status: 'empty', error: null, suggestions: EMPTY_SUGGESTIONS, focused: false })

  function beforeInput(state: NumericInputState, event: BeforeInputEventLike): BeforeInputUpdate {
    const sel = { start: event.selectionStart, end: event.selectionEnd }
    const handled = (update: NumericInputUpdate): BeforeInputUpdate => ({ ...update, handled: true })
    const data = event.data
    switch (event.inputType) {
      case 'insertText':
      case 'insertReplacementText':
        return typeof data === 'string' ? handled(insert(state, data, sel)) : { ...unchanged(state, range(state.text, sel).end), handled: false }
      case 'insertFromPaste':
      case 'insertFromPasteAsQuotation':
      case 'insertFromDrop':
      case 'insertFromYank':
        return typeof data === 'string' ? handled(paste(state, data, sel)) : { ...unchanged(state, range(state.text, sel).end), handled: false }
      case 'insertLineBreak':
      case 'insertParagraph':
        return handled(unchanged(state, range(state.text, sel).end))
      case 'deleteContentBackward':
        return handled(remove(state, 'backward', sel, 'character'))
      case 'deleteContentForward':
        return handled(remove(state, 'forward', sel, 'character'))
      case 'deleteWordBackward':
        return handled(remove(state, 'backward', sel, 'word'))
      case 'deleteWordForward':
        return handled(remove(state, 'forward', sel, 'word'))
      case 'deleteSoftLineBackward':
      case 'deleteHardLineBackward':
        return handled(remove(state, 'backward', sel, 'line'))
      case 'deleteSoftLineForward':
      case 'deleteHardLineForward':
        return handled(remove(state, 'forward', sel, 'line'))
      case 'deleteEntireSoftLine':
        return handled(remove(state, 'backward', { start: 0, end: state.text.length }))
      case 'deleteByCut':
      case 'deleteByDrag':
      case 'deleteContent': {
        const r = range(state.text, sel)
        return handled(r.start === r.end ? unchanged(state, r.end) : remove(state, 'backward', r))
      }
      default:
        // Composition (IME), undo/redo and anything unknown: the browser applies it; call input() afterwards.
        return { ...unchanged(state, range(state.text, sel).end), handled: false }
    }
  }

  return freeze({
    config: freeze({ ...config }),
    initial: (value?: DecimalInput | null) => (value === null || value === undefined ? BLANK : setValue(BLANK, value).state),
    beforeInput,
    insert,
    delete: remove,
    paste,
    input,
    focus,
    blur,
    step,
    setValue,
    applySuggestion: (state: NumericInputState, suggestion: NumberSuggestion) => showValue(state, suggestion.value),
    display,
    editing,
  })
}

export interface NumericInputErrorText {
  code: NumericInputErrorCode | RejectedInput['reason']
  /** What is wrong. */
  message: string
  /** What to do about it. */
  fix: string
}

export interface DescribeOptions {
  /** Default "ar". */
  language?: 'ar' | 'en'
  /** Numerals for any figure inside the message. Default "latn". */
  numerals?: NumberNumerals
}

/** Default wording for a state error: what is wrong and how to fix it, in Arabic or English. */
export function describeNumericInputError(error: NumericInputError, options: DescribeOptions = {}): NumericInputErrorText {
  if (error.code === 'too-short' || error.code === 'too-long') {
    const ar = (options.language ?? 'ar') === 'ar'
    const n = transliterateDigits(String(error.length ?? 0), options.numerals ?? 'latn')
    if (error.code === 'too-short') {
      return ar
        ? { code: error.code, message: 'الرمز أقصر من المطلوب.', fix: `عدد الخانات المطلوب: ${n}.` }
        : { code: error.code, message: 'The code is too short.', fix: `Digits required: ${n}.` }
    }
    return ar
      ? { code: error.code, message: 'الرمز أطول من المسموح.', fix: `الحد الأقصى لعدد الخانات: ${n}.` }
      : { code: error.code, message: 'The code is too long.', fix: `Maximum number of digits: ${n}.` }
  }
  const text: NumberErrorText = describeNumberError({ ...error, code: error.code }, options)
  return text
}

/** Default wording for typed input that was refused (`update.rejected`). */
export function describeRejectedInput(rejected: RejectedInput, options: DescribeOptions = {}): NumericInputErrorText {
  if (rejected.reason === 'too-long') {
    return (options.language ?? 'ar') === 'ar'
      ? { code: 'too-long', message: 'اكتمل عدد الخانات.', fix: 'احذف خانة قبل كتابة أخرى.' }
      : { code: 'too-long', message: 'All the digits are filled in.', fix: 'Delete a digit before typing another.' }
  }
  if (rejected.reason === 'decimal-not-allowed') return { ...describeNumberError({ code: 'too-many-fraction-digits', maxFractionDigits: 0 }, options), code: 'decimal-not-allowed' }
  return describeNumberError({ code: rejected.reason, char: rejected.char }, options)
}
