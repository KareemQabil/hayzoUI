/** Shapes shared by the conformance runner and its adapters. */

/** One case of a fixture set, as the corpus stores it. `expected` is absent when the corpus has no answer yet. */
export interface FixtureCase {
  id: string
  input: unknown
  expected?: unknown
  tags: string[]
  note?: string
  origin?: unknown
  rules?: string[]
}

export interface FixtureSet {
  /** Fixture set id: the file name under knowledge/data/fixtures. */
  id: string
  confidence: 'verified' | 'needs-review' | 'unverified'
  method: string
  rules: string[]
  cases: FixtureCase[]
  /** Data shared by the cases of the set (`data.shared` in the corpus), when the set has any. */
  shared: unknown
}

/**
 * Why a case was not run. A skipped case is reported with its reason; it is never counted as passing.
 *   no-expected            the corpus holds no expected value for the case
 *   adapter-stub           the set's adapter is a stub waiting for a module
 *   no-adapter             the set has no adapter; the adapter file says why
 *   needs-module           the adapter runs the set, but no function exists yet for this case
 *   not-machine-checkable  the expectation cannot be checked from the data (prose, or a file that is not here)
 */
export type SkipReason = 'no-expected' | 'adapter-stub' | 'no-adapter' | 'needs-module' | 'not-machine-checkable'

export interface Skip {
  reason: SkipReason
  /** One sentence a reader can act on. */
  detail: string
}

/**
 * How to run the cases of one fixture set against a function.
 *
 *   skip      (optional) cases this adapter cannot run today, with the reason
 *   run       input mapping: turns the corpus input into the call, and returns the result reshaped to the
 *             shape of the expectation
 *   expected  expected mapping: the comparable value for the case (usually the corpus value as is)
 *   equal     (optional) comparison; deep equality when absent
 */
export interface ReadyAdapter {
  kind: 'ready'
  set: string
  /** Module id in knowledge/graph/claims.json that provides the functions. */
  module: string
  functions: string[]
  skip?(c: FixtureCase, set: FixtureSet): Skip | null
  run(c: FixtureCase, set: FixtureSet): unknown
  expected(c: FixtureCase, set: FixtureSet): unknown
  equal?(actual: unknown, expected: unknown): boolean
}

/** A set whose module is being written. Everything the lead needs to wire it is stated here. */
export interface StubAdapter {
  kind: 'stub'
  set: string
  /** Module id in knowledge/graph/claims.json that will provide the functions. */
  module: string
  /** Import specifier the adapter will use. */
  from: string
  /** What the adapter needs from the module, operation by operation. */
  needs: string[]
  /** What stands between the fixture and a running adapter, beyond the functions themselves. */
  notes: string
}

/** A set that no adapter can run from the data alone. */
export interface NoAdapter {
  kind: 'none'
  set: string
  reason: Extract<SkipReason, 'no-adapter' | 'not-machine-checkable'>
  detail: string
}

export type Adapter = ReadyAdapter | StubAdapter | NoAdapter

export type Plan = { run: true; adapter: ReadyAdapter } | { run: false; skip: Skip }

export interface CaseOutcome {
  id: string
  status: 'passed' | 'failed' | 'skipped'
  /** For `failed`: what differed. For `skipped`: the reason and detail. */
  skip?: Skip
  message?: string
}

export interface SetReport {
  set: string
  adapter: Adapter['kind']
  module: string | null
  functions: string[]
  passed: string[]
  failed: string[]
  skipped: { id: string; reason: SkipReason; detail: string }[]
}
