import type { StubAdapter } from '../types'

/**
 * mixed-direction (86 cases, verified as a UAX #9 oracle) — STUB, waiting for @hayzo/arabic/bidi.
 *
 * To wire it: change `kind` to 'ready' and write `run` so that it returns
 *
 *   plain     ← resolve `input.text` with `input.paragraphDirection` (rtl | ltr | auto):
 *               { paragraphLevel, levels (one per code point), visualOrder (code-point indexes left to right),
 *                 visualRuns [{ text, from, to, direction }] }
 *   isolated  ← only when the expectation states it: the same, after wrapping each `input.islands[i]` range in
 *               LRI…PDI or RLI…PDI, reported for the original characters only
 *   plainMatchesIsolated ← only when stated: whether the two visual orders are equal
 *
 * Indexes in the fixture are code points, not UTF-16 units. `mirrored` appears on some results (UAX #9 L4).
 *
 * Read before wiring: this set is an oracle for the algorithm only. Its `islands` are the researcher's choice of
 * what to isolate and are marked for review; they are not the output expected from `scriptRuns` (the corpus audit
 * found 36 of 86 differ). Do not point this adapter at the bidi-runs module.
 */
export const adapter: StubAdapter = {
  kind: 'stub',
  set: 'mixed-direction',
  module: 'bidi',
  from: '@hayzo/arabic/bidi',
  needs: ['a UAX #9 resolver: (text, paragraph direction) → paragraph level and a level per code point', 'reordering: levels → visual order and visual runs', 'isolation of given code-point ranges before resolving'],
  notes: 'The fixture was computed with Unicode 18.0.0 bidi classes; a resolver built on another UCD version can differ on newly assigned characters.',
}
