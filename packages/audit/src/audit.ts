// The orchestrator: discovers files, runs the analysers, applies suppressions and the baseline, and summarises.
// Read-only: nothing here writes to disk.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { loadBaseline } from './baseline.ts'
import { BASELINE_FILE, loadConfig } from './config.ts'
import { DEFAULT_THRESHOLDS, type FileContext, type RawFinding, type Thresholds } from './context.ts'
import { analyzeCss } from './css/analyze.ts'
import { AuditError } from './errors.ts'
import { collectFiles, globToRegExp, kindOf, type SourceFile } from './files.ts'
import { analyzeHygiene } from './hygiene.ts'
import { analyzeJsWithAst, type TypeScriptModule } from './js/ast.ts'
import { analyzeJsWithRegex } from './js/regex.ts'
import { analyzeMarkup } from './markup/analyze.ts'
import { expandRuleSelector, getRule, RULES } from './rules.ts'
import { hash16, LineIndex, neutraliseBidi, toPosix, truncateForDisplay } from './text.ts'
import type { AuditConfig, AuditOptions, AuditResult, AuditSummary, Confidence, Finding, JsMode, Severity } from './types.ts'
import { parseSuppressions } from './suppress.ts'

interface TypeScriptResolution {
  readonly ts: TypeScriptModule | null
  readonly version: string | null
  readonly from: 'project' | 'tool' | null
}

const tsCache = new Map<string, TypeScriptModule>()

function resolveTypeScript(root: string, mode: 'auto' | 'ast' | 'regex'): TypeScriptResolution {
  if (mode === 'regex') return { ts: null, version: null, from: null }
  const attempts: { from: 'project' | 'tool'; base: string }[] = [
    { from: 'project', base: path.join(root, 'package.json') },
    { from: 'tool', base: import.meta.url },
  ]
  for (const a of attempts) {
    try {
      const req = createRequire(a.base)
      const resolved = req.resolve('typescript')
      let mod = tsCache.get(resolved)
      if (!mod) {
        mod = req('typescript') as TypeScriptModule
        tsCache.set(resolved, mod)
      }
      if (typeof mod.createSourceFile === 'function') return { ts: mod, version: mod.version, from: a.from }
    } catch {
      // not installed there
    }
  }
  if (mode === 'ast') {
    throw new AuditError(
      'HZA-E002',
      { en: 'jsMode "ast" was requested but the typescript package cannot be resolved.', ar: 'طُلب الوضع "ast" لكن حزمة typescript غير موجودة.' },
      { en: 'Install typescript in the project (npm i -D typescript) or use --js-mode auto.', ar: 'ثبّت typescript في المشروع (npm i -D typescript) أو استخدم \u200E--js-mode auto.' },
    )
  }
  return { ts: null, version: null, from: null }
}

