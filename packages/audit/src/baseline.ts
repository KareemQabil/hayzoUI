// Baseline: a legacy project records today's findings once, then only new findings fail the build.
// The file holds fingerprints only (rule + file + normalised line text + occurrence), so moving code up or down
// does not invalidate it; editing the offending line does, on purpose.
import fs from 'node:fs'
import path from 'node:path'
import { AuditError } from './errors.ts'
import type { Finding } from './types.ts'

export interface BaselineFile {
  readonly version: 1
  readonly tool: '@hayzo/audit'
  /** file → rule id → sorted fingerprints */
  readonly findings: Record<string, Record<string, string[]>>
}

export function loadBaseline(file: string): Set<string> {
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    throw new AuditError(
      'HZA-E006',
      { en: `Baseline file ${file} cannot be read (${(e as Error).message}).`, ar: `تعذّرت قراءة ملف خط الأساس ${file}.` },
      { en: 'Recreate it with: hayzo-audit --update-baseline', ar: 'أعد إنشاءه بالأمر: hayzo-audit --update-baseline' },
    )
  }
  const data = raw as Partial<BaselineFile> | null
  if (!data || data.version !== 1 || typeof data.findings !== 'object' || data.findings === null) {
    throw new AuditError(
      'HZA-E006',
      { en: `Baseline file ${file} is not a version 1 baseline.`, ar: `ملف خط الأساس ${file} ليس بالإصدار 1.` },
      { en: 'Recreate it with: hayzo-audit --update-baseline', ar: 'أعد إنشاءه بالأمر: hayzo-audit --update-baseline' },
    )
  }
  const set = new Set<string>()
  for (const byRule of Object.values(data.findings)) {
    for (const list of Object.values(byRule)) for (const fp of list) set.add(fp)
  }
  return set
}

export function buildBaseline(findings: readonly Finding[]): BaselineFile {
  const out: Record<string, Record<string, string[]>> = {}
  for (const f of findings) {
    const byRule = (out[f.file] ??= {})
    ;(byRule[f.ruleId] ??= []).push(f.fingerprint)
  }
  const sorted: Record<string, Record<string, string[]>> = {}
  for (const file of Object.keys(out).sort()) {
    const byRule = out[file] as Record<string, string[]>
    const s: Record<string, string[]> = {}
    for (const rule of Object.keys(byRule).sort()) s[rule] = [...(byRule[rule] as string[])].sort()
    sorted[file] = s
  }
  return { version: 1, tool: '@hayzo/audit', findings: sorted }
}

export function writeBaseline(file: string, findings: readonly Finding[]): number {
  const data = buildBaseline(findings)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
  return findings.length
}
