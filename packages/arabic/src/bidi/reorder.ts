// UAX #9 rules L2 (reordering) and L4 (mirroring), visual runs, and the one-call visualOrder().
// Pure. A "line" here is a paragraph: text is split at paragraph separators and each line is reordered on its own.
import { B, bidiClassId, mirrorOf } from './data'
import { BidiError, type ParagraphDirection } from './errors'
import { resolveLevels, type ResolvedLevels } from './resolve'

/** Levels as returned by `resolveLevels` (the whole result or just its `levels`), one per UTF-16 code unit. */
export type LevelsInput = ArrayLike<number> | Pick<ResolvedLevels, 'levels'>

export interface ReorderOptions {
  /** L4: replace characters that have a mirrored counterpart with it when their level is odd — «(» ↔ «)». Default false. */
  mirror?: boolean
  /**
   * Drop the invisible directional formatting characters (LRM, RLM, ALM, LRE, RLE, LRO, RLO, PDF, LRI, RLI, FSI,
   * PDI) from the visual string; they have done their work once the order is resolved. Default false.
   */
  stripControls?: boolean
  /**
   * Where a paragraph separator (line feed, U+2029, …) goes. `'line-end'` (default) keeps it after the
   * characters of its line, so a multi-line string stays multi-line. `'reorder'` is the letter of rule L2: the
   * separator carries the paragraph level and is reordered with the line, which puts it at the left edge of
   * a right-to-left line — only useful to compare against the Unicode conformance data.
   */
  separators?: 'line-end' | 'reorder'
}

export interface VisualOrder {
  /** The characters in the order they are drawn, from the left edge to the right edge of each line. */
  text: string
  /**
   * For each UTF-16 code unit of `text`: the offset of that code unit in the logical string. Always as long as
   * `text`. With `mirror`, a character whose mirrored counterpart has another UTF-16 length (only U+221D ↔
   * U+1DB10 in Unicode 18) repeats an offset or shares one; without `mirror` the two maps are exact inverses.
   */
  visualToLogical: number[]
  /** For each UTF-16 code unit of the logical string: its offset in `text`, or -1 if it was stripped. */
  logicalToVisual: number[]
}

export interface BidiRun {
  /** Logical UTF-16 offset of the first code unit of the run. */
  start: number
  /** Logical UTF-16 offset after the last code unit of the run. */
  end: number
  level: number
  /** `'rtl'` (odd level): the characters of the run are drawn from right to left. */
  direction: 'ltr' | 'rtl'
  /** Logical substring `text.slice(start, end)`. */
  text: string
}

const isBidiControl = (cp: number) => cp === 0x200e || cp === 0x200f || cp === 0x061c || (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069)

function levelsOf(text: string, input: LevelsInput): ArrayLike<number> {
  const levels: ArrayLike<number> = 'levels' in input ? input.levels : input
  if (levels.length !== text.length) {
    throw new BidiError(
      'bidi/levels-length-mismatch',
      {
        ar: `عدد المستويات (${levels.length}) لا يساوي طول النص (${text.length} وحدة UTF-16).`,
        en: `Got ${levels.length} levels for a text of ${text.length} UTF-16 code units.`,
      },
      {
        ar: 'مرّر ناتج resolveLevels للنص نفسه دون تعديل النص بعدها.',
        en: 'Pass the result of resolveLevels(text) for this exact text; resolve again after any edit.',
      },
    )
  }
  return levels
}

interface Line {
  /** Code points of the whole text. */
  cps: number[]
  /** UTF-16 offset of each code point. */
  offsets: number[]
  /** Level of each code point. */
  levels: number[]
  /** Lines as [from, to, separatorEnd) over code-point indexes: content, then its paragraph separator. */
  lines: Array<[number, number, number]>
}

function decode(text: string, input: LevelsInput, separators: 'line-end' | 'reorder' = 'line-end'): Line {
  const unitLevels = levelsOf(text, input)
  const cps: number[] = []
  const offsets: number[] = []
  const levels: number[] = []
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    const level = unitLevels[i]!
    if (!Number.isInteger(level) || level < 0 || level > 126) {
      throw new BidiError(
        'bidi/invalid-level',
        { ar: `مستوى غير صالح عند الموضع ${i}: ${String(level)}.`, en: `Invalid embedding level at offset ${i}: ${String(level)}.` },
        { ar: 'المستويات أعداد صحيحة من 0 إلى 126 كما يُرجعها resolveLevels.', en: 'Levels are integers from 0 to 126, as returned by resolveLevels.' },
      )
    }
    cps.push(cp)
    offsets.push(i)
    levels.push(level)
    i += cp > 0xffff ? 2 : 1
  }
  const lines: Array<[number, number, number]> = []
  for (let from = 0; from < cps.length; ) {
    let to = from
    while (to < cps.length && bidiClassId(cps[to]!) !== B) to++
    let separatorEnd = to
    if (to < cps.length) separatorEnd += cps[to]! === 0x0d && cps[to + 1] === 0x0a ? 2 : 1
    lines.push(separators === 'reorder' ? [from, separatorEnd, separatorEnd] : [from, to, separatorEnd])
    from = separatorEnd
  }
  return { cps, offsets, levels, lines }
}

