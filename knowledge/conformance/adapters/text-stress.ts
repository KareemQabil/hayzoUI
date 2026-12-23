import type { NoAdapter } from '../types'

/**
 * text-stress (66 cases, needs-review) — no adapter yet.
 *
 * Each case expects counts (code points, UTF-16 units, graphemes), NFC/NFKC facts and, for some, a bidi-control
 * scan (`bidiControls`, `unbalanced`, `withoutBidiControls`, `asDisplayedInLtr`). Today's functions compute one
 * field for ten cases (`stripBidiControls` → `withoutBidiControls`). The rest needs a text module (control
 * scanner with balance check) and the bidi resolver. Some inputs are abbreviated in `codePoints` ("… 80 more"),
 * so the `text` field is the input, never the code-point list.
 */
export const adapter: NoAdapter = {
  kind: 'none',
  set: 'text-stress',
  reason: 'no-adapter',
  detail: 'needs a text module (bidi-control scanner and balance check, grapheme and normalisation facts) and the bidi resolver',
}
