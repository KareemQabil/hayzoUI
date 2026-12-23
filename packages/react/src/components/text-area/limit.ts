/**
 * A length limit counted the way a reader counts: in grapheme clusters, so a letter and its tashkeel are one.
 * Pure. The clusters come from `@hayzo/arabic/text`; only the edit rule is here.
 */
import { graphemeLength, graphemes } from '@hayzo/arabic/text'

export interface LimitedEdit {
  text: string
  caret: number
  /** Part of what was inserted did not fit and was left out. */
  cut: boolean
}

/**
 * The text after an edit under a limit of `max` clusters. As the platform's `maxlength` does, it is the insertion that
 * is shortened, never the text that was already there. Deleting is always possible, and so is adding a mark to the
 * last letter at the limit: neither makes the text longer. A text that is already over the limit (it came from a
 * server) may shrink or stay, not grow.
 */
export function limitEdit(before: string, after: string, caret: number, max: number): LimitedEdit {
  const allowed = Math.max(max, graphemeLength(before))
  if (after.length <= max || graphemeLength(after) <= allowed) return { text: after, caret, cut: false }
  const tail = after.slice(caret)
  const typed = after.slice(0, caret)
  const kept = before.endsWith(tail) ? before.slice(0, before.length - tail.length) : ''
  let start = 0
  while (start < kept.length && start < typed.length && kept[start] === typed[start]) start++
  // Never split a surrogate pair at the seam.
  if (start > 0 && /[\ud800-\udbff]/.test(typed[start - 1]!)) start--
  const head = typed.slice(0, start)
  const inserted = graphemes(typed.slice(start))
  // Two more than fit: the first and the last inserted cluster may join their neighbours and take no room.
  let count = Math.max(0, Math.min(inserted.length, allowed - graphemeLength(head + tail) + 2))
  for (; count >= 0; count--) {
    const fitting = head + inserted.slice(0, count).join('')
    if (graphemeLength(fitting + tail) <= allowed) return { text: fitting + tail, caret: fitting.length, cut: true }
  }
  return { text: before, caret: Math.min(caret, before.length), cut: true }
}
