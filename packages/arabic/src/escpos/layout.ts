// Fixed-width lines for a device where every character takes one cell. Pure.
//
// The unit is the CELL, not the UTF-16 code unit: a letter with its tashkeel is one cell, a lam-alef ligature is one
// cell, an emoji or a CJK character is two, an invisible control is none. Widths are measured on the text as it will
// be sent (after shaping), because shaping is what turns lam and alef into one character.
import { isolate, resolveLevels, reorderVisual } from '../bidi'
import { scriptRuns, type ScriptRun } from '../bidi-runs'
import { stripBidiControls } from '../digits'
import { shapeArabic } from '../shaping'
import { graphemes } from '../text'

export type LineDirection = 'rtl' | 'ltr'

export interface LineOptions {
  direction: LineDirection
  /** Replace letters by presentation forms, for a device that does not join them. */
  shaping: boolean
  /** Write each line as it is seen from left to right, for a device that does not reorder. */
  visualOrder: boolean
}

const EASTERN_GROUPS = /[\u0660-\u0669]+(?:[\u066b\u066c.,\u00a0\u202f][\u0660-\u0669]+)*/g
const INVISIBLE = /^[\p{Cf}\p{Cc}\p{M}]+$/u
const WIDE = /\p{Extended_Pictographic}/u
const EMOJI_TEXT_DEFAULT = /^[\u00a9\u00ae\u203c\u2049\u2122\u2139\u2194-\u21aa]/
const isWide = (cp: number) =>
  (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f1e6 && cp <= 0x1f1ff) || (cp >= 0x20000 && cp <= 0x3fffd)

/** Cells one grapheme cluster takes. */
function clusterWidth(cluster: string): number {
  if (INVISIBLE.test(cluster)) return 0
  const cp = cluster.codePointAt(0) as number
  return isWide(cp) || (WIDE.test(cluster) && !EMOJI_TEXT_DEFAULT.test(cluster)) ? 2 : 1
}

/**
 * How many printer cells `text` takes as it stands. `shaping: true` measures it after joining, where lam-alef is one.
 *
 * ```ts
 * cellWidth('مُحَمَّد')                       // 4
 * cellWidth('سلام')                       // 4
 * cellWidth('سلام', { shaping: true })    // 3 — لا is one character on paper
 * ```
 */
export function cellWidth(text: string, options: { shaping?: boolean } = {}): number {
  const shown = options.shaping ? shapeArabic(text, { tashkeel: 'strip' }).text : text
  let width = 0
  for (const cluster of graphemes(shown)) width += clusterWidth(cluster)
  return width
}

/** Free text made safe for one line: no line breaks, no control bytes, no stray direction marks, one kind of space. */
export function cleanText(text: string): string {
  return stripBidiControls(text.normalize('NFC'))
    .text.replace(/[\p{Cc}\p{Zl}\p{Zp}\t ]+/gu, ' ')
    .replace(/[\u200b\u2060\ufeff\u00ad]/g, '')
    .trim()
}

const TASHKEEL = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed]/g

/** Letters as the device needs them, still in logical order. Tashkeel is dropped: a cell printer cannot place it. */
export function prepareLetters(text: string, shaping: boolean): string {
  return shaping ? shapeArabic(text, { tashkeel: 'strip' }).text : text.replace(TASHKEEL, '')
}

export interface CellText {
  /** Logical text, possibly holding isolates. */
  text: string
  direction: LineDirection
}

/** Free text: its own dominant direction, and every run of the other script isolated (the rule of MixedText). */
export function mixedCell(text: string, base: LineDirection): CellText {
  const { dir, runs } = scriptRuns(text)
  // Groups of Arabic-Indic digits («٢٠٢٦-١٢-٢٣») change places inside a left-to-right isolate too: each is isolated.
  const inside = (run: ScriptRun) => (run.isolate === 'ltr' && (run.text.match(EASTERN_GROUPS)?.length ?? 0) > 1 ? run.text.replace(EASTERN_GROUPS, (group) => isolate(group, 'ltr')) : run.text)
  return { text: runs.map((run) => (run.isolate ? isolate(inside(run), run.isolate) : run.text)).join(''), direction: dir ?? base }
}

export interface Cell extends CellText {
  width: number
  align: 'start' | 'end' | 'center'
}

/**
 * One line of exactly the sum of the cells' widths. Cells are given from the start of the line (the right in Arabic).
 * Each is ordered on its own, so an amount can never trade places with the name beside it.
 */
export function composeLine(cells: readonly Cell[], options: LineOptions): string {
  const rtl = options.direction === 'rtl'
  const parts = cells.map((cell) => {
    const letters = prepareLetters(cell.text, options.shaping)
    const free = Math.max(0, cell.width - cellWidth(letters))
    const before = cell.align === 'start' ? 0 : cell.align === 'end' ? free : Math.floor(free / 2)
    const after = free - before
    if (options.visualOrder) {
      const seen = reorderVisual(letters, resolveLevels(letters, cell.direction), { mirror: true, stripControls: true }).text
      return ' '.repeat(rtl ? after : before) + seen + ' '.repeat(rtl ? before : after)
    }
    // Logical order: a strong mark on both sides keeps the padding, and the columns, in the direction of the line.
    const mark = rtl ? '\u200f' : '\u200e'
    const content = letters === '' ? '' : mark + (cell.direction === options.direction ? letters : isolate(letters, cell.direction)) + mark
    return ' '.repeat(before) + content + ' '.repeat(after)
  })
  return (options.visualOrder && rtl ? parts.reverse() : parts).join('')
}

/**
 * Breaks free text at spaces into pieces of at most `width` cells. Only a word that is itself too long is cut, between
 * letters and never between lam and alef.
 */
export function wrapText(text: string, width: number, shaping: boolean): string[] {
  const measure = (piece: string) => cellWidth(prepareLetters(piece, shaping))
  const lines: string[] = []
  let line = ''
  for (let word of text.split(' ')) {
    if (word === '') continue
    const joined = line === '' ? word : `${line} ${word}`
    if (measure(joined) <= width) {
      line = joined
      continue
    }
    if (line !== '') lines.push(line)
    while (measure(word) > width) {
      const units = graphemes(word)
      let count = units.length - 1
      while (count > 1 && measure(units.slice(0, count).join('')) > width) count--
      if (count > 1 && /^\u0644/.test(units[count - 1] as string) && /^[\u0622\u0623\u0625\u0627\u0671]/.test(units[count] as string)) count--
      lines.push(units.slice(0, count).join(''))
      word = units.slice(count).join('')
    }
    line = word
  }
  if (line !== '') lines.push(line)
  return lines
}