function detectTailwindMajor(root: string): number | null {
  let dir = root
  for (let i = 0; i < 4; i++) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>
      const v = pkg.dependencies?.tailwindcss ?? pkg.devDependencies?.tailwindcss
      if (typeof v === 'string') {
        const m = /(\d+)/.exec(v)
        if (m) return Number(m[1])
      }
    } catch {
      // no package.json here
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

function selectRules(options: AuditOptions, config: AuditConfig): { enabled: Set<string>; severity: Map<string, Severity> } {
  const expand = (list: readonly string[] | undefined, flag: string): string[] | null => {
    if (!list || list.length === 0) return null
    const out: string[] = []
    for (const sel of list) {
      const ids = expandRuleSelector(sel)
      if (ids.length === 0) {
        throw new AuditError(
          'HZA-E005',
          { en: `Unknown rule or area "${sel}" in ${flag}.`, ar: `قاعدة أو مجال غير معروف "${sel}" في ${flag}.` },
          { en: 'Run hayzo-audit --list-rules to see every rule id (for example HZ-CSS-001 or the area CSS).', ar: 'شغّل hayzo-audit --list-rules لعرض كل المعرّفات (مثل HZ-CSS-001 أو المجال CSS).' },
        )
      }
      out.push(...ids)
    }
    return out
  }
  const only = expand(options.rules, '--rule')
  const ignored = new Set(expand(options.ignore, '--ignore') ?? [])
  const enabled = new Set<string>()
  const severity = new Map<string, Severity>()
  for (const r of RULES) {
    const level = config.rules?.[r.id]
    if (level === 'off') continue
    if (only && !only.includes(r.id)) continue
    if (ignored.has(r.id)) continue
    enabled.add(r.id)
    if (level) severity.set(r.id, level)
  }
  return { enabled, severity }
}

function chooseRoot(paths: readonly string[], explicit: string | undefined): string {
  if (explicit) return path.resolve(explicit)
  const cwd = process.cwd()
  const outside = paths.map((p) => path.resolve(cwd, p)).find((abs) => path.relative(cwd, abs).startsWith('..') || path.isAbsolute(path.relative(cwd, abs)))
  if (!outside) return cwd
  try {
    return fs.statSync(outside).isDirectory() ? outside : path.dirname(outside)
  } catch {
    return cwd
  }
}

const SEVERITY_WEIGHT: Readonly<Record<Severity, number>> = { error: 5, warning: 2, info: 0.5 }
const CONFIDENCE_WEIGHT: Readonly<Record<Confidence, number>> = { certain: 1, likely: 0.7, review: 0.4 }

/** 0–100 from the weighted number of findings per scanned file. A density indicator and nothing more. */
export function heuristicScore(findings: readonly Finding[], filesScanned: number): number {
  if (filesScanned === 0) return 100
  let penalty = 0
  for (const f of findings) penalty += SEVERITY_WEIGHT[f.severity] * CONFIDENCE_WEIGHT[f.confidence]
  return Math.round(100 * Math.exp(-penalty / filesScanned / 4))
}

/**
 * Audits files or directories for Arabic and RTL defects. Static analysis only: no code is run, nothing is
 * written, no network is used.
 *
 * @example
 * const { findings } = audit('.')
 */
export function audit(paths: string | readonly string[] = '.', options: AuditOptions = {}): AuditResult {
  const started = performance.now()
  const pathList = typeof paths === 'string' ? [paths] : [...paths]
  if (pathList.length === 0) pathList.push('.')
  const root = chooseRoot(pathList, options.root)
  const config = loadConfig(root, options.config)
  const { enabled, severity: severityOverride } = selectRules(options, config)
  const thresholds: Thresholds = {
    minLineHeight: config.thresholds?.minLineHeight ?? DEFAULT_THRESHOLDS.minLineHeight,
    maxFileBytes: config.thresholds?.maxFileBytes ?? DEFAULT_THRESHOLDS.maxFileBytes,
  }
  const arabicFonts = new Set((config.arabicFonts ?? []).map((f) => f.toLowerCase()))
  const tsr = resolveTypeScript(root, options.jsMode ?? 'auto')
  const jsMode: JsMode = tsr.ts ? 'typescript-ast' : 'regex-fallback'
  const tailwindMajor = detectTailwindMajor(root)

  // ── files ──
  const skipped: { file: string; reason: string }[] = []
  let files: SourceFile[]
  const memory = options.files
  if (memory) {
    files = []
    for (const rel of Object.keys(memory).sort()) {
      const kind = kindOf(rel)
      if (kind) files.push({ abs: path.resolve(root, rel), rel: toPosix(rel), ext: path.extname(rel).toLowerCase(), kind })
    }
  } else {
    const collected = collectFiles({
      root,
      paths: pathList.map((p) => path.resolve(options.root ? root : process.cwd(), p)),
      include: (config.include ?? []).map(globToRegExp),
      exclude: [...(config.exclude ?? []), ...(options.exclude ?? [])].map(globToRegExp),
      includeTests: options.includeTests ?? config.includeTests ?? false,
    })
    if (collected.missing.length) {
      const p = collected.missing[0] as string
      throw new AuditError(
        'HZA-E003',
        { en: `Path not found: ${p}`, ar: `المسار غير موجود: ${p}` },
        { en: 'Pass an existing file or directory; with no path the current directory is audited.', ar: 'مرّر ملفًا أو مجلدًا موجودًا؛ بلا مسار يُفحص المجلد الحالي.' },
      )
    }
    files = collected.files
    skipped.push(...collected.skipped)
  }

  // ── baseline ──
  let baselineSet: Set<string> | null = null
  if (options.baseline !== false) {
    const configured = options.baseline ?? config.baseline
    const file = configured ? path.resolve(root, configured) : path.join(root, BASELINE_FILE)
    if (fs.existsSync(file)) baselineSet = loadBaseline(file)
    else if (options.baseline) {
      throw new AuditError(
        'HZA-E006',
        { en: `Baseline file not found: ${file}`, ar: `ملف خط الأساس غير موجود: ${file}` },
        { en: 'Create it with: hayzo-audit --update-baseline', ar: 'أنشئه بالأمر: hayzo-audit --update-baseline' },
      )
    }
  }

  // ── analyse ──
  const fresh: Finding[] = []
  const baselined: Finding[] = []
  let suppressed = 0
  let suppressedWithoutReason = 0
  const byKind = { css: 0, js: 0, markup: 0 }

  for (const file of files) {
    let text: string
    if (memory) text = memory[file.rel] ?? memory[Object.keys(memory).find((k) => toPosix(k) === file.rel) ?? ''] ?? ''
    else {
      try {
        const stat = fs.statSync(file.abs)
        if (stat.size > thresholds.maxFileBytes) {
          skipped.push({ file: file.rel, reason: `larger than ${thresholds.maxFileBytes} bytes` })
          continue
        }
        text = fs.readFileSync(file.abs, 'utf8')
      } catch (e) {
        skipped.push({ file: file.rel, reason: `unreadable (${(e as NodeJS.ErrnoException).code ?? 'error'})` })
        continue
      }
    }
    if (text.includes('\u0000')) {
      skipped.push({ file: file.rel, reason: 'binary content' })
      continue
    }
    if (text.charCodeAt(0) === 0xfeff) text = ' ' + text.slice(1)
    byKind[file.kind]++

    const raw: RawFinding[] = []
    const ctx: FileContext = {
      file: file.rel,
      text,
      thresholds,
      arabicFonts,
      tailwindMajor,
      enabled: (id) => enabled.has(id),
      report: (f) => {
        if (enabled.has(f.ruleId)) raw.push(f)
      },
    }
    const analyzeScript = (source: string, fileName: string, baseOffset: number): void => {
      if (tsr.ts) {
        try {
          analyzeJsWithAst(tsr.ts, ctx, source, fileName, baseOffset)
          return
        } catch {
          // A syntax tree the compiler API could not build: fall through to the regex front end for this file.
        }
      }
      analyzeJsWithRegex(ctx, source, baseOffset)
    }
    try {
      if (file.kind === 'css') {
        analyzeCss(ctx, text, { lineComments: file.ext === '.scss' || file.ext === '.less', allowFix: true })
      } else if (file.kind === 'js') {
        analyzeScript(text, file.rel, 0)
      } else {
        analyzeMarkup(ctx, text, analyzeScript)
      }
      analyzeHygiene(ctx, text)
    } catch (e) {
      skipped.push({ file: file.rel, reason: `analyser error: ${(e as Error).message}` })
      continue
    }
    if (raw.length === 0) continue

    // ── raw → findings ──
    const lines = new LineIndex(text)
    const suppressions = parseSuppressions(text)
    raw.sort((a, b) => a.start - b.start || (a.ruleId < b.ruleId ? -1 : a.ruleId > b.ruleId ? 1 : 0))
    const seen = new Set<string>()
    const occurrence = new Map<string, number>()
    for (const r of raw) {
      const start = lines.position(r.start)
      const end = lines.position(Math.max(r.start, r.end))
      // One finding per rule and position; scroll arithmetic is reported once per line.
      const key = r.ruleId === 'HZ-DIR-004' ? `${r.ruleId}:${start.line}` : `${r.ruleId}:${r.start}`
      if (seen.has(key)) continue
      seen.add(key)
      const sup = suppressions.check(r.ruleId, start.line)
      if (sup.suppressed) {
        suppressed++
        if (!sup.hasReason) suppressedWithoutReason++
        continue
      }
      const rule = getRule(r.ruleId)
      const lineText = lines.lineText(start.line)
      const normalised = lineText.trim().replace(/\s+/g, ' ')
      const occKey = `${r.ruleId}\u0000${normalised}`
      const n = occurrence.get(occKey) ?? 0
      occurrence.set(occKey, n + 1)
      const fingerprint = hash16(`${r.ruleId}\u0000${file.rel}\u0000${normalised}\u0000${n}`)
      const isBaselined = baselineSet?.has(fingerprint) ?? false
      const finding: Finding = {
        ruleId: r.ruleId,
        severity: severityOverride.get(r.ruleId) ?? r.severity ?? rule.severity,
        confidence: r.confidence ?? rule.confidence,
        file: file.rel,
        line: start.line,
        column: start.column,
        endLine: end.line,
        endColumn: end.column,
        message: rule.title,
        match: neutraliseBidi(truncateForDisplay(r.match ?? text.slice(r.start, r.end), 160)),
        ...(r.suggestion !== undefined ? { suggestion: r.suggestion } : {}),
        ...(r.note !== undefined ? { note: r.note } : {}),
        snippet: neutraliseBidi(truncateForDisplay(lineText, 240)),
        ...(r.fix !== undefined && rule.fixable ? { fix: r.fix } : {}),
        fingerprint,
        baselined: isBaselined,
      }
      if (isBaselined) baselined.push(finding)
      else fresh.push(finding)
    }
  }

  // ── summary ──
  const bySeverity: Record<Severity, number> = { error: 0, warning: 0, info: 0 }
  const byConfidence: Record<Confidence, number> = { certain: 0, likely: 0, review: 0 }
  const byRule: Record<string, number> = {}
  const filesWith = new Set<string>()
  let fixable = 0
  for (const f of fresh) {
    bySeverity[f.severity]++
    byConfidence[f.confidence]++
    byRule[f.ruleId] = (byRule[f.ruleId] ?? 0) + 1
    filesWith.add(f.file)
    if (f.fix) fixable++
  }
  const filesScanned = byKind.css + byKind.js + byKind.markup
  const summary: AuditSummary = {
    filesScanned,
    filesWithFindings: filesWith.size,
    filesByKind: byKind,
    total: fresh.length,
    bySeverity,
    byConfidence,
    byRule,
    fixable,
    suppressed,
    suppressedWithoutReason,
    baselined: baselined.length,
    heuristicScore: heuristicScore(fresh, filesScanned),
    durationMs: Math.round(performance.now() - started),
  }
  return {
    findings: fresh,
    baselined,
    summary,
    root,
    js: { mode: jsMode, typescriptVersion: tsr.version, resolvedFrom: tsr.from },
    skipped,
    tailwindMajor,
  }
}
