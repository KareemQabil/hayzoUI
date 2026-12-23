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

/** A minimal unified diff for edits that never add or remove lines. */
export function lineDiff(file: string, before: string, after: string): string {
  const a = before.split('\n')
  const b = after.split('\n')
  if (a.length !== b.length) return `--- a/${file}\n+++ b/${file}\n@@ whole file changed @@\n`
  let out = ''
  let i = 0
  while (i < a.length) {
    if (a[i] === b[i]) {
      i++
      continue
    }
    let j = i
    while (j < a.length && a[j] !== b[j]) j++
    const from = Math.max(0, i - 1)
    const to = Math.min(a.length, j + 1)
    out += `@@ -${from + 1},${to - from} +${from + 1},${to - from} @@\n`
    if (from < i) out += ` ${a[from]}\n`
    for (let k = i; k < j; k++) out += `-${a[k]}\n`
    for (let k = i; k < j; k++) out += `+${b[k]}\n`
    if (j < to) out += ` ${a[j]}\n`
    i = j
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
