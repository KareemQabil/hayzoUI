// Grapheme clusters and truncation that respects them. Pure: `Intl.Segmenter` when the runtime has it, a small
// UAX #29 subset otherwise.
import { scanBidiControls } from '../security'
import { invalidMax } from './errors'

let segmenter: Intl.Segmenter | null | undefined

function platformSegmenter(): Intl.Segmenter | null {
  if (segmenter !== undefined) return segmenter
  try {
    segmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
  } catch {
    segmenter = null
  }
  return segmenter
}

const MARK = /\p{M}/u
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u
const FORMAT_OR_CONTROL = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u

const G_OTHER = 0
const G_CR = 1
const G_LF = 2
const G_CONTROL = 3
const G_EXTEND = 4
const G_ZWJ = 5
const G_PREPEND = 6
const G_RI = 7
const G_PICT = 8

function graphemeClass(cp: number, ch: string): number {
  if (cp < 0x300) {
    if (cp === 0x0d) return G_CR
    if (cp === 0x0a) return G_LF
    if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || cp === 0xad) return G_CONTROL
    if (cp === 0xa9 || cp === 0xae) return G_PICT
    return G_OTHER
  }
  if (cp === 0x200d) return G_ZWJ
  if (cp === 0x200c) return G_EXTEND
  // Arabic prepended concatenation marks: the number sign and its relatives take the digits that follow.
  if ((cp >= 0x0600 && cp <= 0x0605) || cp === 0x06dd || cp === 0x070f || cp === 0x0890 || cp === 0x0891 || cp === 0x08e2 || cp === 0x110bd || cp === 0x110cd) return G_PREPEND
  if (cp >= 0x1f1e6 && cp <= 0x1f1ff) return G_RI
  if ((cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f)) return G_EXTEND
  if (MARK.test(ch)) return G_EXTEND
  if (FORMAT_OR_CONTROL.test(ch)) return G_CONTROL
  if (PICTOGRAPHIC.test(ch)) return G_PICT
  return G_OTHER
}

/**
 * Grapheme clusters without `Intl.Segmenter`: UAX #29 rules GB3–GB5, GB9, GB9a, GB9b, GB11–GB13. It keeps a
 * letter with its tashkeel, a surrogate pair, an emoji ZWJ sequence, a flag and CR LF together. It does not know
 * Hangul syllables (GB6–GB8) or Indic conjuncts (GB9c). Exported for runtimes without the platform segmenter and
 * for the tests that compare the two.
 */
export function fallbackGraphemes(text: string): string[] {
  const out: string[] = []
  const n = text.length
  let start = 0
  let prev = -1
  let riCount = 0
  /** The cluster so far is Extended_Pictographic Extend*; `pictJoin` adds: and then a ZWJ. */
  let pict = false
  let pictJoin = false
  let i = 0
  while (i < n) {
    const cp = text.codePointAt(i) as number
    const ch = String.fromCodePoint(cp)
    const cls = graphemeClass(cp, ch)
    let breakBefore: boolean
    if (prev === -1) breakBefore = false
    else if (prev === G_CR && cls === G_LF) breakBefore = false
    else if (prev === G_CONTROL || prev === G_CR || prev === G_LF) breakBefore = true
    else if (cls === G_CONTROL || cls === G_CR || cls === G_LF) breakBefore = true
    else if (cls === G_EXTEND || cls === G_ZWJ) breakBefore = false
    else if (prev === G_PREPEND) breakBefore = false
    else if (pictJoin && cls === G_PICT) breakBefore = false
    else if (prev === G_RI && cls === G_RI && riCount % 2 === 1) breakBefore = false
    else breakBefore = true

    if (breakBefore) {
      out.push(text.slice(start, i))
      start = i
      riCount = 0
      pict = false
      pictJoin = false
    }
    if (cls === G_RI) riCount++
    if (cls === G_PICT) {
      pict = true
      pictJoin = false
    } else if (cls === G_ZWJ) {
      pictJoin = pict
      pict = false
    } else if (cls === G_EXTEND) {
      pictJoin = false
    } else {
      pict = false
      pictJoin = false
    }
    prev = cls
    i += ch.length
  }
  if (start < n) out.push(text.slice(start))
  return out
}

/** The text as extended grapheme clusters: what a reader counts as one character. */
export function graphemes(text: string): string[] {
  if (text === '') return []
  const seg = platformSegmenter()
  if (!seg) return fallbackGraphemes(text)
  const out: string[] = []
  for (const part of seg.segment(text)) out.push(part.segment)
  return out
}

