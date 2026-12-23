// --fix: applies ONLY the mechanical CSS physical→logical rewrites the analyser marked as exact
// (property renames such as margin-left → margin-inline-start, and text-align / float / clear keywords).
// It never touches JavaScript, templates, embedded <style> blocks or CSS-in-JS, and it leaves a whole style sheet
// alone when that sheet already has hand-written [dir] overrides.
import fs from 'node:fs'
import path from 'node:path'
import { audit } from './audit.ts'
import type { AuditOptions, TextEdit } from './types.ts'

export interface FixedFile {
  readonly file: string
  readonly edits: number
  readonly before: string
  readonly after: string
}

export interface FixResult {
  readonly files: readonly FixedFile[]
  readonly totalEdits: number
  /** Unified diff of every change. */
  readonly diff: string
  /** False for a dry run. */
  readonly written: boolean
}

export interface FixOptions extends AuditOptions {
  /** Compute and return the diff without writing. */
  dryRun?: boolean
}

export function applyEdits(text: string, edits: readonly TextEdit[]): { text: string; applied: number } {
  const sorted = [...edits].sort((a, b) => b.start - a.start)
  let out = text
  let applied = 0
  let lastStart = Infinity
  for (const e of sorted) {
    if (e.end > lastStart || e.start > e.end || e.end > text.length) continue // overlapping or stale edit
    out = out.slice(0, e.start) + e.text + out.slice(e.end)
    lastStart = e.start
    applied++
  }
  return { text: out, applied }
}

/**
 * A unified diff for edits that never add or remove lines, with one line of context. Hunks whose context would
 * overlap are merged and a missing final line break is marked, so the output applies with `git apply` and `patch`.
 */
export function lineDiff(file: string, before: string, after: string): string {
  const a = before.split('\n')
  const b = after.split('\n')
  if (a.length !== b.length) return `--- a/${file}\n+++ b/${file}\n@@ whole file changed @@\n`
  // The empty piece after a final line break is not a line.
  const endsWithBreak = a[a.length - 1] === '' && b[b.length - 1] === ''
  const total = endsWithBreak ? a.length - 1 : a.length
  const NO_EOL = '\\ No newline at end of file\n'
  const line = (prefix: string, text: string, index: number): string =>
    `${prefix}${text}\n` + (!endsWithBreak && index === total - 1 ? NO_EOL : '')
  let out = ''
  let i = 0
  while (i < total) {
    if (a[i] === b[i]) {
      i++
      continue
    }
    // A hunk: runs of changed lines, joined while at most two unchanged lines separate them.
    const from = Math.max(0, i - 1)
    let body = from < i ? line(' ', a[from] as string, from) : ''
    let k = i
    let to = i
    while (k < total) {
      let j = k
      while (j < total && a[j] !== b[j]) j++
      for (let x = k; x < j; x++) body += line('-', a[x] as string, x)
      for (let x = k; x < j; x++) body += line('+', b[x] as string, x)
      to = j
      // Look past the unchanged lines for the next change.
      let next = j
      while (next < total && a[next] === b[next]) next++
      if (next >= total || next - j > 2) break
      for (let x = j; x < next; x++) body += line(' ', a[x] as string, x)
      k = next
    }
    const end = Math.min(total, to + 1)
    if (to < end) body += line(' ', a[to] as string, to)
    out += `@@ -${from + 1},${end - from} +${from + 1},${end - from} @@\n${body}`
    i = end
  }
  return out === '' ? '' : `--- a/${file}\n+++ b/${file}\n${out}`
}

export function fix(paths: string | readonly string[] = '.', options: FixOptions = {}): FixResult {
  const { dryRun, ...auditOptions } = options
  const result = audit(paths, auditOptions)
  const byFile = new Map<string, TextEdit[]>()
  for (const f of [...result.findings, ...result.baselined]) {
    if (!f.fix) continue
    const list = byFile.get(f.file) ?? []
    list.push(f.fix)
    byFile.set(f.file, list)
  }
  const files: FixedFile[] = []
  let total = 0
  let diff = ''
  const memory = auditOptions.files
  for (const file of [...byFile.keys()].sort()) {
    if (!/\.(?:css|scss|less|pcss|postcss)$/i.test(file)) continue // never anything but style sheets
    const abs = path.resolve(result.root, file)
    const before = memory ? (memory[file] ?? '') : fs.readFileSync(abs, 'utf8')
    const { text: after, applied } = applyEdits(before, byFile.get(file) as TextEdit[])
    if (applied === 0 || after === before) continue
    files.push({ file, edits: applied, before, after })
    total += applied
    diff += lineDiff(file, before, after)
    if (!dryRun && !memory) fs.writeFileSync(abs, after)
  }
  return { files, totalEdits: total, diff, written: !dryRun && !memory }
}
