// Directional isolates as plain characters: the string form of <bdi dir> / unicode-bidi: isolate.
// Pure. Use these where markup is not available (attribute values, notifications, plain-text exports, logs).
import { B, bidiClassId } from './data'
import { assertDirection, type ParagraphDirection } from './errors'

/** U+2066 LEFT-TO-RIGHT ISOLATE */
export const LRI = '\u2066'
/** U+2067 RIGHT-TO-LEFT ISOLATE */
export const RLI = '\u2067'
/** U+2068 FIRST STRONG ISOLATE */
export const FSI = '\u2068'
/** U+2069 POP DIRECTIONAL ISOLATE */
export const PDI = '\u2069'

const isInitiator = (unit: number) => unit === 0x2066 || unit === 0x2067 || unit === 0x2068

/** Removes isolate initiators that are never closed and PDIs that close nothing; matched pairs are kept. */
function dropUnmatchedIsolates(segment: string): string {
  const open: number[] = []
  const drop = new Set<number>()
  for (let i = 0; i < segment.length; i++) {
    const unit = segment.charCodeAt(i)
    if (isInitiator(unit)) open.push(i)
    else if (unit === 0x2069) {
      if (open.length > 0) open.pop()
      else drop.add(i)
    }
  }
  for (const i of open) drop.add(i)
  if (drop.size === 0) return segment
  let out = ''
  for (let i = 0; i < segment.length; i++) if (!drop.has(i)) out += segment[i]
  return out
}

/** True when `segment` is already one isolate opened by `initiator` and closed by its own PDI at the very end. */
function isWrapped(segment: string, initiator: string): boolean {
  if (segment.length < 2 || segment[0] !== initiator || segment[segment.length - 1] !== PDI) return false
  let depth = 0
  for (let i = 0; i < segment.length; i++) {
    const unit = segment.charCodeAt(i)
    if (isInitiator(unit)) depth++
    else if (unit === 0x2069) {
      depth--
      if (depth === 0) return i === segment.length - 1
      if (depth < 0) return false
    }
  }
  return false
}

function wrapSegment(segment: string, initiator: string): string {
  if (segment === '') return ''
  if (isWrapped(segment, initiator)) return segment
  return initiator + dropUnmatchedIsolates(segment) + PDI
}

/**
 * Wraps `text` in a directional isolate so that it cannot reorder, or be reordered by, the text around it.
 *
 * ```ts
 * `العميل ${isolate(name)} أضاف تعليقًا` // name may be Arabic, Latin or mixed: first strong decides (FSI)
 * isolate('C++', 'ltr')                  // LRI C++ PDI
 * ```
 *
 * - `'auto'` (default) uses FSI, `'ltr'` LRI, `'rtl'` RLI.
 * - An empty string stays empty. Text that is already exactly one isolate of the same kind is returned as is.
 * - An isolate cannot span paragraphs: each line of a multi-line text is wrapped on its own.
 * - Isolate characters inside `text` that are unmatched (an initiator never closed, a PDI that closes nothing)
 *   are removed, otherwise they would break out of the wrapper. Everything else is kept.
 *
 * In HTML prefer `<bdi>` or `dir` on an element; these characters are for strings.
 */
export function isolate(text: string, direction: ParagraphDirection = 'auto'): string {
  assertDirection(direction, 'direction')
  const initiator = direction === 'ltr' ? LRI : direction === 'rtl' ? RLI : FSI
  let out = ''
  let from = 0
  for (let i = 0; i < text.length; i++) {
    if (bidiClassId(text.charCodeAt(i)) !== B) continue
    out += wrapSegment(text.slice(from, i), initiator) + text[i]
    from = i + 1
  }
  return out + wrapSegment(text.slice(from), initiator)
}

/**
 * Isolates an identifier, code, phone number or any typed value as left-to-right: `LRI … PDI`.
 *
 * ```ts
 * `رقم الطلب ${embedLtr('ORD-2024/15')}` // the code keeps its own order inside the Arabic sentence
 * ```
 *
 * This fixes the order of the value relative to the sentence. It does not fix digit groups separated by an
 * ordinary space inside the value (Arabic-Indic groups still swap, even inside an isolate): format numbers
 * with U+00A0 / U+202F, and check with `detectReorderedDigitGroups`.
 */
export function embedLtr(text: string): string {
  return isolate(text, 'ltr')
}

/**
 * Removes the four isolate characters (LRI, RLI, FSI, PDI) and nothing else — the inverse of `isolate` for
 * text that had none of its own. To remove every invisible directional control use `stripBidiControls`.
 */
export function stripIsolates(text: string): string {
  return text.replace(/[\u2066-\u2069]/g, '')
}