/** Number of grapheme clusters. «مُحَمَّد» is 4, not 8; a family emoji is 1. Use it for counters and limits shown to people. */
export function graphemeLength(text: string): number {
  if (text === '') return 0
  // Fast path: no surrogates, no marks, no joiners — every UTF-16 unit is a cluster, except CR LF.
  if (/^[\u0020-\u007e\u00a1-\u00ac\u00ae-\u02ff\u0621-\u064a\u0660-\u066f\u0671-\u06d5]*$/.test(text)) return text.length
  const seg = platformSegmenter()
  if (!seg) return fallbackGraphemes(text).length
  let count = 0
  for (const _ of seg.segment(text)) count++
  return count
}

export interface TruncateOptions {
  /**
   * Appended where the text was cut. Default '…' (U+2026). Counts toward `max`. With '' nothing marks the cut and
   * `max` is a plain limit in grapheme clusters, as for a field: lam and alef are two of them and may be parted.
   */
  ellipsis?: string
  /**
   * Which part is cut. 'end' (default) keeps the beginning: the ellipsis lands at the reading end, the left of
   * the line for Arabic. 'middle' keeps both ends (file names, long identifiers). 'start' keeps the end.
   */
  position?: 'end' | 'middle' | 'start'
  /** 'word' moves the cut back to the last space when that keeps at least half of what fits. Default 'grapheme'. */
  boundary?: 'grapheme' | 'word'
}

const LAM = 0x0644
function isAlefForm(cp: number): boolean {
  return cp === 0x0627 || cp === 0x0622 || cp === 0x0623 || cp === 0x0625 || cp === 0x0671 || cp === 0x0672 || cp === 0x0673 || cp === 0x0675
}

interface Atom {
  text: string
  /** Offset in the original string. */
  start: number
  /** Grapheme clusters inside (2 for a lam-alef). */
  size: number
  space: boolean
}

/**
 * Units a cut may fall between: grapheme clusters. With `ligatures`, lam + alef are one unit because they are drawn as
 * one: a lam cut from its alef and followed by an ellipsis reads as another word.
 */
function atoms(text: string, ligatures: boolean): Atom[] {
  const out: Atom[] = []
  let offset = 0
  for (const g of graphemes(text)) {
    const cp = g.codePointAt(0) as number
    const last = out[out.length - 1]
    if (ligatures && last && last.size === 1 && last.text.codePointAt(0) === LAM && isAlefForm(cp)) {
      last.text += g
      last.size = 2
    } else out.push({ text: g, start: offset, size: 1, space: /^\s+$/u.test(g) })
    offset += g.length
  }
  return out
}

/**
 * Closers a kept piece needs, and the closers it must lose, so that cutting does not unbalance bidi controls that
 * were balanced in the full text. Controls that were already unbalanced are left as they are: that is
 * `sanitizeForDisplay`'s job, not truncation's.
 */
function repairControls(text: string, kept: ReadonlyArray<readonly [number, number]>): { pieces: string[]; added: number } {
  const scan = scanBidiControls(text)
  const inKept = (index: number): boolean => kept.some(([s, e]) => index >= s && index < e)
  const drop = new Set<number>()
  /** A dropped PDI that was also ending embeddings (UAX #9 X6a): the PDFs that take its place. */
  const instead = new Map<number, string>()
  const closeAfter: string[] = kept.map(() => '')
  let added = 0
  if (scan.count > 0) {
    // Last control first: a closer is judged before the openers it closes.
    for (let k = scan.controls.length - 1; k >= 0; k--) {
      const c = scan.controls[k]
      if (!c || c.pairIndex === null || !inKept(c.index)) continue
      if (c.kind === 'pop-embedding' || c.kind === 'pop-isolate') {
        if (!inKept(c.pairIndex)) drop.add(c.index)
        continue
      }
      if (inKept(c.pairIndex)) {
        // An embedding or override that its isolate's PDI was closing: when that PDI goes, a PDF closes it there.
        if (drop.has(c.pairIndex)) {
          const before = instead.get(c.pairIndex)
          if (before !== undefined) added++
          instead.set(c.pairIndex, (before ?? '') + '\u202c')
        }
        continue
      }
      const piece = kept.findIndex(([s, e]) => c.index >= s && c.index < e)
      closeAfter[piece] += c.kind === 'isolate' ? '\u2069' : '\u202c'
      added++
    }
  }
  const pieces = kept.map(([s, e], k) => {
    let piece = ''
    if (drop.size === 0) piece = text.slice(s, e)
    else for (let i = s; i < e; i++) piece += drop.has(i) ? (instead.get(i) ?? '') : text.charAt(i)
    return piece + (closeAfter[k] ?? '')
  })
  return { pieces, added }
}

