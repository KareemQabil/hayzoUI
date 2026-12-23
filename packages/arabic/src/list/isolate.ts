/**
 * Directional isolation for values placed inside a sentence (UAX #9 isolates, W3C "inline bidi markup").
 * Pure string helpers: no DOM, no locale data.
 *
 * FSI…PDI (U+2068…U+2069) makes the wrapped text one neutral unit for the surrounding line and lets the text
 * choose its own direction from its first strong letter, which is what `<bdi>` does in HTML.
 */
export const LRI = '\u2066'
export const RLI = '\u2067'
export const FSI = '\u2068'
export const PDI = '\u2069'

const NBSP = '\u00a0'
const ANY_DIGIT = '0-9\u0660-\u0669\u06f0-\u06f9'
const SPACE_BETWEEN_DIGITS = new RegExp(`([${ANY_DIGIT}]) (?=[${ANY_DIGIT}])`, 'g')
const ISOLATE_CONTROLS = /[\u2066-\u2069]/g

function isInitiator(ch: string): boolean {
  return ch === LRI || ch === RLI || ch === FSI
}

/**
 * Makes a value unable to break out of an isolate that wraps it: a PDI with no opener is dropped and an opener
 * with no PDI is closed at the end. Embeddings and overrides (LRE, RLE, LRO, RLO) need no repair: UAX #9 ends
 * them at the PDI of the enclosing isolate.
 */
export function balanceIsolates(text: string): string {
  if (!/[\u2066-\u2069]/.test(text)) return text
  let depth = 0
  let out = ''
  for (const ch of text) {
    if (isInitiator(ch)) depth++
    else if (ch === PDI) {
      if (depth === 0) continue
      depth--
    }
    out += ch
  }
  return out + PDI.repeat(depth)
}

/** True when the whole text is already exactly one isolate (opener first, its own PDI last). */
export function isIsolated(text: string): boolean {
  const first = text[0]
  if (first === undefined || !isInitiator(first) || !text.endsWith(PDI)) return false
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string
    if (isInitiator(ch)) depth++
    else if (ch === PDI) {
      depth--
      if (depth < 0) return false
      if (depth === 0 && i < text.length - 1) return false
    }
  }
  return depth === 0
}

/**
 * The same text with an ASCII space between two digits replaced by U+00A0. Inside any line, Arabic-Indic digit
 * groups separated by an ASCII space are drawn in reverse order (digits.ts, R-BIDI-003); U+00A0 keeps them in order.
 */
export function keepDigitGroupsInOrder(text: string): string {
  return text.replace(SPACE_BETWEEN_DIGITS, `$1${NBSP}`)
}

/**
 * Wraps a value in FSI…PDI so it cannot reorder, or be reordered by, the sentence around it.
 * Empty text stays empty and a value that is already one isolate is returned unchanged (no double wrapping).
 */
export function isolateValue(text: string): string {
  if (text === '') return ''
  const safe = balanceIsolates(text)
  return isIsolated(safe) ? safe : FSI + safe + PDI
}

/** Removes isolate controls (U+2066–U+2069) for plain-text sinks and for comparing strings in tests. */
export function stripIsolates(text: string): string {
  return text.replace(ISOLATE_CONTROLS, '')
}

export interface IsolatedSegment {
  /** `value` for the content of a top-level isolate, `text` for everything else. */
  type: 'text' | 'value'
  /** The segment without its wrapping isolate controls. */
  value: string
  /** Only on `value`: the direction its isolate asked for — `auto` for FSI (`<bdi>`), `ltr` for LRI, `rtl` for RLI. */
  dir?: 'auto' | 'ltr' | 'rtl'
}

/** Splits text at its top-level isolates. The inverse of joining `text` segments with isolated `value` segments. */
export function splitIsolates(text: string): IsolatedSegment[] {
  const out: IsolatedSegment[] = []
  let depth = 0
  let buffer = ''
  let dir: IsolatedSegment['dir'] = 'auto'
  const push = (type: IsolatedSegment['type']) => {
    if (type === 'value') out.push({ type, value: buffer, dir })
    else if (buffer !== '') out.push({ type, value: buffer })
    buffer = ''
  }
  for (const ch of text) {
    if (isInitiator(ch)) {
      if (depth === 0) {
        push('text')
        depth = 1
        dir = ch === LRI ? 'ltr' : ch === RLI ? 'rtl' : 'auto'
        continue
      }
      depth++
    } else if (ch === PDI && depth > 0) {
      depth--
      if (depth === 0) {
        push('value')
        continue
      }
    }
    buffer += ch
  }
  push(depth > 0 ? 'value' : 'text')
  return out
}