/** L2 for one line: code-point indexes [from, to) in visual order. */
function reorderLine(levels: number[], from: number, to: number): number[] {
  const order: number[] = []
  let highest = 0
  let lowestOdd = 127
  for (let i = from; i < to; i++) {
    order.push(i)
    const level = levels[i]!
    if (level > highest) highest = level
    if (level & 1 && level < lowestOdd) lowestOdd = level
  }
  for (let level = highest; level >= lowestOdd; level--) {
    for (let i = 0; i < order.length; ) {
      if (levels[order[i]!]! < level) {
        i++
        continue
      }
      let j = i + 1
      while (j < order.length && levels[order[j]!]! >= level) j++
      for (let a = i, b = j - 1; a < b; a++, b--) {
        const swap = order[a]!
        order[a] = order[b]!
        order[b] = swap
      }
      i = j
    }
  }
  return order
}

/**
 * Puts `text` in visual order (UAX #9 L2) given its resolved levels.
 *
 * ```ts
 * const levels = resolveLevels('اشتريت iPhone')
 * reorderVisual('اشتريت iPhone', levels).text // 'iPhone تيرتشا'
 * ```
 *
 * With the default options the result is a permutation of the input. A paragraph separator stays at the end
 * of its line. The result is for devices and tests that have no bidi support of their own: showing it in a
 * browser would reorder it a second time.
 */
export function reorderVisual(text: string, levels: LevelsInput, options: ReorderOptions = {}): VisualOrder {
  const { cps, offsets, levels: cpLevels, lines } = decode(text, levels, options.separators)
  const mirror = options.mirror === true
  const strip = options.stripControls === true
  let out = ''
  const visualToLogical: number[] = []
  const logicalToVisual: number[] = new Array<number>(text.length).fill(-1)
  const emit = (index: number, mirrored: boolean) => {
    const cp = cps[index]!
    if (strip && isBidiControl(cp)) return
    const offset = offsets[index]!
    const shown = mirrored ? mirrorOf(cp) : cp
    // A mirrored character can be longer or shorter than the original in UTF-16 (U+221D ↔ U+1DB10), so the two
    // maps are filled per code unit of their own side; the extra unit of the longer side points at the last
    // unit of the shorter one.
    const units = cp > 0xffff ? 2 : 1
    const shownUnits = shown > 0xffff ? 2 : 1
    for (let u = 0; u < units; u++) logicalToVisual[offset + u] = out.length + Math.min(u, shownUnits - 1)
    for (let u = 0; u < shownUnits; u++) visualToLogical.push(offset + Math.min(u, units - 1))
    out += String.fromCodePoint(shown)
  }
  for (const [from, to, separatorEnd] of lines) {
    for (const index of reorderLine(cpLevels, from, to)) emit(index, mirror && (cpLevels[index]! & 1) === 1)
    for (let index = to; index < separatorEnd; index++) emit(index, false)
  }
  return { text: out, visualToLogical, logicalToVisual }
}

/**
 * The level runs of `text` in visual order, left to right — what a renderer draws, one directional run at a
 * time. A paragraph separator is a run of its own at the end of its line (CR LF: one run each).
 *
 * ```ts
 * getRuns('اشتريت iPhone', resolveLevels('اشتريت iPhone'))
 * // [{ text: 'iPhone', direction: 'ltr', level: 2, start: 7, end: 13 }, { text: 'اشتريت ', direction: 'rtl', level: 1, start: 0, end: 7 }]
 * ```
 */
export function getRuns(text: string, levels: LevelsInput): BidiRun[] {
  const { cps, offsets, levels: cpLevels, lines } = decode(text, levels)
  const endOffset = (index: number) => offsets[index]! + (cps[index]! > 0xffff ? 2 : 1)
  const runs: BidiRun[] = []
  const push = (first: number, last: number, level: number) => {
    const start = offsets[first]!
    const end = endOffset(last)
    runs.push({ start, end, level, direction: level & 1 ? 'rtl' : 'ltr', text: text.slice(start, end) })
  }
  for (const [from, to, separatorEnd] of lines) {
    const order = reorderLine(cpLevels, from, to)
    for (let i = 0; i < order.length; ) {
      const level = cpLevels[order[i]!]!
      let j = i + 1
      while (j < order.length && cpLevels[order[j]!]! === level) j++
      push(Math.min(order[i]!, order[j - 1]!), Math.max(order[i]!, order[j - 1]!), level)
      i = j
    }
    for (let index = to; index < separatorEnd; index++) push(index, index, cpLevels[index]!)
  }
  return runs
}

/**
 * The string as it is drawn, left to right: levels resolved, reordered, brackets mirrored, invisible
 * directional controls dropped.
 *
 * ```ts
 * visualOrder('اشتريت iPhone') // 'iPhone تيرتشا'
 * visualOrder('(abc)', 'rtl')  // '(abc)' — the brackets swap places and are mirrored
 * ```
 *
 * For tests, diagnostics and devices without bidi support. Never show the result in a browser.
 */
export function visualOrder(text: string, direction: ParagraphDirection = 'auto'): string {
  return reorderVisual(text, resolveLevels(text, direction), { mirror: true, stripControls: true }).text
}
