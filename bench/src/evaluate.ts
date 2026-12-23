/** One solution file in, one scored task out. */
import fs from 'node:fs'
import { bundleSolution, loadDraw, SolutionError } from './bundle.ts'
import { judge } from './comparators.ts'
import { standing } from './fairness.ts'
import { LIMITS, runInSandbox, type SandboxLimits } from './sandbox.ts'
import { describeInput, linesOfCode, tally, type CaseResult, type TaskResult } from './score.ts'
import { show } from './text.ts'
import type { BenchTask, Outcome } from './types.ts'

const MAX_SOURCE = 200_000

export async function evaluate(task: BenchTask, solution: string, options: { hayzo: boolean; modules?: string | undefined; limits?: SandboxLimits }): Promise<TaskResult> {
  let outcomes = new Map<string, Outcome>()
  let problem: string | null = null
  let dependencies: string[] = []
  let source = ''
  try {
    if (!fs.lstatSync(solution, { throwIfNoEntry: false })?.isFile()) throw new SolutionError('no solution file')
    source = fs.readFileSync(solution, 'utf8')
    if (source.length > MAX_SOURCE) throw new SolutionError('the file is too large')
    const bundled = await bundleSolution({ solution, hayzo: options.hayzo, modules: options.modules })
    dependencies = bundled.dependencies
    outcomes = await runInSandbox(bundled.code, task.runtime, task.cases, options.limits ?? LIMITS)
    const lost = [...outcomes.values()].filter((o) => o.status === 'not-run')
    if (lost.length === task.cases.length) problem = `does not load: ${(lost[0] as { error: string }).error}`
  } catch (error) {
    if (!(error instanceof SolutionError)) throw error
    problem = error.message
  }
  const { visualOrder } = await loadDraw()
  const cases = task.cases.map((item): CaseResult => {
    const place = standing(task, item)
    const verdict = judge(item.expect, outcomes.get(item.id) ?? { status: 'not-run', error: problem ?? 'no result' }, { draw: visualOrder })
    return { id: item.id, cls: item.cls, scored: place.scored, ...(place.scored ? {} : { unscoredReason: place.reason }), input: describeInput(item, show), why: item.why, ...verdict }
  })
  return { task: task.id, problem, core: tally(cases, 'core'), edge: tally(cases, 'edge'), linesOfCode: linesOfCode(source), dependencies, cases }
}
