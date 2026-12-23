/**
 * How every text primitive draws a string: the line direction, the isolated foreign runs and the marks. One place, so
 * MixedText, Text, AutoText and Highlight cannot disagree. The splitting is `scriptRuns` from @hayzo/arabic; this file only turns
 * its answer into elements.
 */
import { Fragment, isValidElement, type ReactNode } from 'react'
import { isNumberRange, scriptRuns } from '@hayzo/arabic'

export type TextRange = readonly [start: number, end: number]

export interface BidiContent {
  /** Direction of the line: the dominant script by words. `null` when the text has no letters; the line then inherits. */
  dir: 'rtl' | 'ltr' | null
  content: ReactNode
}

/** The part [from, to) of the text with the ranges that fall in it wrapped in <mark>. */
function marked(text: string, ranges: readonly TextRange[], from: number, to: number): ReactNode {
  const out: ReactNode[] = []
  let cursor = from
  for (const [start, end] of ranges) {
    const s = Math.max(start, cursor)
    const e = Math.min(end, to)
    if (s >= e) continue
    if (s > cursor) out.push(<Fragment key={cursor}>{text.slice(cursor, s)}</Fragment>)
    out.push(<mark key={s} data-slot="mark">{text.slice(s, e)}</mark>)
    cursor = e
  }
  if (out.length === 0) return text.slice(from, to)
  if (cursor < to) out.push(<Fragment key={cursor}>{text.slice(cursor, to)}</Fragment>)
  return out
}

const DIGIT = /\p{Nd}/u
/** One group of Arabic-Indic digits, with the separators that stay inside a number and any mark on a digit. The split keeps the groups. */
export const ARABIC_INDIC_GROUP = /((?:[\u0660-\u0669]\p{M}*)+(?:[\u066b\u066c.,\u00a0\u202f](?:[\u0660-\u0669]\p{M}*)+)*)/u

/**
 * The part [from, to) of a left-to-right run. Two groups of Arabic-Indic digits in one («٠١٠ ١٢٣٤») are drawn in
 * reverse order by the bidi algorithm, so each group is isolated on its own. Latin and Extended digits do not swap.
 */
function leftToRight(text: string, marks: readonly TextRange[], from: number, to: number): ReactNode {
  const parts = text.slice(from, to).split(ARABIC_INDIC_GROUP)
  if (parts.length < 5) return marked(text, marks, from, to)
  let cursor = from
  return parts.map((part, i) => {
    const start = cursor
    cursor += part.length
    const piece = marked(text, marks, start, cursor)
    return i % 2 === 1 ? <bdi key={i} dir="ltr">{piece}</bdi> : <Fragment key={i}>{piece}</Fragment>
  })
}

/** What a shortened text leaves out: [start, end) of the original, replaced by an ellipsis. */
export function gapOf(text: string, short: string): TextRange | null {
  for (let at = short.indexOf('…'); at >= 0; at = short.indexOf('…', at + 1)) {
    const tail = short.length - at - 1
    if (at + tail <= text.length && text.startsWith(short.slice(0, at)) && text.endsWith(short.slice(at + 1))) return [at, text.length - tail]
  }
  return null
}

/**
 * `marks` are ranges that went through `normalizeRanges` (mark-ranges.ts). It is a separate file because it needs the
 * character tables of @hayzo/arabic, and only a caller that marks something should carry them.
 * With `gap`, the same runs as the whole text without the part it leaves out: cutting never moves what is left.
 */
export function bidiContent(text: string, marks: readonly TextRange[] = [], gap: TextRange | null = null): BidiContent {
  const { dir, runs } = scriptRuns(text)
  let ellipsis = '…'
  let offset = 0
  const content = runs.map((run, i) => {
    const start = offset
    const end = (offset += run.text.length)
    const draw = (from: number, to: number): ReactNode => (from >= to ? null : (run.isolate ?? dir ?? 'ltr') === 'ltr' ? leftToRight(text, marks, from, to) : marked(text, marks, from, to))
    let piece = draw(start, end)
    if (gap !== null && gap[0] < end && gap[1] > start) {
      const [head, tail] = [draw(start, gap[0]), draw(gap[1], end)]
      const dots = ellipsis
      ellipsis = ''
      if (head === null && tail === null) return <Fragment key={i}>{dots}</Fragment>
      // «International Bus…»: an island that was cut keeps the ellipsis at its own end.
      piece = <>{head}{dots}{tail}</>
    }
    return run.isolate ? <bdi key={i} dir={run.isolate}>{piece}</bdi> : <Fragment key={i}>{piece}</Fragment>
  })
  // «-5», «+3%», «12:30»: no letters, so the line keeps the interface's side, but the value itself reads left to right.
  // A range follows the interface: «10-20» in a cell looks as it does in the sentence above it.
  if (dir === null && DIGIT.test(text) && !isNumberRange(text)) return { dir, content: <bdi dir="ltr">{content}</bdi> }
  return { dir, content }
}

/** The string behind `children` when they are only text («{count} ملفات» arrives as an array), else null. */
export function plainText(children: ReactNode): string | null {
  if (typeof children === 'string') return children
  if (typeof children === 'number' || typeof children === 'bigint') return String(children)
  if (Array.isArray(children)) {
    const parts = children.filter((child) => child !== null && child !== undefined && typeof child !== 'boolean').map(plainText)
    return parts.length > 0 && parts.every((part) => part !== null) ? parts.join('') : null
  }
  if (isValidElement<{ children?: ReactNode }>(children) && children.type === Fragment) return plainText(children.props.children)
  return null
}

const MARKS = /[\u064b-\u065f\u0670\u06e1]/g
const ARABIC_LETTERS = /[\u0621-\u063a\u0641-\u064a\u0671-\u06d3]/g

/**
 * How much tashkeel the text carries, for the line height: `some` is an occasional mark (شكرًا), `full` vocalised
 * text. Undefined when there is none. The threshold (a mark on every second letter) is a layout choice.
 */
export function tashkeelOf(text: string): 'some' | 'full' | undefined {
  const marks = text.match(MARKS)?.length ?? 0
  if (marks === 0) return undefined
  return marks * 2 >= (text.match(ARABIC_LETTERS)?.length ?? 0) ? 'full' : 'some'
}
