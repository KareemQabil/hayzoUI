/**
 * Corpus expectations that a project decision replaced.
 *
 * The corpus is an import and is never edited here. When an ADR changes an answer, the case still runs, against the
 * answer the ADR gives. `was` is the corpus value the decision was made against: if the corpus says anything else
 * later, the replacement no longer applies and the case is compared with the corpus again.
 */
export interface Decision {
  adr: string
  was: unknown
  now: unknown
}

const comma = (canonical: string): Decision => ({
  adr: '0011',
  was: { status: 'invalid', error: 'ambiguous-comma', suggestions: [canonical] },
  now: { status: 'valid', canonical },
})

export const DECISIONS: Readonly<Record<string, Decision>> = {
  'CI-F09': comma('1234.50'),
  'AM-043': comma('1234567.00'),
  'AM-072': comma('1234.50'),
}

/** The value to compare a case with: the corpus value, unless a decision made against exactly that value replaced it. */
export function decidedExpectation(id: string, corpus: unknown): unknown {
  const decision = Object.hasOwn(DECISIONS, id) ? DECISIONS[id] : undefined
  return decision && JSON.stringify(decision.was) === JSON.stringify(corpus) ? decision.now : corpus
}
