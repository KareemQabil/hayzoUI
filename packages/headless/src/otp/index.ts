/**
 * @hayzo/headless/otp — the engine of a segmented one-time-code input.
 *
 * Cells hold canonical ASCII characters whatever was typed: Arabic-Indic «١٢٣», Extended «۱۲۳», fullwidth and
 * every other Unicode decimal digit become "123". Paste is distributed across the cells, Backspace behaves like
 * people expect from separate boxes, and a `complete` effect fires when the last cell is filled.
 *
 * Cell order is ALWAYS left to right — cell 0 is the leftmost box and ArrowRight moves to the next cell — in
 * RTL interfaces too. This module therefore takes no direction at all. The reason is in README.md.
 *
 * Pure reducer; no DOM. Evidence level: unit-verified only.
 */
import { formatCount, stripBidiControls, toDisplayDigits, type DisplayNumerals } from '@hayzo/arabic'
import type { KeyInput } from '../keyboard/index'

export type { DisplayNumerals, KeyInput }

export const DEFAULT_OTP_LENGTH = 6
export const MAX_OTP_LENGTH = 64

export interface OtpOptions {
  /** Number of cells. Default 6. */
  length?: number
  /** 'numeric' (default): digits only. 'alphanumeric': ASCII letters and digits, case kept as typed. */
  type?: 'numeric' | 'alphanumeric'
  /**
   * 'strict' (default): pasted text must be the code itself, optionally with spaces or dashes between groups.
   * 'extract': also accept a longer text (a whole SMS) when it contains exactly one run of `length` code
   * characters. Zero or several candidates are rejected — the engine never picks one for the user.
   */
  paste?: 'strict' | 'extract'
}

export interface OtpState {
  /** One entry per cell, left to right. A canonical ASCII character, or null for an empty cell. */
  readonly cells: readonly (string | null)[]
  /** The cell that has (or would get) focus. Always a valid index. */
  readonly focused: number
}

export type OtpRejectCode =
  /** A typed character is not a digit (or not a letter / digit in alphanumeric mode). */
  | 'INVALID_CHARACTER'
  /** Pasted text contains something that is neither a code character nor a separator. */
  | 'PASTE_INVALID'
  /** Pasted code has more characters than there are cells from the paste position. */
  | 'PASTE_TOO_LONG'
  /** 'extract' mode found more than one candidate code in the pasted text. */
  | 'PASTE_AMBIGUOUS'

export type OtpAction =
  /** Text typed into the focused cell. More than one character (SMS autofill, an IME) is handled as a paste. */
  | { type: 'input'; text: string }
  | { type: 'paste'; text: string }
  | { type: 'backspace' }
  | { type: 'delete' }
  | { type: 'key'; key: KeyInput }
  /** The person clicked or tabbed into a cell. Lands on the first empty cell when `index` is beyond it. */
  | { type: 'focus'; index: number }
  /** Arrow keys / Home / End. 'prev' is the cell to the LEFT, 'next' the cell to the RIGHT, in every interface. */
  | { type: 'move'; to: 'prev' | 'next' | 'first' | 'last' }
  | { type: 'clear' }

export type OtpEffect =
  /** Move DOM focus to this cell. */
  | { type: 'focus'; index: number }
  /** Every cell is filled. Fires again if a complete code is edited into a different complete code. */
  | { type: 'complete'; code: string }
  /** Input was refused and nothing changed. `text` is what was offered. */
  | { type: 'rejected'; code: OtpRejectCode; text: string }

export interface OtpTransition {
  readonly state: OtpState
  readonly effects: readonly OtpEffect[]
}

export interface OtpKeyResult extends OtpTransition {
  /** False when the key is not ours (a character key, Tab, a chord): let the event through. */
  readonly handled: boolean
}

export type OtpUsageErrorCode = 'INVALID_LENGTH' | 'INVALID_VALUE'

