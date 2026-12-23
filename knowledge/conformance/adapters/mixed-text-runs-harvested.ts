import { scriptRuns } from '@hayzo/arabic'
import type { ReadyAdapter } from '../types'

/**
 * mixed-text-runs-harvested (15 cases, verified).
 *
 * Input mapping     `{ text }` → `scriptRuns(text)`.
 * Result reshaping  `{ dir }`, plus `runs` when the expectation states them.
 * Comparison        deep equality.
 */
export const adapter: ReadyAdapter = {
  kind: 'ready',
  set: 'mixed-text-runs-harvested',
  module: 'bidi-runs',
  functions: ['scriptRuns'],
  run(c) {
    const result = scriptRuns((c.input as { text: string }).text)
    return 'runs' in (c.expected as object) ? { dir: result.dir, runs: result.runs } : { dir: result.dir }
  },
  expected: (c) => c.expected,
}
