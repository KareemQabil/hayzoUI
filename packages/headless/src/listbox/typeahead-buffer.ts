/**
 * Typeahead as reducer state.
 *
 * The typeahead engine (../typeahead) keeps its buffer in a closure and reads a clock. A reducer needs
 * the buffer in its state. This file bridges the two without re-implementing any matching:
 *
 *   - `typeaheadStep` decides what the buffer becomes after a keystroke (timeout, ignored input) using the
 *     engine's own normalisation;
 *   - `createTypeaheadMatcher` asks the engine "which key does this whole buffer select from here?" by
 *     driving one engine instance with a zero timeout and an always-advancing private clock, so every call
 *     starts from an empty engine buffer while the engine's label cache is kept.
 */
import { createTypeahead, normalizeTypeaheadText } from '../typeahead/index'

export interface TypeaheadBuffer {
  /** The raw accepted characters, in typing order. */
  readonly text: string
  /** Clock reading of the last accepted keystroke. */
  readonly at: number
}

export const EMPTY_TYPEAHEAD: TypeaheadBuffer = Object.freeze({ text: '', at: 0 })

/** (whole buffer, focused key) → key to move to, or null. */
export type TypeaheadMatcher = (buffer: string, from: string | null) => string | null

// Zero-width and bidi control characters. A keyboard can type them (RLM, LRM, ZWNJ) and bidi-safe data
// carries them at the start of labels; nobody sees them, so they take no part in type-to-select.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u061c\ufeff]/g

function visible(text: string): string {
  return typeof text === 'string' ? text.replace(INVISIBLE, '') : ''
}

export function createTypeaheadMatcher(keys: readonly string[], textOf: (key: string) => string): TypeaheadMatcher {
  let tick = 0
  const engine = createTypeahead({ timeoutMs: 0, now: () => ++tick })
  const labelOf = (key: string): string => visible(textOf(key))
  return (buffer, from) => engine.search(buffer, keys, labelOf, from)
}

function comparable(text: string): string {
  const normalised = normalizeTypeaheadText(text)
  let i = 0
  while (i < normalised.length && normalised.charCodeAt(i) === 0x20) i++
  return i === 0 ? normalised : normalised.slice(i)
}

/**
 * The buffer after typing `text` at time `now`.
 *
 * A keystroke more than `timeoutMs` after the last accepted one starts a new buffer. Input that adds
 * nothing once normalised (a bare diacritic, tatweel, a lone hamza, a leading or doubled space, an
 * invisible format character such as RLM or ZWNJ) is `ignored`: it is not appended and does not refresh
 * the timeout. Invisible format characters are never stored in the buffer.
 */
export function typeaheadStep(
  previous: TypeaheadBuffer,
  input: string,
  now: number,
  timeoutMs: number,
): { buffer: TypeaheadBuffer; ignored: boolean } {
  const text = visible(input)
  const expired = previous.text !== '' && now - previous.at > timeoutMs
  const base = expired ? '' : previous.text
  if (comparable(base + text) === comparable(base)) {
    return { buffer: expired ? EMPTY_TYPEAHEAD : previous, ignored: true }
  }
  return { buffer: { text: base + text, at: now }, ignored: false }
}

/** Whether a buffer is still collecting characters at time `now`. */
export function typeaheadActive(buffer: TypeaheadBuffer, now: number, timeoutMs: number): boolean {
  return buffer.text !== '' && now - buffer.at <= timeoutMs
}

/**
 * Whether a `KeyboardEvent.key` value is text rather than a named key.
 *
 * Named keys are ASCII identifiers of two or more characters ('Enter', 'ArrowDown', 'F5', 'Dead',
 * 'Process', 'Unidentified'). Everything else is text — including values longer than one character:
 * the «لا» key of an Arabic keyboard reports the two-letter string "لا".
 */
export function isTextKey(key: string): boolean {
  if (typeof key !== 'string' || key === '') return false
  return !/^[A-Za-z][A-Za-z0-9]+$/.test(key)
}

/**
 * Whether an event extends the buffer under the logical clock: committed text, or a text key without a
 * chord. The Space key does not: without a real clock "a moment later" cannot be told from "at once", and
 * Space after a jump has to activate the option it landed on.
 */
export function extendsLogicalBuffer(event: {
  type: string
  key?: string | null
  ctrl?: boolean
  meta?: boolean
  alt?: boolean
}): boolean {
  if (event.type === 'text') return true
  if (event.type !== 'key' || typeof event.key !== 'string' || event.key === ' ') return false
  return isTextKey(event.key) && event.ctrl !== true && event.meta !== true && event.alt !== true
}

/**
 * A clock for controllers created without `now`. It cannot measure silence, so it approximates:
 * consecutive text keystrokes are one tick apart (the buffer keeps growing) and any other event,
 * the Space key included, jumps far past every timeout (the next keystroke starts a new buffer).
 */
export function createLogicalClock(): { now: () => number; tick: (isText: boolean) => void } {
  let t = 0
  return {
    now: () => t,
    tick: (isText) => {
      t += isText ? 1 : 0x40000000
    },
  }
}
