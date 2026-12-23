/**
 * Lays out a run, and collects what the agents wrote.
 *
 *   node bench/src/layout.ts init <run-id> --model <name> [--lang ar|en] [--conditions A,B,C] [--tasks a,b] [--workspaces <dir>]
 *   node bench/src/layout.ts collect <run-id>
 *
 * `init` makes bench/runs/<run-id>/<condition>/<task>/meta.json, and a workspace for every one of them outside the
 * repository, holding PROMPT.md (and the packages, for C). An agent works in its workspace and never sees this folder.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { TASKS } from '../tasks/index.ts'
import { BENCH, REPO } from './fairness.ts'
import { freeze } from './packages.ts'
import { CONDITIONS, hashOf, promptFor } from './prompts.ts'
import type { Condition, Lang } from './types.ts'

export interface Meta {
  task: string
  condition: Condition
  lang: Lang
  model: string
  /** When the solution was written, ISO. Filled by `collect` from the file, unless it is given. */
  date: string | null
  promptHash: string
  /** Total tokens of the agent, if known. Filled by hand. */
  tokens: number | null
}

export interface RunInfo {
  model: string
  lang: Lang
  workspaces: string
  /** Of the repository when the run was laid out. The tree may hold uncommitted work; `packagesHash` is exact. */
  commit: string
  /** Condition C: the frozen packages, and the hash of their contents. */
  modules?: string
  packagesHash?: string
}

const RUN_ID = /^[a-z0-9][a-z0-9._-]*$/i

export function runFolder(id: string): string {
  if (!RUN_ID.test(id)) throw new Error(`run id “${id}”: use letters, digits, dot, dash and underscore`)
  return path.join(BENCH, 'runs', id)
}

const json = (file: string, value: unknown): void => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)

export function init(id: string, options: { model: string; lang: Lang; conditions: readonly Condition[]; tasks: readonly string[]; workspaces: string }): string[] {
  const folder = runFolder(id)
  if (fs.existsSync(folder)) throw new Error(`${folder} exists. A run is never written over: choose another id.`)
  const outside = path.relative(REPO, path.resolve(options.workspaces))
  if (!outside.startsWith('..')) throw new Error('--workspaces must be outside the repository: an agent there could read the cases.')
  const home = path.join(path.resolve(options.workspaces), id)
  if (fs.existsSync(home)) throw new Error(`${home} exists. Choose another id or another --workspaces.`)
  const modules = path.join(home, 'packages', 'node_modules')
  const packagesHash = options.conditions.includes('C') ? freeze(modules) : undefined
  const made: string[] = []
  for (const condition of options.conditions) {
    for (const task of TASKS.filter((t) => options.tasks.length === 0 || options.tasks.includes(t.id))) {
      const prompt = promptFor(task, condition, options.lang)
      const meta: Meta = { task: task.id, condition, lang: options.lang, model: options.model, date: null, promptHash: hashOf(prompt), tokens: null }
      const slot = path.join(folder, condition, task.id)
      fs.mkdirSync(slot, { recursive: true })
      json(path.join(slot, 'meta.json'), meta)
      const workspace = path.join(home, condition, task.id)
      fs.mkdirSync(workspace, { recursive: true })
      fs.writeFileSync(path.join(workspace, 'PROMPT.md'), prompt)
      json(path.join(workspace, 'package.json'), { name: 'app', private: true, type: 'module' })
      if (condition === 'C') fs.cpSync(modules, path.join(workspace, 'node_modules'), { recursive: true })
      made.push(workspace)
    }
  }
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim()
  json(path.join(folder, 'run.json'), { model: options.model, lang: options.lang, workspaces: home, commit, ...(packagesHash && { modules, packagesHash }) } satisfies RunInfo)
  return made
}

export function collect(id: string): { copied: string[]; missing: string[] } {
  const folder = runFolder(id)
  const info = JSON.parse(fs.readFileSync(path.join(folder, 'run.json'), 'utf8')) as RunInfo
  const copied: string[] = []
  const missing: string[] = []
  for (const condition of CONDITIONS) {
    for (const task of TASKS) {
      const slot = path.join(folder, condition, task.id)
      if (!fs.existsSync(slot)) continue
      const from = path.join(info.workspaces, condition, task.id, task.file)
      // lstat: a link planted in a workspace is not followed into other files.
      const stat = fs.lstatSync(from, { throwIfNoEntry: false })
      if (!stat?.isFile()) {
        missing.push(`${condition}/${task.id}`)
        continue
      }
      fs.copyFileSync(from, path.join(slot, task.file))
      const metaFile = path.join(slot, 'meta.json')
      const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as Meta
      json(metaFile, { ...meta, date: meta.date ?? stat.mtime.toISOString() })
      copied.push(`${condition}/${task.id}`)
    }
  }
  return { copied, missing }
}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { model: { type: 'string' }, lang: { type: 'string', default: 'ar' }, conditions: { type: 'string', default: 'A,B,C' }, tasks: { type: 'string', default: '' }, workspaces: { type: 'string', default: path.join(os.tmpdir(), 'hayzo-bench-runs') } },
  })
  const [command, id] = positionals
  if (command === 'collect' && id) {
    const { copied, missing } = collect(id)
    console.log(`collected ${copied.length}${missing.length > 0 ? `; no solution for ${missing.join(', ')}` : ''}`)
    return
  }
  const lang = values.lang
  const conditions = values.conditions.split(',') as Condition[]
  const tasks = values.tasks.split(',').filter(Boolean)
  const unknown = [...conditions.filter((c) => !CONDITIONS.includes(c)), ...tasks.filter((t) => !TASKS.some((k) => k.id === t))]
  if (command !== 'init' || !id || !values.model || (lang !== 'ar' && lang !== 'en') || unknown.length > 0) {
    console.error(`${unknown.length > 0 ? `unknown: ${unknown.join(', ')}\n` : ''}usage: layout.ts init <run-id> --model <name> [--lang ar|en] [--conditions A,B,C] [--tasks a,b] [--workspaces <dir>]\n       layout.ts collect <run-id>`)
    process.exit(2)
  }
  const made = init(id, { model: values.model, lang, conditions, tasks, workspaces: path.resolve(values.workspaces) })
  console.log(`${made.length} workspaces. Give each agent its folder and the text of its PROMPT.md:\n${made.join('\n')}`)
}

if (process.argv[1] === import.meta.filename) main()
