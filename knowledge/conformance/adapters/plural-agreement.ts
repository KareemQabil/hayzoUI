import type { StubAdapter } from '../types'

/**
 * plural-agreement (102 cases, needs-review) — STUB, waiting for @hayzo/arabic/plural.
 *
 * To wire it: change `kind` to 'ready' and write `run` as
 *
 *   category  ← the module's plural-category selector applied to `input.count`
 *               (for `input.written` cases — a decimal written as text — pass the written form, so that
 *               visible fraction digits are honoured)
 *   text      ← only when the expectation states it: the module's counted-noun formatter applied to
 *               `input.count` and the six forms of `set.shared.nouns[input.noun].forms`
 *               (`{n}` in a form is the count; the fixture writes it in Latin digits)
 *
 * and `expected` as the corpus value. Comparison is deep equality.
 *
 * Read before wiring: the noun forms in `shared.nouns` were written by the researcher and are not reviewed by a
 * native editor. A pass proves the selector and the substitution, not the Arabic.
 */
export const adapter: StubAdapter = {
  kind: 'stub',
  set: 'plural-agreement',
  module: 'plural',
  from: '@hayzo/arabic/plural',
  needs: ['a plural-category selector: number (or its written form) → zero | one | two | few | many | other', 'a counted-noun formatter: (count, six forms) → text'],
  notes: 'Categories agree with Intl.PluralRules("ar") on all 102 cases (audit of the corpus); 96 cases also state the text.',
}
