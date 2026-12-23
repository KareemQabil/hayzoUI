import type { NoAdapter } from '../types'

/**
 * properties-harvested (11 cases, needs-review) — cannot be run from the data.
 *
 * Each case is an invariant written as an English sentence, with a seed and the generator's name, and expects
 * `{ holds: true }`. Nothing in the data says how to generate the inputs or what to call. The same eleven
 * properties exist as code in packages/arabic/src/arabic.test.ts (PROP-01 … PROP-11), which is where they run.
 */
export const adapter: NoAdapter = {
  kind: 'none',
  set: 'properties-harvested',
  reason: 'not-machine-checkable',
  detail: 'the invariant is prose; the same properties run as code in packages/arabic/src/arabic.test.ts',
}
