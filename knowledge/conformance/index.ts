/**
 * knowledge/conformance — runs the fixture sets of the corpus against the functions that claim to implement
 * them. Build-time and test-time only; nothing here is imported by a package.
 */
import { ADAPTERS } from './adapters/index'
import { loadFixtureSets } from './load'
import type { CaseOutcome, FixtureCase, FixtureSet, Plan, SetReport, Skip } from './types'

export { ADAPTERS } from './adapters/index'
export { loadFixtureSets } from './load'
export type * from './types'

/** Deep equality over JSON-like values. A property whose value is undefined counts as absent. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]))
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined)
  const leftKeys = keys(left)
  return leftKeys.length === keys(right).length && leftKeys.every((k) => deepEqual(left[k], right[k]))
}

/** Decides whether a case runs, and when it does not, why. Order: expectation first, then the adapter. */
export function planCase(set: FixtureSet, c: FixtureCase): Plan {
  const adapter = ADAPTERS[set.id]
  if (!adapter) return { run: false, skip: { reason: 'no-adapter', detail: `no adapter is registered for fixture set "${set.id}"; add knowledge/conformance/adapters/${set.id}.ts and list it in adapters/index.ts` } }
  if (adapter.kind === 'none') return { run: false, skip: { reason: adapter.reason, detail: adapter.detail } }
  if (c.expected === undefined) return { run: false, skip: { reason: 'no-expected', detail: 'the corpus has no expected value for this case' } }
  if (adapter.kind === 'stub') return { run: false, skip: { reason: 'adapter-stub', detail: `adapter stub: waiting for ${adapter.from}` } }
  let skip: Skip | null
  try {
    skip = adapter.skip?.(c, set) ?? null
  } catch {
    // An adapter that cannot read the case cannot excuse it either: the case runs, and fails there with the message.
    skip = null
  }
  return skip ? { run: false, skip } : { run: true, adapter }
}

export interface RunDetail extends CaseOutcome {
  actual?: unknown
  expected?: unknown
}

/** Runs one case. Never throws: an exception inside the function under test or the adapter is a failure with its message. */
export function runCase(set: FixtureSet, c: FixtureCase): RunDetail {
  const plan = planCase(set, c)
  if (!plan.run) return { id: c.id, status: 'skipped', skip: plan.skip }
  const threw = (error: unknown) => `threw ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`
  let expected: unknown
  let actual: unknown
  let equal: boolean
  // The adapter's own mappings are inside the guard too: an adapter that cannot read a case is a failure of
  // that case, never an exception that stops the run before the results are written.
  try {
    expected = plan.adapter.expected(c, set)
  } catch (error) {
    return { id: c.id, status: 'failed', message: threw(error) }
  }
  try {
    actual = plan.adapter.run(c, set)
    equal = plan.adapter.equal ? plan.adapter.equal(actual, expected) : deepEqual(actual, expected)
  } catch (error) {
    return { id: c.id, status: 'failed', expected, message: threw(error) }
  }
  return equal ? { id: c.id, status: 'passed', actual, expected } : { id: c.id, status: 'failed', actual, expected, message: 'actual differs from expected' }
}

function report(set: FixtureSet): SetReport {
  const adapter = ADAPTERS[set.id]
  const out: SetReport = {
    set: set.id,
    adapter: adapter?.kind ?? 'none',
    module: adapter && adapter.kind !== 'none' ? adapter.module : null,
    functions: adapter?.kind === 'ready' ? adapter.functions : [],
    passed: [],
    failed: [],
    skipped: [],
  }
  for (const c of set.cases) {
    const outcome = runCase(set, c)
    if (outcome.status === 'passed') out.passed.push(c.id)
    else if (outcome.status === 'failed') out.failed.push(c.id)
    else out.skipped.push({ id: c.id, reason: outcome.skip!.reason, detail: outcome.skip!.detail })
  }
  return out
}

/** Runs every case of one fixture set and says, case by case, what passed, failed or was skipped and why. */
export function runFixtureSet(id: string): SetReport {
  const set = loadFixtureSets().find((s) => s.id === id)
  if (!set) throw new Error(`[unknown-fixture-set] No fixture set "${id}" in knowledge/data/fixtures. Known sets: ${loadFixtureSets().map((s) => s.id).join(', ')}.`)
  return report(set)
}

/** Runs every fixture set of the corpus. */
export function runAll(): SetReport[] {
  return loadFixtureSets().map(report)
}
