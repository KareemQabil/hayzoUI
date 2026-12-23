import { DUPLICATE_CHECK, HAMZA_SEARCH, STRICT_SEARCH, matchDigits, matchText, similarNames, type SearchOptions } from '@hayzo/arabic'
import type { ReadyAdapter } from '../types'

type SearchInput =
  | { operation: 'matchDigits'; queries: string[]; target: string }
  | { operation: 'matchText'; query: string; target: string; tolerance: 'default' | 'strict' | 'duplicateCheck' }
  | { operation: 'similarNames'; name: string; records: string[] }

/** The fixture names a tolerance level; the module's named constant of the same level is what runs. */
export const TOLERANCE: Record<'default' | 'strict' | 'duplicateCheck', SearchOptions> = {
  default: HAMZA_SEARCH, // the corpus level of that name; the library's own default is wider (ADR 0012)
  strict: STRICT_SEARCH,
  duplicateCheck: DUPLICATE_CHECK,
}

/**
 * search-harvested (7 cases, verified).
 *
 * Input mapping     `operation` selects the function:
 *                     matchDigits  → matchDigits(query, target) for every query
 *                     matchText    → matchText(query, target, TOLERANCE[tolerance])
 *                     similarNames → similarNames(name, records, identity)
 * Result reshaping  `{ match }` (a list for matchDigits), `rangesUtf16` when the expectation states it,
 *                   `{ similar }` for similarNames.
 * Comparison        deep equality.
 */
export const adapter: ReadyAdapter = {
  kind: 'ready',
  set: 'search-harvested',
  module: 'search',
  functions: ['matchDigits', 'matchText', 'similarNames'],
  run(c) {
    const input = c.input as SearchInput
    switch (input.operation) {
      case 'matchDigits':
        return { match: input.queries.map((query) => matchDigits(query, input.target)) }
      case 'matchText': {
        const result = matchText(input.query, input.target, TOLERANCE[input.tolerance])
        return 'rangesUtf16' in (c.expected as object) ? { match: result.match, rangesUtf16: result.ranges } : { match: result.match }
      }
      case 'similarNames':
        return { similar: similarNames(input.name, input.records, (record) => record) }
    }
  },
  expected: (c) => c.expected,
}
