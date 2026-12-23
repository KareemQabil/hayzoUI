/**
 * One solution plus the harness → one file. Nothing of the solution runs here: it is parsed and bundled only.
 * This is also where a condition is enforced: a solution may import only what its condition gives it.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { build, type Plugin } from 'vite'
import { BENCH, REPO } from './fairness.ts'

export class SolutionError extends Error {}

const REACT = /^react(-dom)?(\/(client|jsx-runtime|jsx-dev-runtime))?$/
const HAYZO = /^@hayzo\/(arabic|headless|react|styles|tokens|experience)(\/[\w./-]+)?$/

export interface Bundled {
  code: string
  /** Packages the solution itself imports. */
  dependencies: string[]
}

export interface BundleOptions {
  solution: string
  /** May the solution import @hayzo/*? True for condition C only. */
  hayzo: boolean
  /** A node_modules folder holding the frozen @hayzo packages of a run. Default: the packages of this repository. */
  modules?: string | undefined
}

const ENTRY = '\0bench-entry'
const EMPTY = '\0bench-empty'

export async function bundleSolution({ solution, hayzo, modules }: BundleOptions): Promise<Bundled> {
  const file = fs.realpathSync(solution)
  const dependencies = new Set<string>()
  const refused = new Set<string>()
  const root = path.join(REPO, 'package.json')
  const plugin: Plugin = {
    name: 'bench',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source === ENTRY) return ENTRY
      if (/\.css$/.test(source)) return EMPTY
      const from = path.resolve(importer?.split('?')[0] ?? '')
      if (modules !== undefined && from !== file && from.startsWith(modules + path.sep) && REACT.test(source)) return this.resolve(source, root, { skipSelf: true })
      if (from !== file) return null
      if (REACT.test(source) || (hayzo && HAYZO.test(source))) {
        if (!source.includes('jsx-')) dependencies.add(source.startsWith('@') ? source.split('/').slice(0, 2).join('/') : (source.split('/')[0] as string))
        return this.resolve(source, modules !== undefined && !REACT.test(source) ? path.join(path.dirname(modules), 'package.json') : root, { skipSelf: true })
      }
      refused.add(source)
      return EMPTY
    },
    load(id) {
      if (id === EMPTY) return 'export default undefined'
      if (id !== ENTRY) return null
      return `import { main } from ${JSON.stringify(path.join(BENCH, 'src/child/harness.ts'))}\nmain(() => import(${JSON.stringify(file)}))\n`
    },
  }
  let output
  try {
    output = await build({
      configFile: false,
      root: REPO,
      logLevel: 'silent',
      mode: 'development',
      plugins: [plugin],
      oxc: { jsx: { runtime: 'automatic', development: false } },
      define: { 'process.env.NODE_ENV': '"development"' },
      ssr: { noExternal: true, target: 'node' },
      build: {
        ssr: true,
        write: false,
        minify: false,
        target: 'esnext',
        reportCompressedSize: false,
        rollupOptions: { input: ENTRY, output: { format: 'es', codeSplitting: false } },
      },
    })
  } catch (error) {
    if (refused.size === 0) throw new SolutionError(`does not build: ${stripVTControlCharacters(error instanceof Error ? error.message : String(error)).split('\n').slice(0, 3).join(' ')}`)
  }
  if (refused.size > 0) throw new SolutionError(`imports what this condition does not give: ${[...refused].join(', ')}`)
  const results = (Array.isArray(output) ? output : [output]) as { output: { type: string; code?: string }[] }[]
  const chunk = results[0]?.output.find((o) => o.type === 'chunk')
  if (chunk?.code === undefined) throw new SolutionError('the build produced no code')
  return { code: chunk.code, dependencies: [...dependencies].sort() }
}

let drawModule: Promise<{ visualOrder: (text: string, direction: 'rtl' | 'ltr') => string }> | undefined
/**
 * The UAX #9 engine of the judge. It is `@hayzo/arabic/bidi`, chosen because it runs the official conformance files
 * (packages/arabic/src/bidi/conformance.test.ts); src/check-browser.ts compares its verdicts here with Chromium.
 */
export function loadDraw(): Promise<{ visualOrder: (text: string, direction: 'rtl' | 'ltr') => string }> {
  drawModule ??= (async () => {
    const result = await build({
      configFile: false,
      root: REPO,
      logLevel: 'silent',
      build: { ssr: path.join(REPO, 'packages/arabic/src/bidi/index.ts'), write: false, minify: false, target: 'esnext' },
    })
    const chunk = ((Array.isArray(result) ? result[0] : result) as unknown as { output: { code: string }[] }).output[0]
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-judge-'))
    try {
      fs.writeFileSync(path.join(folder, 'bidi.mjs'), chunk?.code ?? '')
      return await import(path.join(folder, 'bidi.mjs'))
    } finally {
      fs.rmSync(folder, { recursive: true, force: true })
    }
  })()
  return drawModule
}