/**
 * Shortens text to at most `max` grapheme clusters, ellipsis included. The cut never falls inside a cluster
 * (a letter and its tashkeel, a surrogate pair, an emoji sequence), never between lam and alef when an ellipsis marks
 * it, and never leaves
 * an isolate or embedding open that the full text had closed. Text that already fits is returned unchanged.
 *
 * This is a view for display: keep the full text for the title, the tooltip and the accessible name.
 */
export function truncate(text: string, max: number, options: TruncateOptions = {}): string {
  if (typeof max !== 'number' || !Number.isInteger(max) || max < 0) throw invalidMax('truncate', max)
  if (graphemeLength(text) <= max) return text
  const ellipsis = options.ellipsis ?? '…'
  const position = options.position ?? 'end'
  const ellipsisParts = graphemes(ellipsis)
  const room = max - ellipsisParts.length
  if (room <= 0) return ellipsisParts.slice(0, max).join('')
  const all = atoms(text, ellipsisParts.length > 0)

  for (let budget = room; budget >= 0; budget--) {
    let headCount = 0
    let tailCount = 0
    if (position === 'end') headCount = takeFromStart(all, budget, options.boundary === 'word')
    else if (position === 'start') tailCount = takeFromEnd(all, budget, options.boundary === 'word')
    else {
      // The beginning gets the larger half: it is what identifies a name or a file.
      headCount = takeFromStart(all, Math.ceil(budget / 2), false)
      let used = 0
      for (let k = 0; k < headCount; k++) used += (all[k] as Atom).size
      tailCount = Math.min(takeFromEnd(all, budget - used, false), all.length - headCount)
    }
    // No whitespace next to the ellipsis.
    while (headCount > 0 && (all[headCount - 1] as Atom).space) headCount--
    while (tailCount > 0 && (all[all.length - tailCount] as Atom).space) tailCount--
    const headEnd = headCount > 0 ? endOf(all[headCount - 1] as Atom) : 0
    const tailStart = tailCount > 0 ? (all[all.length - tailCount] as Atom).start : text.length
    const kept: Array<readonly [number, number]> = [
      [0, headEnd],
      [tailStart, text.length],
    ]
    const { pieces, added } = repairControls(text, kept)
    // Closers are clusters too: give up one more unit when they would push the result over the limit.
    if (added > 0 && budget > 0) {
      let size = 0
      for (let k = 0; k < headCount; k++) size += (all[k] as Atom).size
      for (let k = all.length - tailCount; k < all.length; k++) size += (all[k] as Atom).size
      if (size + added + ellipsisParts.length > max) continue
    }
    // A dropped closer can leave the space that followed it next to the ellipsis.
    return (pieces[0] ?? '') + ellipsis + (pieces[1] ?? '').replace(/^\s+/u, '')
  }
  return ellipsisParts.slice(0, max).join('')
}

function endOf(atom: Atom): number {
  return atom.start + atom.text.length
}

/** How many atoms from the start fit in `budget` clusters. */
function takeFromStart(all: readonly Atom[], budget: number, word: boolean): number {
  let used = 0
  let count = 0
  while (count < all.length) {
    const size = (all[count] as Atom).size
    if (used + size > budget) break
    used += size
    count++
  }
  if (word && count < all.length && !(all[count] as Atom).space) {
    let back = count
    while (back > 0 && !(all[back - 1] as Atom).space) back--
    if (back > 0 && back * 2 >= count) count = back
  }
  return count
}

function takeFromEnd(all: readonly Atom[], budget: number, word: boolean): number {
  let used = 0
  let count = 0
  while (count < all.length) {
    const size = (all[all.length - 1 - count] as Atom).size
    if (used + size > budget) break
    used += size
    count++
  }
  if (word && count < all.length && !(all[all.length - 1 - count] as Atom).space) {
    let back = count
    while (back > 0 && !(all[all.length - back] as Atom).space) back--
    if (back > 0 && back * 2 >= count) count = back
  }
  return count
}
