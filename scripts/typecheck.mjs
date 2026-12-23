// Typechecks every project in parallel: `pnpm typecheck`, or `pnpm typecheck arabic react` for some of them.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packages = fs.readdirSync(path.join(root, 'packages')).filter((p) => fs.existsSync(path.join(root, 'packages', p, 'tsconfig.json')))
const projects = [...packages.map((p) => [p, `packages/${p}`]), ['knowledge', 'knowledge'], ['workbench', 'tsconfig.json']]
const only = process.argv.slice(2)
const queue = projects.filter(([name]) => only.length === 0 || only.includes(name))
if (queue.length === 0) {
  console.error(`unknown project. Known: ${projects.map(([name]) => name).join(', ')}`)
  process.exit(2)
}

const tsc = path.join(root, 'node_modules/typescript/bin/tsc')
let failed = 0
const run = ([name, project]) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [tsc, '-p', project, '--noEmit', '--pretty', 'false'], { cwd: root })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    child.on('close', (code) => {
      if (code !== 0) failed++
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name}${code === 0 ? '' : `\n${output}`}`)
      resolve()
    })
  })

const workers = Math.max(1, Math.min(4, os.availableParallelism()))
await Promise.all(
  Array.from({ length: workers }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await run(next)
  }),
)
process.exit(failed ? 1 : 0)