/** Thrown for developer mistakes only (a length of 0, a programmatic value that is not a code). */
export class OtpUsageError extends Error {
  readonly code: OtpUsageErrorCode
  readonly fix: string
  constructor(code: OtpUsageErrorCode, problem: string, fix: string) {
    super(`[hayzo/otp:${code}] ${problem} Fix: ${fix}`)
    this.name = 'OtpUsageError'
    this.code = code
    this.fix = fix
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

const DECIMAL_DIGIT = /^\p{Nd}$/u
/** Removed from pasted text without comment: whitespace of any kind, hyphens and dashes, invisible format characters. */
const SEPARATOR = /^[\s\u00a0\u00ad\u202f\-\u2010-\u2015\u200b-\u200d\u2060\ufeff]$/u

/**
 * The value 0…9 of any Unicode decimal digit, or null. Unicode encodes every digit set as ten consecutive code
 * points in ascending order, and sets that touch each other still come in whole tens (the test suite checks this
 * against the running engine's Unicode tables), so the offset from the start of the run, modulo 10, is the value.
 */
export function decimalDigitValue(char: string): number | null {
  const code = char.codePointAt(0)
  if (code === undefined || char.length !== String.fromCodePoint(code).length) return null
  if (code >= 0x30 && code <= 0x39) return code - 0x30
  if (code < 0x80 || !DECIMAL_DIGIT.test(char)) return null
  let start = code
  while (start > 0 && DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) start -= 1
  return (code - start) % 10
}

/** The canonical cell character for one typed character, or null when it is not allowed. */
function canonical(char: string, alphanumeric: boolean): string | null {
  const digit = decimalDigitValue(char)
  if (digit !== null) return String(digit)
  if (alphanumeric && /^[A-Za-z]$/.test(char)) return char
  return null
}

interface Resolved {
  length: number
  alphanumeric: boolean
  extract: boolean
}

function resolve(options: OtpOptions): Resolved {
  const length = options.length ?? DEFAULT_OTP_LENGTH
  if (!Number.isInteger(length) || length < 1 || length > MAX_OTP_LENGTH) {
    throw new OtpUsageError('INVALID_LENGTH', `length must be a whole number from 1 to ${MAX_OTP_LENGTH}, got ${String(length)}.`, 'pass the number of characters in the code, e.g. { length: 6 }.')
  }
  return { length, alphanumeric: options.type === 'alphanumeric', extract: options.paste === 'extract' }
}

type Cleaned = { ok: true; chars: string[] } | { ok: false; code: OtpRejectCode }

/** Pasted text → code characters, or the reason it is not a code. */
function cleanPaste(text: string, config: Resolved): Cleaned {
  const visible = [...stripBidiControls(text).text]
  const strict: string[] = []
  let clean = true
  for (const char of visible) {
    if (SEPARATOR.test(char)) continue
    const c = canonical(char, config.alphanumeric)
    if (c === null) {
      clean = false
      break
    }
    strict.push(c)
  }
  if (clean) return { ok: true, chars: strict }
  if (!config.extract) return { ok: false, code: 'PASTE_INVALID' }
  // Extract: maximal runs of code characters; exactly one of the right length is a code.
  const runs: string[][] = []
  let run: string[] = []
  for (const char of visible) {
    const c = canonical(char, config.alphanumeric)
    if (c !== null) {
      run.push(c)
      continue
    }
    if (run.length > 0) runs.push(run)
    run = []
  }
  if (run.length > 0) runs.push(run)
  const candidates = runs.filter((r) => r.length === config.length)
  if (candidates.length === 1) return { ok: true, chars: candidates[0]! }
  return { ok: false, code: candidates.length === 0 ? 'PASTE_INVALID' : 'PASTE_AMBIGUOUS' }
}

// ---------------------------------------------------------------------------
// State helpers
// ---------------------------------------------------------------------------

/** All cells empty, focus on the first. */
export function initialOtp(options: OtpOptions = {}): OtpState {
  const { length } = resolve(options)
  return { cells: new Array<string | null>(length).fill(null), focused: 0 }
}

/** The furthest cell focus may sit on: the first empty cell, or the last cell when all are filled. */
function focusLimit(cells: readonly (string | null)[]): number {
  const firstEmpty = cells.indexOf(null)
  return firstEmpty === -1 ? cells.length - 1 : firstEmpty
}

/** The complete code, or null while any cell is empty. This is the value to submit. */
export function otpCode(state: OtpState): string | null {
  return state.cells.includes(null) ? null : state.cells.join('')
}

/**
 * A state from developer data (a controlled value, a test). `null` is empty; a string fills from the first cell.
 * Throws {@link OtpUsageError} when the string is not a (partial) code: programmatic values are not "corrected".
 */
export function otpFromValue(value: string | null, options: OtpOptions = {}): OtpState {
  const config = resolve(options)
  const cells = new Array<string | null>(config.length).fill(null)
  const chars = value === null ? [] : [...value]
  if (chars.length > config.length) {
    throw new OtpUsageError('INVALID_VALUE', `The value has ${chars.length} characters but there are ${config.length} cells.`, 'pass at most `length` characters, or null for empty.')
  }
  chars.forEach((char, index) => {
    const c = canonical(char, config.alphanumeric)
    if (c === null) {
      throw new OtpUsageError('INVALID_VALUE', `Character ${index + 1} of the value is not a ${config.alphanumeric ? 'letter or digit' : 'digit'}.`, 'pass digits only (any numeral system), or set type: "alphanumeric".')
    }
    cells[index] = c
  })
  return { cells, focused: focusLimit(cells) }
}

const NO_EFFECTS: readonly OtpEffect[] = Object.freeze([])

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function otpReducer(state: OtpState, action: OtpAction, options: OtpOptions = {}): OtpTransition {
  const config = resolve(options)
  const length = config.length
  const effects: OtpEffect[] = []

  const finish = (cells: readonly (string | null)[], focused: number): OtpTransition => {
    const cellsChanged = cells !== state.cells
    const bounded = Math.max(0, Math.min(focused, focusLimit(cells)))
    if (bounded !== state.focused) effects.push({ type: 'focus', index: bounded })
    if (cellsChanged && !cells.includes(null)) effects.push({ type: 'complete', code: cells.join('') })
    if (!cellsChanged && bounded === state.focused) return { state, effects: effects.length === 0 ? NO_EFFECTS : effects }
    return { state: { cells, focused: bounded }, effects }
  }
  const reject = (code: OtpRejectCode, text: string): OtpTransition => ({ state, effects: [{ type: 'rejected', code, text }] })
  const withCell = (index: number, char: string | null): readonly (string | null)[] => {
    if (state.cells[index] === char) return state.cells
    const cells = [...state.cells]
    cells[index] = char
    return cells
  }

  const paste = (text: string): OtpTransition => {
    if (text === '') return { state, effects: NO_EFFECTS }
    const cleaned = cleanPaste(text, config)
    if (!cleaned.ok) return reject(cleaned.code, text)
    const chars = cleaned.chars
    if (chars.length === 0) return reject('PASTE_INVALID', text)
    // A full code replaces everything; a fragment goes in at the focused cell and has to fit.
    const start = chars.length === length ? 0 : state.focused
    if (start + chars.length > length) return reject('PASTE_TOO_LONG', text)
    const cells = [...state.cells]
    chars.forEach((char, offset) => {
      cells[start + offset] = char
    })
    const same = cells.every((char, index) => char === state.cells[index])
    return finish(same ? state.cells : cells, start + chars.length)
  }

  switch (action.type) {
    case 'input': {
      const chars = [...stripBidiControls(action.text).text]
      if (chars.length === 0) return { state, effects: NO_EFFECTS }
      if (chars.length > 1) return paste(action.text)
      const char = canonical(chars[0]!, config.alphanumeric)
      if (char === null) return reject('INVALID_CHARACTER', action.text)
      return finish(withCell(state.focused, char), state.focused + 1)
    }

    case 'paste':
      return paste(action.text)

    case 'backspace': {
      // A filled cell is emptied and focus stays, so the next key replaces it. An empty cell steps back first.
      if (state.cells[state.focused] !== null) return finish(withCell(state.focused, null), state.focused)
      if (state.focused === 0) return { state, effects: NO_EFFECTS }
      return finish(withCell(state.focused - 1, null), state.focused - 1)
    }

    case 'delete':
      return finish(withCell(state.focused, null), state.focused)

    case 'key': {
      const next = otpKeyAction(action.key)
      return next === null ? { state, effects: NO_EFFECTS } : otpReducer(state, next, options)
    }

    case 'focus': {
      const index = Number.isFinite(action.index) ? Math.trunc(action.index) : 0
      return finish(state.cells, Math.max(0, Math.min(index, length - 1)))
    }

    case 'move': {
      const target = action.to === 'first' ? 0 : action.to === 'last' ? length - 1 : state.focused + (action.to === 'next' ? 1 : -1)
      return finish(state.cells, target)
    }

    case 'clear':
      return finish(state.cells.every((c) => c === null) ? state.cells : new Array<string | null>(length).fill(null), 0)

    default: {
      const exhaustive: never = action
      void exhaustive
      return { state, effects: NO_EFFECTS }
    }
  }
}

/**
 * The action of a navigation or editing key, or null when the key is not ours (character keys arrive through
 * the input event, as text). There is no `dir` parameter on purpose: the cells run left to right in every
 * interface, so ArrowLeft is always the previous cell and ArrowRight the next.
 */
export function otpKeyAction(e: KeyInput): OtpAction | null {
  if (e.alt || e.ctrl || e.meta) return null
  switch (e.key) {
    case 'ArrowLeft':
      return { type: 'move', to: 'prev' }
    case 'ArrowRight':
      return { type: 'move', to: 'next' }
    case 'Home':
      return { type: 'move', to: 'first' }
    case 'End':
      return { type: 'move', to: 'last' }
    case 'Backspace':
      return { type: 'backspace' }
    case 'Delete':
      return { type: 'delete' }
    default:
      return null
  }
}

// ---------------------------------------------------------------------------
// View model and wording
// ---------------------------------------------------------------------------

export interface OtpCell {
  index: number
  /** The canonical ASCII character, or null. */
  char: string | null
  /** The character to draw, in the requested display numerals ('' when empty). */
  display: string
  filled: boolean
  focused: boolean
  /** Exactly one cell is in the tab order: the focused one. */
  tabStop: boolean
}

/** One entry per cell, left to right. `numerals` only changes what is drawn, never what is stored. */
export function otpCells(state: OtpState, options: { numerals?: DisplayNumerals } = {}): OtpCell[] {
  const numerals = options.numerals ?? 'latn'
  return state.cells.map((char, index) => ({
    index,
    char,
    display: char === null ? '' : toDisplayDigits(char, numerals),
    filled: char !== null,
    focused: index === state.focused,
    tabStop: index === state.focused,
  }))
}

/**
 * Attribute values the binding should put on the group and its inputs. Plain data: nothing here touches the DOM.
 * `dir: 'ltr'` on the group is what keeps cell 0 on the left inside an RTL page.
 */
export function otpInputHints(options: OtpOptions = {}): {
  dir: 'ltr'
  inputMode: 'numeric' | 'text'
  autoComplete: 'one-time-code'
  autoCapitalize: 'off' | 'characters'
  maxLength: number
} {
  const config = resolve(options)
  return {
    dir: 'ltr',
    inputMode: config.alphanumeric ? 'text' : 'numeric',
    autoComplete: 'one-time-code',
    autoCapitalize: config.alphanumeric ? 'characters' : 'off',
    // Not 1: SMS autofill and some keyboards deliver the whole code into the focused input.
    maxLength: config.length,
  }
}

export interface OtpTextOptions {
  /** Default 'ar'. */
  language?: 'ar' | 'en'
  /** Default: 'arab' for Arabic, 'latn' for English. */
  numerals?: DisplayNumerals
}

/** Accessible name of one cell: «الخانة ٢ من ٦» / "Character 2 of 6". `index` is 0-based. */
export function describeOtpCell(index: number, length: number, options: OtpTextOptions = {}): string {
  const language = options.language ?? 'ar'
  const numerals = options.numerals ?? (language === 'ar' ? 'arab' : 'latn')
  const position = formatCount(index + 1, numerals)
  const total = formatCount(length, numerals)
  return language === 'ar' ? `الخانة ${position} من ${total}` : `Character ${position} of ${total}`
}

const REJECT_TEXT: Readonly<Record<OtpRejectCode, { ar: string; en: string }>> = Object.freeze({
  INVALID_CHARACTER: { ar: 'الرمز أرقام فقط. اكتب رقمًا.', en: 'The code is digits only. Type a digit.' },
  PASTE_INVALID: { ar: 'النص الملصق ليس رمزًا. الصق الرمز وحده.', en: 'The pasted text is not a code. Paste the code on its own.' },
  PASTE_TOO_LONG: { ar: 'النص الملصق أطول من الخانات المتاحة. الصق الرمز وحده.', en: 'The pasted text is longer than the cells available. Paste the code on its own.' },
  PASTE_AMBIGUOUS: { ar: 'في النص الملصق أكثر من رمز محتمل. الصق الرمز وحده.', en: 'The pasted text holds more than one possible code. Paste the code on its own.' },
})

const ALPHANUMERIC_CHARACTER = { ar: 'الرمز حروف إنجليزية وأرقام فقط.', en: 'The code is English letters and digits only.' }

/** A neutral sentence for a `rejected` effect: what is wrong and what to do, in Arabic or English. */
export function describeOtpRejection(code: OtpRejectCode, options: { language?: 'ar' | 'en'; type?: 'numeric' | 'alphanumeric' } = {}): string {
  const language = options.language ?? 'ar'
  if (code === 'INVALID_CHARACTER' && options.type === 'alphanumeric') return ALPHANUMERIC_CHARACTER[language]
  return REJECT_TEXT[code][language]
}

// ---------------------------------------------------------------------------
// One-call form
// ---------------------------------------------------------------------------

export interface Otp {
  readonly length: number
  readonly initial: OtpState
  reduce(state: OtpState, action: OtpAction): OtpTransition
  /** Text from the input event of the focused cell. */
  input(state: OtpState, text: string): OtpTransition
  paste(state: OtpState, text: string): OtpTransition
  key(state: OtpState, e: KeyInput): OtpKeyResult
  focus(state: OtpState, index: number): OtpTransition
  clear(state: OtpState): OtpTransition
  /** The complete code or null. */
  code(state: OtpState): string | null
  cells(state: OtpState, options?: { numerals?: DisplayNumerals }): OtpCell[]
  fromValue(value: string | null): OtpState
}

/** The short form: `createOtp()` is a six-digit code input. */
export function createOtp(options: OtpOptions = {}): Otp {
  const { length } = resolve(options)
  return {
    length,
    initial: initialOtp(options),
    reduce: (state, action) => otpReducer(state, action, options),
    input: (state, text) => otpReducer(state, { type: 'input', text }, options),
    paste: (state, text) => otpReducer(state, { type: 'paste', text }, options),
    key(state, e) {
      const action = otpKeyAction(e)
      if (action === null) return { state, effects: NO_EFFECTS, handled: false }
      return { ...otpReducer(state, action, options), handled: true }
    },
    focus: (state, index) => otpReducer(state, { type: 'focus', index }, options),
    clear: (state) => otpReducer(state, { type: 'clear' }, options),
    code: otpCode,
    cells: otpCells,
    fromValue: (value) => otpFromValue(value, options),
  }
}
