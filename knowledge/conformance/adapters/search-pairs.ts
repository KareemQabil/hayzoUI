import { matchText } from '@hayzo/arabic'
import type { ReadyAdapter } from '../types'
import { TOLERANCE } from './search-harvested'

/**
 * search-pairs (40 cases, needs-review).
 *
 * Input mapping     `{ query, target }` → matchText(query, target, level) at the three named levels.
 * Result reshaping  `{ strict, default, duplicateCheck }` booleans.
 * Comparison        deep equality.
 */
export const adapter: ReadyAdapter = {
  kind: 'ready',
  set: 'search-pairs',
  module: 'search',
  functions: ['matchText'],
  run(c) {
    const { query, target } = c.input as { query: string; target: string }
    return {
      strict: matchText(query, target, TOLERANCE.strict).match,
      default: matchText(query, target, TOLERANCE.default).match,
      duplicateCheck: matchText(query, target, TOLERANCE.duplicateCheck).match,
    }
  },
  expected: (c) => c.expected,
}
