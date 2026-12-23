import type { NoAdapter } from '../types'

/**
 * names (102 cases, needs-review) — no adapter yet.
 *
 * Each case expects six things about one name: codePoints, utf16Length, graphemes, firstStrongDirection,
 * dominantDirection and three search keys. Today's functions compute two of them (`dominantDir`, and
 * `normalizeForSearch(…).text` for the keys); the counts are platform facts (`Intl.Segmenter`), and no
 * first-strong detector exists. Running a third of an expectation would report a case as passed that is not.
 *
 * Two things to settle before an adapter is written (both found by the corpus audit):
 *   - NM-124 («أحمد» followed by U+200F): the corpus strips the mark from the duplicateCheck key only and keeps
 *     it in the strict and default keys. That is inconsistent in the fixture itself.
 *   - NM-120 («  أحمد  »): the expected keys are trimmed; `normalizeForSearch` leaves trimming to its caller.
 */
export const adapter: NoAdapter = {
  kind: 'none',
  set: 'names',
  reason: 'no-adapter',
  detail: 'needs a names module (first-strong direction, search keys at three levels, grapheme counts); two expectations are inconsistent in the corpus (NM-120, NM-124)',
}
