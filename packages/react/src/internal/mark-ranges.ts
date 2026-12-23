/**
 * The ranges a caller wants marked, made safe to draw. Apart from bidi-content.tsx on purpose: this is the only part that
 * needs the character tables, so a component that marks nothing does not load them.
 */
import { graphemes } from '@hayzo/arabic/text'
import type { TextRange } from './bidi-content'

/** Sorted, merged, inside the text, and never through the middle of a character: a letter keeps its tashkeel. */
export function normalizeRanges(text: string, ranges: readonly TextRange[]): TextRange[] {
  if (ranges.length === 0) return []
  const edges: number[] = [0]
  for (const cluster of graphemes(text)) edges.push(edges[edges.length - 1]! + cluster.length)
  /** Index of the first edge at or after `at`. A long text with many matches must not scan every edge for each one. */
  const edgeFrom = (at: number): number => {
    let low = 0
    let high = edges.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      if (edges[middle]! >= at) high = middle
      else low = middle + 1
    }
    return low
  }
  const out: Array<[number, number]> = []
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    if (!(from < to) || from >= text.length || to <= 0) continue
    const at = Math.max(0, from)
    const first = edgeFrom(at)
    const start = edges[first]! > at ? edges[first - 1]! : edges[first]!
    const end = edges[edgeFrom(Math.min(text.length, to))]!
    const last = out[out.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else out.push([start, end])
  }
  return out
}
