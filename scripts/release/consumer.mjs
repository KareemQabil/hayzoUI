// The proof that hayzoUI works in somebody else's project: installs the packed tarballs into clean projects outside
// this workspace, type-checks them with strict settings, builds them for production and (for Node) runs them.
//   node scripts/release/consumer.mjs [vite|next|node …] [--tarballs <dir>] [--out <dir>]
//
// The projects are the folders of e2e/consumers. They are copied out, so nothing resolves through this workspace.
// The browser half is e2e/ (`HAYZO_CONSUMERS=<out> npx playwright test`), which starts the built apps itself.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readJson, ROOT } from './packages.mjs'

const argv = process.argv.slice(2)
const option = (name, fallback) => {
  const at = argv.indexOf(name)
  return at < 0 ? fallback : path.resolve(argv.splice(at, 2)[1])
}
const tarballs = option('--tarballs', path.join(ROOT, 'node_modules/.cache/hayzo-release'))
const out = option('--out', path.join(os.tmpdir(), 'hayzo-consumers'))
const templates = path.join(ROOT, 'e2e/consumers')
const known = fs.readdirSync(templates)
const chosen = argv.length ? argv : ['node', 'vite', 'next']
for (const name of chosen) if (!known.includes(name)) throw new Error(`unknown consumer "${name}". Known: ${known.join(', ')}`)
if (path.resolve(out).startsWith(ROOT + path.sep)) throw new Error('--out must be outside the repository: inside it, imports could resolve through the workspace')

/** What each project installs by name. Their own dependencies must arrive through the tarballs' metadata. */
const INSTALLS = { node: ['arabic'], vite: ['react', 'headless', 'arabic'], next: ['react', 'arabic'] }

const manifest = readJson(path.join(tarballs, 'manifest.json'))
const seconds = (from) => Number(((Date.now() - from) / 1000).toFixed(1))
const run = (command, args, cwd) => {
  const started = Date.now()
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
  // A NODE_PATH or a workspace setting inherited from the caller would hide a missing dependency.
  for (const key of ['NODE_PATH', 'npm_config_workspace_root', 'INIT_CWD']) delete env[key]
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env })
  if (result.status !== 0) {
    console.error(`FAIL ${path.basename(cwd)}: ${command} ${args.join(' ')}\n${result.stdout ?? ''}${result.stderr ?? ''}`)
    process.exit(1)
  }
  return { seconds: seconds(started), output: `${result.stdout}${result.stderr}` }
}
const codeLines = (file) => fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() && !line.trim().startsWith('//')).length

const report = {}
for (const name of chosen) {
  const dir = path.join(out, name)
  fs.rmSync(dir, { recursive: true, force: true })
  fs.cpSync(path.join(templates, name), dir, { recursive: true, filter: (f) => !/node_modules|\.next|[\\/]dist$/.test(f) })

  // As on npm: every @hayzo version resolves to a tarball, including the ones our packages ask for.
  const file = path.join(dir, 'package.json')
  const json = readJson(file)
  const spec = (pkg) => `file:${path.join(tarballs, manifest[`@hayzo/${pkg}`].file)}`
  json.dependencies = { ...json.dependencies, ...Object.fromEntries(INSTALLS[name].map((p) => [`@hayzo/${p}`, spec(p)])) }
  json.overrides = Object.fromEntries(Object.keys(manifest).filter((n) => !json.dependencies[n]).map((n) => [n, spec(n.slice('@hayzo/'.length))]))
  fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`)

  const row = { install: run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'], dir).seconds }
  const linked = fs.readdirSync(path.join(dir, 'node_modules/@hayzo')).filter((p) => fs.lstatSync(path.join(dir, 'node_modules/@hayzo', p)).isSymbolicLink())
  if (linked.length) throw new Error(`${name}: ${linked.join(', ')} resolved to a link, not to an installed tarball`)
  if (json.scripts.typecheck) row.typecheck = run('npm', ['run', '--silent', 'typecheck'], dir).seconds
  if (json.scripts.build) row.build = run('npm', ['run', '--silent', 'build'], dir).seconds
  if (name === 'node') {
    const { seconds: s, output } = run('npm', ['run', '--silent', 'start'], dir)
    row.run = s
    console.log(output.trim().split('\n').map((line) => `     ${line}`).join('\n'))
  }
  if (name === 'next') {
    // `standalone` leaves the static files for a CDN; one server is enough here.
    fs.cpSync(path.join(dir, '.next/static'), path.join(dir, '.next/standalone/.next/static'), { recursive: true })
  }
  row.total = Number(Object.values(row).reduce((a, b) => a + b, 0).toFixed(1))
  row.lines = codeLines(path.join(dir, { node: 'index.js', vite: 'src/App.tsx', next: 'app/form/page.tsx' }[name]))
  report[name] = row
  console.log(`ok   ${name.padEnd(5)} ${Object.entries(row).filter(([k]) => k !== 'lines').map(([k, v]) => `${k} ${v} s`).join(', ')}; first screen: ${row.lines} lines of code`)
}
fs.writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
console.log(`projects are in ${out}`)
