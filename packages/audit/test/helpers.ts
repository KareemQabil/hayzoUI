import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { audit, type AuditOptions, type AuditResult, type Finding } from '../src/index.ts'

export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const FIXTURES = path.join(PACKAGE_DIR, 'fixtures')

export function fixture(name: string): string {
  return path.join(FIXTURES, name)
}

/** One line per finding, the format of fixtures/<name>.expected.txt. */
export function listing(findings: readonly Finding[]): string[] {
  return findings.map(
    (f) => `${f.file}:${f.line}:${f.column} ${f.ruleId} ${f.severity}/${f.confidence}${f.fix ? ' fix' : ''} | ${f.match}${f.suggestion ? ' → ' + f.suggestion : ''}`,
  )
}

/** Rule and position only: what both JavaScript front ends must agree on. */
export function locations(findings: readonly Finding[]): string[] {
  return findings.map((f) => `${f.file}:${f.line}:${f.column} ${f.ruleId}`)
}

export function expected(name: string): string[] {
  return fs.readFileSync(path.join(FIXTURES, `${name}.expected.txt`), 'utf8').split('\n').filter(Boolean)
}

export function auditFixture(name: string, options: AuditOptions = {}): AuditResult {
  return audit('.', { root: fixture(name), config: false, baseline: false, ...options })
}

/** Audits in-memory files. The root only decides where `typescript` and the Tailwind version are looked up. */
export function auditMemory(files: Record<string, string>, options: AuditOptions = {}): AuditResult {
  return audit('.', { root: fixture('shadcn-tailwind'), config: false, baseline: false, files, ...options })
}

export function ids(result: AuditResult): string[] {
  return result.findings.map((f) => f.ruleId)
}

export function tempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-audit-'))
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }
  return dir
}

export function removeDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true })
}

export function copyDir(from: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-audit-'))
  fs.cpSync(from, dir, { recursive: true })
  return dir
}

/** Runs the CLI in-process and captures its output. */
export interface CliRun {
  code: number
  out: string
  err: string
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
