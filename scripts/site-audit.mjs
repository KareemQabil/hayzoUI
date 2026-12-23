// Runs @hayzo/audit on the legacy reference components and records the report for the site: src/site/data/audit.json.
// Usage: node scripts/site-audit.mjs [path=src/system]
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = process.argv[2] ?? 'src/system'
const git = (...args) => {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim() } catch { return null }
}
const command = `node packages/audit/bin/hayzo-audit.mjs ${target} --format json --fail-on never`
const report = JSON.parse(execFileSync(process.execPath, command.split(' ').slice(1), { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
const changes = git('status', '--porcelain', '--', target, 'packages/audit')
const { filesScanned, filesWithFindings, total, bySeverity, byConfidence } = report.summary
const out = {
  generatedBy: 'scripts/site-audit.mjs',
  generatedAt: new Date().toISOString(),
  commit: git('rev-parse', '--short', 'HEAD'),
  // About the audited path and the tool only: nothing else in the tree can change this report.
  dirty: changes === null ? null : changes !== '',
  command,
  target,
  summary: { filesScanned, filesWithFindings, total, bySeverity, byConfidence },
  findings: report.findings.map((f) => ({
    ruleId: f.ruleId, severity: f.severity, confidence: f.confidence, file: f.file, line: f.line, match: f.match,
    title: report.rules[f.ruleId]?.title ?? f.message, note: f.note ?? null, fix: report.rules[f.ruleId]?.fix ?? null,
  })),
}
fs.writeFileSync(path.join(root, 'src/site/data/audit.json'), JSON.stringify(out, null, 2) + '\n')
console.log(`site-audit: ${total} findings in ${filesScanned} files of ${target}, at ${out.commit}${out.dirty ? ' (uncommitted changes)' : ''}`)
