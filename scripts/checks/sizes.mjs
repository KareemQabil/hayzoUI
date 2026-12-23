// What an import costs: bundles the built packages with Vite (minified, tree-shaken, React external) and compares the
// gzip size with the recorded budget in scripts/checks/sizes.json.
//   node scripts/checks/sizes.mjs            exit 1 when something is over its limit or has no record
//   node scripts/checks/sizes.mjs --update   record the current sizes (limit = size + 5 % + 100 bytes)
// The same bundles prove that nothing from knowledge/ and no package outside @hayzo reaches a consumer.
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { distStem, PACKAGES, packageDir, ROOT } from '../release/packages.mjs'

const FILE = path.join(import.meta.dirname, 'sizes.json')
const update = process.argv.includes('--update')

/** One name, the way an application imports it. */
const SINGLE = {
  "import { parseNumber } from '@hayzo/arabic/number'": null,
  "import { formatNumber } from '@hayzo/arabic/number'": null,
  "import { parseMoney } from '@hayzo/arabic/money'": null,
  "import { formatDate } from '@hayzo/arabic/date'": null,
  "import { parsePhone } from '@hayzo/arabic/phone'": null,
  "import { matchText } from '@hayzo/arabic'": null,
  "import { counted } from '@hayzo/arabic/plural'": null,
  "import { createNumericInput } from '@hayzo/headless/numeric-input'": null,
  "import { ExperienceScope } from '@hayzo/react'": null,
  "import { Button } from '@hayzo/react'": null,
  // What a page with one button really loads: a component is drawn inside a scope.
  "import { Button, ExperienceScope } from '@hayzo/react'": null,
  "import { TextField } from '@hayzo/react'": null,
  "import { Table } from '@hayzo/react'": null,
}
const cases = { ...SINGLE }
for (const p of PACKAGES) if (!p.node) for (const entry of Object.keys(p.entries)) cases[`import * from '@hayzo/${p.name}${entry.slice(1)}'`] = `@hayzo/${p.name}${entry.slice(1)}`

const VIRTUAL = '\0entry'
/** Resolves @hayzo names to dist/, as publishConfig does for an installed package. */
const published = (code) => ({
  name: 'published',
  enforce: 'pre',
  resolveId(id) {
    if (id === 'entry') return VIRTUAL
    const match = id.match(/^@hayzo\/([a-z]+)(\/.*)?$/)
    if (!match) return
    const [, name, rest = ''] = match
    return path.join(packageDir(name), rest.endsWith('.css') ? `dist${rest}` : `${distStem(`.${rest}`)}.js`)
  },
  load: (id) => (id === VIRTUAL ? code : undefined),
})

async function measure(code) {
  const { output } = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    plugins: [published(code)],
    build: { write: false, minify: true, cssCodeSplit: false, rollupOptions: { input: 'entry', external: [/^react(-dom)?(\/|$)/], preserveEntrySignatures: 'strict', onwarn: () => {} } },
  })
  const files = Object.fromEntries([['js', output.filter((o) => o.type === 'chunk').map((o) => o.code)], ['css', output.filter((o) => o.fileName.endsWith('.css')).map((o) => String(o.source))]])
  const strangers = output.flatMap((o) => (o.type === 'chunk' ? o.moduleIds : [])).filter((id) => !id.startsWith('\0') && !PACKAGES.some((p) => id.startsWith(path.join(packageDir(p.name), 'dist'))))
  if (strangers.length) throw new Error(`${code} pulls in files that are not ours to ship: ${strangers.join(', ')}`)
  const gzip = (parts) => (parts.join('').length ? gzipSync(parts.join('\n'), { level: 9 }).length : 0)
  return { js: gzip(files.js), ...(files.css.length ? { css: gzip(files.css) } : {}) }
}

const recorded = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}
const next = {}
const problems = []
const limit = (size) => Math.ceil(size * 1.05) + 100
for (const [label, entry] of Object.entries(cases)) {
  const size = await measure(entry ? `export * from '${entry}'` : label.replace('import', 'export'))
  next[label] = Object.fromEntries(Object.entries(size).map(([kind, bytes]) => [kind, { gzip: bytes, limit: limit(bytes) }]))
  const cells = Object.entries(size).map(([kind, bytes]) => {
    const budget = recorded[label]?.[kind]
    if (!budget) problems.push(`${label}: ${kind} has no recorded budget`)
    else if (bytes > budget.limit) problems.push(`${label}: ${kind} is ${bytes} bytes, over its limit of ${budget.limit} (recorded at ${budget.gzip})`)
    return `${kind} ${(bytes / 1024).toFixed(1).padStart(5)} KB`
  })
  console.log(`${label.padEnd(72)} ${cells.join('  ')}`)
}
for (const label of Object.keys(recorded)) if (!(label in cases)) problems.push(`${label}: recorded but no longer measured`)
if (update) {
  fs.writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`wrote ${path.relative(ROOT, FILE)}`)
} else if (problems.length) {
  console.error(`\n${problems.map((p) => `FAIL ${p}`).join('\n')}\nIf the change is intended, run \`node scripts/checks/sizes.mjs --update\` and commit the file.`)
  process.exit(1)
}
