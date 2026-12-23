/**
 * Runs the catalogue's cases against the library, live. A runner file (`runners/<owner>.ts`) maps a case's `op` label
 * to a real function call; an op nobody maps is reported as not runnable, never as a pass or a failure.
 */
import type { Bi } from '../prefs'
import type { SpotCase, SpotEntry } from './data'

/** Returned by a runner when the library says "not supported" for this case on purpose, or the op has no such mode. */
export class NotRunnable {
  constructor(readonly reason: Bi) {}
}

export interface Runner {
  /** What is called, as a developer would write it. */
  calls: string
  /** Import path of the function. */
  module: string
  run(input: unknown, expected: unknown): unknown
}
export type RunnerTable = Readonly<Record<string, Runner>>

export type Outcome = 'passed' | 'failed' | 'review' | 'not-runnable'
export interface CaseResult {
  case: SpotCase
  outcome: Outcome
  /** Present when something ran. */
  actual?: unknown
  /** For `review`: whether the result equals the expectation that still needs a specialist. */
  matches?: boolean
  reason?: Bi
}
export interface EntryResult {
  entry: SpotEntry
  runner: Runner | null
  cases: readonly CaseResult[]
}

const NO_RUNNER: Bi = { ar: 'لا يوجد مشغّل بعد', en: 'No runner yet' }

export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]))
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = Object.keys(a)
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return false
}

export function runCase(entry: Pick<SpotEntry, 'needs_review'>, item: SpotCase, runner: Runner | null | undefined): CaseResult {
  if (!runner) return { case: item, outcome: 'not-runnable', reason: NO_RUNNER }
  let actual: unknown
  try {
    actual = runner.run(item.input, item.expected)
  } catch (error) {
    actual = 'throws: ' + (error instanceof Error ? error.message : String(error))
  }
  if (actual instanceof NotRunnable) return { case: item, outcome: 'not-runnable', reason: actual.reason }
  const matches = sameValue(actual, item.expected)
  // An expectation that still needs a specialist cannot convict the library, and cannot vouch for it either.
  if (entry.needs_review) return { case: item, outcome: 'review', actual, matches }
  return { case: item, outcome: matches ? 'passed' : 'failed', actual, matches }
}

export function runEntry(entry: SpotEntry, table: RunnerTable): EntryResult {
  const runner = Object.prototype.hasOwnProperty.call(table, entry.op) ? table[entry.op] ?? null : null
  return { entry, runner, cases: entry.cases.map((c) => runCase(entry, c, runner)) }
}

export interface Summary {
  total: number
  ran: number
  passed: number
  failed: number
  review: number
  notRunnable: number
}
export function summarise(results: readonly EntryResult[]): Summary {
  const s: Summary = { total: 0, ran: 0, passed: 0, failed: 0, review: 0, notRunnable: 0 }
  for (const r of results) {
    for (const c of r.cases) {
      s.total++
      if (c.outcome === 'not-runnable') s.notRunnable++
      else {
        s.ran++
        s[c.outcome]++
      }
    }
  }
  return s
}

type RunnerModule = { runners: RunnerTable }
const FILES = import.meta.glob<RunnerModule>('./runners/*.ts')

/** Loads every runner file on its own: a module that is broken today removes its own ops and nothing else. */
export async function loadRunners(files: Record<string, () => Promise<RunnerModule>> = FILES): Promise<{ table: RunnerTable; broken: readonly string[] }> {
  const paths = Object.keys(files).sort()
  const loaded = await Promise.allSettled(paths.map((p) => files[p]!()))
  const table: Record<string, Runner> = {}
  const broken: string[] = []
  loaded.forEach((r, i) => {
    if (r.status === 'fulfilled') Object.assign(table, r.value.runners)
    else broken.push(paths[i]!.replace('./runners/', '').replace('.ts', ''))
  })
  return { table, broken }
}
