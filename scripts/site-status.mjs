// Runs the unit tests and records the result for the site: src/site/data/status.json.
// Usage: node scripts/site-status.mjs [vitest path filters…]
// Nothing in the file is typed by hand. Failing tests and test files that do not load are recorded, not hidden, and
// the exit code stays 0: this script reports a run, it does not judge it.
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = path.join(root, 'src/site/data/status.json')
const report = path.join(os.tmpdir(), `site-status-${process.pid}.json`)
const git = (...args) => {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim() } catch { return null }
}

// The state of the tree the tests ran on, read before the run; the output file itself does not count.
const commit = git('rev-parse', '--short', 'HEAD')
const changes = git('status', '--porcelain', '--', '.', ':!src/site/data/status.json')
const generatedAt = new Date().toISOString()

const vitest = path.join(root, 'node_modules/vitest/vitest.mjs')
const run = spawnSync(process.execPath, [vitest, 'run', '--reporter=json', `--outputFile=${report}`, ...process.argv.slice(2)], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
if (!fs.existsSync(report)) {
  console.error('site-status: Vitest wrote no report; status.json was left as it is')
  process.exit(1)
}
const { testResults } = JSON.parse(fs.readFileSync(report, 'utf8'))
fs.rmSync(report, { force: true })

/** packages/arabic/src/phone/x.test.ts → ['@hayzo/arabic', 'phone']; anything outside packages/ is the workbench. */
function place(file) {
  const parts = file.split('/')
  if (parts[0] === 'packages') return ['@hayzo/' + parts[1], parts[2] === 'src' && parts.length > 4 ? parts[3] : '']
  return [parts[0] === 'src' ? 'workbench' : parts[0], parts[0] === 'src' && parts.length > 2 ? parts[1] : '']
}

const modules = new Map()
const failures = []
for (const result of testResults) {
  const file = path.relative(root, result.name).split(path.sep).join('/')
  const [pkg, module] = place(file)
  const key = pkg + '/' + module
  const row = modules.get(key) ?? { package: pkg, module, files: 0, passed: 0, failed: 0, skipped: 0, brokenFiles: 0 }
  row.files++
  if (result.status === 'failed' && !result.assertionResults.some((a) => a.status === 'failed')) {
    row.brokenFiles++
    failures.push({ file, title: 'did not load: ' + String(result.message ?? '').split('\n')[0].replaceAll(root + '/', '').slice(0, 200) })
  }
  for (const a of result.assertionResults) {
    if (a.status === 'passed') row.passed++
    else if (a.status === 'failed') {
      row.failed++
      failures.push({ file, title: a.title.slice(0, 200) })
    } else row.skipped++
  }
  modules.set(key, row)
}

const status = {
  generatedBy: 'scripts/site-status.mjs',
  generatedAt,
  commit,
  dirty: changes === null ? null : changes !== '',
  node: process.version,
  vitestExitCode: run.status,
  modules: [...modules.values()].sort((a, b) => (a.package + '/' + a.module).localeCompare(b.package + '/' + b.module, 'en')),
  failures: failures.sort((a, b) => a.file.localeCompare(b.file, 'en')),
}
fs.writeFileSync(target, JSON.stringify(status, null, 2) + '\n')
const total = (k) => status.modules.reduce((n, m) => n + m[k], 0)
console.log(`site-status: ${total('passed')} passed, ${total('failed')} failed, ${total('brokenFiles')} files did not load, at ${commit}${status.dirty ? ' (dirty tree)' : ''}`)
