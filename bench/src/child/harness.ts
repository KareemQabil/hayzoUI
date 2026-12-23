/**
 * Runs inside the sandbox, bundled together with one solution. It gets inputs only: expected results never enter
 * this process. One line of JSON per event goes to file descriptor 3, so console output of the solution is harmless.
 */
import fs from 'node:fs'
import module from 'node:module'
import { encode } from '../wire.ts'

export interface ChildCase {
  id: string
  call: string
  args?: unknown[]
  steps?: unknown[]
  watchArgs?: boolean
}

export interface ChildPayload {
  runtime: 'function' | 'markup' | 'interactive'
  cases: ChildCase[]
  /** file: URL of jsdom, for interactive components. */
  jsdom: string
}

type Exports = Record<string, unknown>

const writeSync = fs.writeSync
const send = (line: unknown): void => void writeSync(3, `${JSON.stringify(line)}\n`)
const NETWORK = /^(node:)?(net|tls|http|https|http2|dgram|dns|child_process|worker_threads|cluster|inspector|repl)(\/|$)/

/** A second fence. The first one is the empty network namespace and the permission flags of the process. */
function closeDoors(): void {
  module.registerHooks({
    resolve(specifier, context, next) {
      if (NETWORK.test(specifier)) throw new Error(`blocked in the sandbox: ${specifier}`)
      return next(specifier, context)
    },
  })
  for (const name of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest']) Reflect.deleteProperty(globalThis, name)
  Object.defineProperty(process, 'getBuiltinModule', { value: undefined })
  Object.defineProperty(process, 'binding', { value: undefined })
}

function message(error: unknown): string {
  return (error instanceof Error ? `${error.name}: ${error.message}` : String(error)).slice(0, 400)
}

export async function main(load: () => Promise<Exports>): Promise<void> {
  const payload = JSON.parse(fs.readFileSync(0, 'utf8')) as ChildPayload
  let run: (item: ChildCase, exports: Exports) => unknown | Promise<unknown>
  let exports: Exports
  try {
    if (payload.runtime === 'interactive') {
      const { JSDOM } = (await import(/* @vite-ignore */ payload.jsdom)) as { JSDOM: new (html: string, options: object) => { window: Record<string, unknown> } }
      const { installDom } = await import('./dom.ts')
      installDom(new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true }).window)
      closeDoors()
      run = (await import('./interactive.tsx')).runInteractive
    } else if (payload.runtime === 'markup') {
      closeDoors()
      run = (await import('./markup.tsx')).runMarkup
    } else {
      closeDoors()
      run = runFunction
    }
    exports = await load()
  } catch (error) {
    send({ event: 'load-failed', error: message(error) })
    process.exit(0)
  }
  send({ event: 'ready' })
  for (const item of payload.cases) {
    send({ event: 'begin', id: item.id })
    try {
      const value = await run(item, exports)
      send({ event: 'returned', id: item.id, value: encode(value) })
    } catch (error) {
      send({ event: 'threw', id: item.id, error: message(error) })
    }
  }
  process.exit(0)
}

function runFunction(item: ChildCase, exports: Exports): unknown {
  const fn = exports[item.call]
  if (typeof fn !== 'function') throw new Error(`the module does not export ${item.call}`)
  const args = structuredClone(item.args ?? [])
  const result = (fn as (...a: unknown[]) => unknown)(...args)
  return item.watchArgs ? { result, argsAfter: args } : result
}
