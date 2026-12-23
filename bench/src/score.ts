/** Arithmetic only. Core and edge are never added together, and what is not scored has no way in. */
import type { BenchCase, CaseClass, Verdict } from './types.ts'

export interface CaseResult extends Verdict {
  id: string
  cls: CaseClass
  scored: boolean
  /** Why the case does not count, when it does not. */
  unscoredReason?: string
  input: string
  why: string
}

export interface Tally {
  passed: number
  total: number
}

export interface TaskResult {
  task: string
  /** `null`: ran. Otherwise the reason nothing could run; every scored case is then failed. */
  problem: string | null
  core: Tally
  edge: Tally
  linesOfCode: number
  dependencies: string[]
  cases: CaseResult[]
}

export function tally(cases: readonly CaseResult[], cls: 'core' | 'edge'): Tally {
  const counted = cases.filter((c) => c.scored && c.cls === cls)
  return { passed: counted.filter((c) => c.pass).length, total: counted.length }
}

/** A share between 0 and 1, or null when there is nothing to count. */
export function share({ passed, total }: Tally): number | null {
  return total === 0 ? null : passed / total
}

export interface Summary {
  tasks: number
  core: Tally
  edge: Tally
  /** Mean of the tasks' own shares: a task with many cases does not weigh more. */
  coreByTask: number | null
  edgeByTask: number | null
  /** Tasks in which every core case passes, and in which every scored case passes. */
  coreClean: number
  allClean: number
}

const mean = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null)
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0) / known.length
}

export function summarise(tasks: readonly TaskResult[]): Summary {
  const add = (pick: (t: TaskResult) => Tally): Tally => tasks.reduce((sum, t) => ({ passed: sum.passed + pick(t).passed, total: sum.total + pick(t).total }), { passed: 0, total: 0 })
  const clean = (t: Tally): boolean => t.passed === t.total
  return {
    tasks: tasks.length,
    core: add((t) => t.core),
    edge: add((t) => t.edge),
    coreByTask: mean(tasks.map((t) => share(t.core))),
    edgeByTask: mean(tasks.map((t) => share(t.edge))),
    coreClean: tasks.filter((t) => clean(t.core)).length,
    allClean: tasks.filter((t) => clean(t.core) && clean(t.edge)).length,
  }
}

/** Lines that hold code: no blank lines, no lines that are only a comment. */
export function linesOfCode(source: string): number {
  return source
    .replace(/^\s*\/\*[\s\S]*?\*\/[ \t]*$/gm, '')
    .split('\n')
    .filter((line) => line.trim() !== '' && !/^\s*\/\//.test(line)).length
}

export function describeInput(item: BenchCase, show: (value: unknown) => string): string {
  if (item.steps) {
    return item.steps
      .map((s) => (s.do === 'render' ? `render ${show(s.props)}` : s.do === 'type' ? `type ${show(s.text)}` : s.do))
      .join(' → ')
  }
  const tz = item.tz ? ` [${item.tz}]` : ''
  return `${item.call}(${(item.args ?? []).map(show).join(', ')})${tz}`
}
