/**
 * Runs a bundled solution in a child process and collects one outcome per case.
 *
 * Model output is untrusted. Fences, outermost first:
 *  1. `unshare --net` (Linux): the process has no network interface at all.
 *  2. Node's permission model: files can be read and written in one temporary folder only (interactive components may
 *     also read node_modules, for jsdom); no child processes, no workers, no native add-ons.
 *  3. An empty environment, a memory limit, and SIGKILL to the process group when a case runs too long.
 *  4. In the process: network built-ins and `fetch` are removed (child/harness.ts).
 * This contains careless code and ordinary misbehaviour. It is not a boundary against a determined attacker.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import type { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import type { ChildCase, ChildPayload } from './child/harness.ts'
import { REPO } from './fairness.ts'
import type { BenchCase, BenchTask, Outcome } from './types.ts'
import { decode } from './wire.ts'

export interface SandboxLimits {
  /** Starting the process and loading the solution. */
  loadMs: number
  caseMs: number
  /** Restarts after a timeout or a crash; what is left is then not run. */
  restarts: number
  memoryMb: number
}

export const LIMITS: SandboxLimits = { loadMs: 30_000, caseMs: 5_000, restarts: 6, memoryMb: 256 }
export const DEFAULT_TZ = 'Asia/Riyadh'

export type NetworkFence = 'namespace' | 'in-process only'
let fence: { kind: NetworkFence; prefix: string[] } | undefined
export function networkFence(): { kind: NetworkFence; prefix: string[] } {
  if (fence) return fence
  for (const flags of [['--net'], ['--map-root-user', '--net']]) {
    if (process.platform === 'linux' && spawnSync('unshare', [...flags, 'true'], { stdio: 'ignore' }).status === 0) {
      return (fence = { kind: 'namespace', prefix: ['unshare', ...flags, '--'] })
    }
  }
  return (fence = { kind: 'in-process only', prefix: [] })
}

export async function runInSandbox(code: string, runtime: BenchTask['runtime'], cases: readonly BenchCase[], limits: SandboxLimits = LIMITS): Promise<Map<string, Outcome>> {
  const outcomes = new Map<string, Outcome>()
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-bench-')))
  try {
    fs.writeFileSync(path.join(folder, 'solution.mjs'), code)
    for (const tz of new Set(cases.map((c) => c.tz ?? DEFAULT_TZ))) {
      let left = cases.filter((c) => (c.tz ?? DEFAULT_TZ) === tz)
      for (let attempt = 0; left.length > 0; attempt++) {
        if (attempt > limits.restarts) {
          for (const c of left) outcomes.set(c.id, { status: 'not-run', error: 'the solution kept timing out or crashing' })
          break
        }
        await runOnce(folder, runtime, left, tz, limits, outcomes)
        left = left.filter((c) => !outcomes.has(c.id))
      }
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
  return outcomes
}

function runOnce(folder: string, runtime: BenchTask['runtime'], cases: readonly BenchCase[], tz: string, limits: SandboxLimits, outcomes: Map<string, Outcome>): Promise<void> {
  const readable = runtime === 'interactive' ? [folder, path.join(REPO, 'node_modules')] : [folder]
  const { prefix } = networkFence()
  const command = [
    ...prefix,
    process.execPath,
    '--permission',
    ...readable.map((dir) => `--allow-fs-read=${dir}/`),
    `--allow-fs-write=${folder}/`,
    `--max-old-space-size=${limits.memoryMb}`,
    '--no-warnings',
    path.join(folder, 'solution.mjs'),
  ]
  const payload: ChildPayload = {
    runtime,
    // Inputs only. What is right never enters the sandbox.
    cases: cases.map(({ id, call, args, steps, watchArgs }): ChildCase => ({ id, call, ...(args && { args }), ...(steps && { steps }), ...(watchArgs && { watchArgs }) })),
    jsdom: pathToFileURL(createRequire(path.join(REPO, 'package.json')).resolve('jsdom')).href,
  }
  return new Promise((resolve) => {
    const child = spawn(command[0] as string, command.slice(1), {
      cwd: folder,
      env: { PATH: process.env['PATH'], TZ: tz, HOME: folder, TMPDIR: folder, LANG: 'C.UTF-8' },
      stdio: ['pipe', 'ignore', 'pipe', 'pipe'],
      detached: true,
    })
    let current: string | null = null
    let ready = false
    let ended: Outcome | null = null
    let stderr = ''
    let buffer = ''
    let received = 0
    let timer = setTimeout(kill, limits.loadMs)

    function kill(): void {
      ended ??= { status: 'timeout' }
      try {
        process.kill(-(child.pid as number), 'SIGKILL')
      } catch {
        child.kill('SIGKILL')
      }
    }
    const settleAll = (outcome: Outcome): void => {
      for (const c of cases) if (!outcomes.has(c.id)) outcomes.set(c.id, outcome)
    }
    const known = new Set(cases.map((c) => c.id))

    child.stderr?.on('data', (d: Buffer) => {
      if (stderr.length < 4_000) stderr += d.toString()
    })
    const events = child.stdio[3] as Readable
    events.setEncoding('utf8')
    events.on('data', (d: string) => {
      received += d.length
      if (received > 4_000_000) {
        ended ??= { status: 'crashed', error: 'too much output' }
        kill()
        return
      }
      buffer += d
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        let event: { event: string; id?: string; value?: unknown; error?: string }
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        if (event.event === 'load-failed') settleAll({ status: 'not-run', error: event.error ?? 'did not load' })
        else if (event.event === 'ready') ready = true
        else if (event.id !== undefined && known.has(event.id)) {
          clearTimeout(timer)
          if (event.event === 'begin') {
            current = event.id
            timer = setTimeout(kill, limits.caseMs)
          } else if (event.id === current) {
            outcomes.set(event.id, event.event === 'returned' ? { status: 'returned', value: decode(event.value) } : { status: 'threw', error: event.error ?? '' })
            current = null
          }
        }
      }
    })
    child.stdin?.on('error', () => {})
    child.stdin?.end(JSON.stringify(payload))
    child.on('error', (error) => {
      clearTimeout(timer)
      settleAll({ status: 'not-run', error: error.message })
      resolve()
    })
    child.on('close', () => {
      clearTimeout(timer)
      const last = stderr.trim().split('\n').find((l) => /Error|FATAL/.test(l)) ?? 'the process ended early'
      if (current !== null) outcomes.set(current, ended ?? { status: 'crashed', error: last.slice(0, 300) })
      else if (!ready) settleAll(ended ?? { status: 'not-run', error: last.slice(0, 300) })
      resolve()
    })
  })
}
