/**
 * Free text with highlighted stretches: the bidi rules of MixedText (line direction from the dominant script, foreign
 * runs isolated) plus a `<mark>` around each match. A mark is plain inline and the recipe gives it no padding, margin,
 * border or font change, so Arabic letters keep joining across its edges.
 */
import { Fragment, type ReactNode } from 'react'
import { isNumberRange, scriptRuns } from '@hayzo/arabic'
import type { ComboboxTextPart } from './options'

const LETTER = /\p{L}/u
const DIGIT = /\p{Nd}/u

export function HighlightedText({ parts }: { parts: readonly ComboboxTextPart[] }) {
  const text = parts.map((part) => part.text).join('')
  const { dir, runs } = scriptRuns(text)
  // A phone number or a code has no direction of its own; it is read left to right.
  const line = dir ?? (DIGIT.test(text) && !LETTER.test(text) && !isNumberRange(text) ? 'ltr' : undefined)
  let partIndex = 0
  let offset = 0
  /** The next `length` characters, cut at the edges of the highlighted parts. */
  const take = (length: number): ReactNode[] => {
    const out: ReactNode[] = []
    let left = length
    while (left > 0) {
      const part = parts[partIndex]!
      const piece = part.text.slice(offset, offset + left)
      out.push(part.match ? <mark key={out.length}>{piece}</mark> : <Fragment key={out.length}>{piece}</Fragment>)
      left -= piece.length
      offset += piece.length
      if (offset === part.text.length) {
        partIndex++
        offset = 0
      }
    }
    return out
  }
  return (
    <bdi dir={line}>
      {runs.map((run, i) => {
        const pieces = take(run.text.length)
        return run.isolate ? <bdi key={i} dir={run.isolate}>{pieces}</bdi> : <Fragment key={i}>{pieces}</Fragment>
      })}
    </bdi>
  )
}
