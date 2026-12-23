/**
 * Scores solutions and writes results.json and report.md.
 *
 *   node bench/src/run.ts <run-id> [<run-id> …]    bench/runs/<run-id>/<condition>/<task>/solution.ts(x) + meta.json
 *   node bench/src/run.ts --references              the three hand-made solutions of every task
 *   node bench/src/run.ts --all                     every run, then bench/runs/summary.json and summary.md
 */
import fs from 'node:fs'
import path from 'node:path'
import { TASKS } from '../tasks/index.ts'
import { evaluate } from './evaluate.ts'
import { BENCH } from './fairness.ts'
import { runFolder, type Meta, type RunInfo } from './layout.ts'
import { hashModules } from './packages.ts'
import { CONDITIONS, hashOf, promptFor } from './prompts.ts'
import { aggregate, percent, renderReport, renderSummary, type GroupResult, type RunResults } from './report.ts'
import { networkFence } from './sandbox.ts'
import { summarise, type TaskResult } from './score.ts'

export const REFERENCES = ['naive', 'platform', 'hayzo'] as const

const header = (run: string): Omit<RunResults, 'groups'> => ({ run, date: new Date().toISOString(), node: process.versions.node, icu: process.versions.icu ?? '?', networkFence: networkFence().kind })

function save(folder: string, results: RunResults): void {
  fs.writeFileSync(path.join(folder, 'results.json'), `${JSON.stringify(results, null, 2)}\n`)
  fs.writeFileSync(path.join(folder, 'report.md'), renderReport(results))
  for (const g of results.groups) {
    console.log(`${results.run} ${g.name}: core ${percent(g.summary.coreByTask)} (${g.summary.core.passed}/${g.summary.core.total}), edge ${percent(g.summary.edgeByTask)} (${g.summary.edge.passed}/${g.summary.edge.total})${g.warnings.length > 0 ? ` — ${g.warnings.join(' ')}` : ''}`)
  }
}

export async function scoreReferences(): Promise<RunResults> {
  const groups: GroupResult[] = []
  for (const name of REFERENCES) {
    const tasks: TaskResult[] = []
    for (const task of TASKS) tasks.push(await evaluate(task, path.join(BENCH, 'references', name, task.id, task.file), { hayzo: name === 'hayzo' }))
    groups.push({ name, summary: summarise(tasks), tasks, warnings: [] })
  }
  return { ...header('references'), groups }
}

export async function scoreRun(id: string): Promise<RunResults> {
  const folder = runFolder(id)
  const info = readInfo(id)
  const frozen = info.modules !== undefined && fs.existsSync(info.modules) && hashModules(info.modules) === info.packagesHash ? info.modules : undefined
  const groups: GroupResult[] = []
  for (const condition of CONDITIONS) {
    if (!fs.existsSync(path.join(folder, condition))) continue
    const tasks: TaskResult[] = []
    const absent: string[] = []
    const stale: string[] = []
    const uncollected: string[] = []
    for (const task of TASKS) {
      const slot = path.join(folder, condition, task.id)
      const solution = path.join(slot, task.file)
      if (!fs.existsSync(slot)) {
        absent.push(task.id)
        continue
      }
      const metaFile = path.join(slot, 'meta.json')
      const meta = fs.existsSync(metaFile) ? (JSON.parse(fs.readFileSync(metaFile, 'utf8')) as Meta) : null
      if (meta?.promptHash !== hashOf(promptFor(task, condition, meta?.lang === 'en' ? 'en' : 'ar'))) stale.push(task.id)
      // No file and no date: nobody ran it yet. No file but a date: the agent wrote nothing, and failed.
      if (!fs.existsSync(solution) && !meta?.date) uncollected.push(task.id)
      tasks.push(await evaluate(task, solution, { hayzo: condition === 'C', modules: frozen }))
    }
    const warnings = [
      ...(absent.length > 0 ? [`مهام ناقصة: ${absent.join(', ')}.`] : []),
      ...(stale.length > 0 ? [`نص الطلب تغيّر بعد كتابة الحل: ${stale.join(', ')}.`] : []),
      ...(uncollected.length > 0 ? [`لم تُجمع حلولها بعد: ${uncollected.join(', ')}.`] : []),
      ...(condition === 'C' && !frozen ? ['نسخة الحزم التي رآها الوكيل غير موجودة أو تغيّرت، فالحل قيس بحزم المستودع الحالية.'] : []),
    ]
    groups.push({ name: condition, summary: summarise(tasks), tasks, warnings })
  }
  if (groups.length === 0) throw new Error(`nothing to score in ${folder}`)
  return { ...header(id), groups }
}

function readInfo(id: string): RunInfo {
  return JSON.parse(fs.readFileSync(path.join(runFolder(id), 'run.json'), 'utf8')) as RunInfo
}

async function main(args: string[]): Promise<void> {
  if (args.includes('--references')) {
    save(path.join(BENCH, 'references'), await scoreReferences())
    return
  }
  const runs = path.join(BENCH, 'runs')
  const all = args.includes('--all')
  const ids = all ? fs.readdirSync(runs).filter((d) => fs.existsSync(path.join(runs, d, 'run.json'))).sort() : args
  if (ids.length === 0) {
    console.error(all ? 'no runs yet: see bench/PROMPTS.md' : 'usage: run.ts <run-id> … | --references | --all')
    process.exit(2)
  }
  const scored: { results: RunResults; label: string }[] = []
  for (const id of ids) {
    const results = await scoreRun(id)
    save(runFolder(id), results)
    const info = readInfo(id)
    scored.push({ results, label: `${info.model} · ${info.lang}` })
  }
  if (all) {
    const data = aggregate(scored)
    fs.writeFileSync(path.join(runs, 'summary.json'), `${JSON.stringify(data, null, 2)}\n`)
    fs.writeFileSync(path.join(runs, 'summary.md'), renderSummary(data))
  }
}

if (process.argv[1] === import.meta.filename) await main(process.argv.slice(2))
