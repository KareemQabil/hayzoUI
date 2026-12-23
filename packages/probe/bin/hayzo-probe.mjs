#!/usr/bin/env node
// Entry point of `npx @hayzo/probe`. The published package runs the compiled `dist/`; inside the hayzoUI
// workspace (where only `src/` exists) it runs the TypeScript sources directly, which needs Node >= 22.18.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const dist = here('../dist/cli.js')
const src = here('../src/cli.ts')

let entry = dist
if (!existsSync(dist)) {
  if (!existsSync(src) || !process.features?.typescript) {
    process.stderr.write(
      'hayzo-probe: HZP-E000 the compiled files (dist/) are missing and this Node version cannot run TypeScript sources.\n' +
        'Fix: run `pnpm --filter @hayzo/probe build`, or use Node 22.18 or newer.\n',
    )
    process.exit(2)
  }
  entry = src
}
const { main } = await import(entry)
process.exitCode = await main(process.argv.slice(2))
