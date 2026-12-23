// The human report, in English or Arabic. In Arabic every sentence is wrapped in a right-to-left isolate and every
// path, id and code fragment in a left-to-right isolate, so the report cannot be reordered by what it quotes.
import { getRule, SEVERITY_RANK } from '../rules.ts'
import { LRI, neutraliseBidi, PDI, RLI } from '../text.ts'
import type { AuditResult, Confidence, Finding, Lang, Severity } from '../types.ts'
import { VERSION } from '../version.ts'

export interface TextReportOptions {
  lang?: Lang
  color?: boolean
  /** Findings shown per rule; 0 shows all. Default 5. */
  maxPerRule?: number
  /** Only the summary. */
  quiet?: boolean
}

const SEVERITY_LABEL: Readonly<Record<Lang, Record<Severity, string>>> = {
  en: { error: 'error', warning: 'warning', info: 'info' },
  ar: { error: 'خطأ', warning: 'تحذير', info: 'ملاحظة' },
}
const CONFIDENCE_LABEL: Readonly<Record<Lang, Record<Confidence, string>>> = {
  en: { certain: 'certain', likely: 'likely', review: 'needs review' },
  ar: { certain: 'مؤكد', likely: 'مرجّح', review: 'يحتاج مراجعة' },
}

const T = {
  en: {
    title: 'static Arabic/RTL audit (read-only)',
    root: 'root',
    files: 'files scanned',
    js: 'JavaScript analysis',
    ast: (v: string, from: string) => `TypeScript syntax trees (typescript ${v}, from the ${from})`,
    regex: 'regex fallback (the TypeScript compiler API was not used; less precise)',
    project: 'project',
    tool: 'tool',
    why: 'Why',
    fix: 'Fix',
    fixable: 'fixable with --fix',
    more: (n: number) => `… not shown: ${n} (use --max-per-rule 0 to list all)`,
    summary: 'Summary',
    none: 'No findings.',
    counts: (e: number, w: number, i: number) => `errors: ${e}, warnings: ${w}, info: ${i}`,
    conf: (c: number, l: number, r: number) => `certain: ${c}, likely: ${l}, needs review: ${r}`,
    inFiles: (a: number, b: number) => `files with findings: ${a} of ${b}`,
    fixCount: 'Mechanical CSS rewrites available (--fix)',
    suppressed: 'Suppressed inline',
    noReason: 'without a reason',
    baselined: 'In the baseline (not failing)',
    skipped: 'Files skipped',
    score: 'Heuristic score',
    scoreNote: 'a density of findings per file, not a measure of Arabic quality.',
    disclaimer:
      'A clean report does not mean a correct Arabic experience: static analysis cannot see rendering, wording, fonts on a device, a screen reader or an input method.',
    tailwind: 'Tailwind',
  },
  ar: {
    title: 'فحص ساكن لمشكلات العربية و RTL (قراءة فقط)',
    root: 'الجذر',
    files: 'الملفات المفحوصة',
    js: 'تحليل JavaScript',
    ast: (v: string, from: string) => `أشجار صياغة TypeScript (typescript ${v} من ${from})`,
    regex: 'تعابير نمطية بديلة (لم تُستخدم واجهة مترجم TypeScript؛ دقة أقل)',
    project: 'المشروع',
    tool: 'الأداة',
    why: 'السبب',
    fix: 'الحل',
    fixable: 'يُصلَّح بـ \u200E--fix',
    more: (n: number) => `… غير معروضة: ${n} (استخدم \u200E--max-per-rule 0\u200E لعرض الكل)`,
    summary: 'الملخص',
    none: 'لا توجد نتائج.',
    counts: (e: number, w: number, i: number) => `أخطاء: ${e}، تحذيرات: ${w}، ملاحظات: ${i}`,
    conf: (c: number, l: number, r: number) => `مؤكد: ${c}، مرجّح: ${l}، يحتاج مراجعة: ${r}`,
    inFiles: (a: number, b: number) => `ملفات بها نتائج: ${a} من ${b}`,
    fixCount: 'تعديلات CSS آلية متاحة (\u200E--fix)',
    suppressed: 'مُسكَتة بتعليق',
    noReason: 'بلا سبب مكتوب',
    baselined: 'ضمن خط الأساس (لا تُفشل الفحص)',
    skipped: 'ملفات تم تخطيها',
    score: 'مؤشر تقديري',
    scoreNote: 'كثافة النتائج لكل ملف، وليس مقياسًا لجودة العربية.',
    disclaimer:
      'تقرير نظيف لا يعني تجربة عربية صحيحة: التحليل الساكن لا يرى العرض الفعلي ولا الصياغة ولا الخط على الجهاز ولا قارئ الشاشة ولا طريقة الإدخال.',
    tailwind: 'Tailwind',
  },
} as const

/** Display column for a 1-based source column in a snippet whose bidi controls were replaced by `<U+XXXX>`. */
function displayColumn(snippet: string, column: number): number {
  let i = 0
  for (let col = 1; col < column && i < snippet.length; col++) {
    i += /^<U\+[0-9A-F]{4}>/.test(snippet.slice(i, i + 8)) ? 8 : 1
  }
  return i
}

export function formatText(result: AuditResult, options: TextReportOptions = {}): string {
  const lang: Lang = options.lang ?? 'en'
  const t = T[lang]
  const ar = lang === 'ar'
  const maxPerRule = options.maxPerRule ?? 5
  const paint = (code: string, s: string): string => (options.color ? `\u001b[${code}m${s}\u001b[0m` : s)
  const bold = (s: string): string => paint('1', s)
  const dim = (s: string): string => paint('2', s)
  const sevColor: Record<Severity, string> = { error: '31', warning: '33', info: '36' }
  /** Left-to-right material inside a sentence. */
  const ltr = (s: string): string => (ar ? LRI + s + PDI : s)
  /** A whole line of prose. */
  const prose = (s: string): string => (ar ? RLI + s + PDI : s)
  /** A line that is code or a path: always left to right. */
  const code = (s: string): string => (ar ? LRI + s + PDI : s)

  const out: string[] = []
  const s = result.summary
  out.push(prose(`${ltr(`hayzo-audit ${VERSION}`)} — ${t.title}`))
  // Paths come from the file system: a name can hold direction characters as well as any source line can.
  out.push(prose(`${t.root}: ${ltr(neutraliseBidi(result.root))}`))
  out.push(prose(`${t.files}: ${ltr(String(s.filesScanned))} ${ltr(`(css ${s.filesByKind.css}, js/ts ${s.filesByKind.js}, markup ${s.filesByKind.markup})`)}`))
  out.push(
    prose(
      `${t.js}: ` +
        (result.js.mode === 'typescript-ast'
          ? t.ast(result.js.typescriptVersion ?? '?', result.js.resolvedFrom === 'project' ? t.project : t.tool)
          : t.regex),
    ),
  )
  if (result.tailwindMajor !== null) out.push(prose(`${t.tailwind}: ${ltr(`v${result.tailwindMajor}`)}`))
  out.push('')

  if (!options.quiet) {
    const groups = new Map<string, Finding[]>()
    for (const f of result.findings) {
      const g = groups.get(f.ruleId) ?? []
      g.push(f)
      groups.set(f.ruleId, g)
    }
    const order = [...groups.keys()].sort((a, b) => {
      const ra = getRule(a)
      const rb = getRule(b)
      return SEVERITY_RANK[rb.severity] - SEVERITY_RANK[ra.severity] || (a < b ? -1 : 1)
    })
    for (const id of order) {
      const rule = getRule(id)
      const list = groups.get(id) as Finding[]
      const tags = [
        paint(sevColor[rule.severity], SEVERITY_LABEL[lang][rule.severity]),
        CONFIDENCE_LABEL[lang][rule.confidence],
        ...(rule.fixable ? [t.fixable] : []),
      ].join(' · ')
      out.push(prose(`${bold(ltr(id))}  ${tags}  ${ltr(`×${list.length}`)}`))
      out.push(prose(`  ${bold(rule.title[lang])}`))
      out.push(prose(`  ${t.why}: ${rule.reason[lang]}`))
      out.push(prose(`  ${t.fix}: ${rule.fix[lang]}`))
      const shown = maxPerRule > 0 ? list.slice(0, maxPerRule) : list
      for (const f of shown) {
        out.push('')
        const where = `${neutraliseBidi(f.file)}:${f.line}:${f.column}`
        const what = f.suggestion ? `${f.match} → ${f.suggestion}` : f.match
        const marks: string[] = []
        if (f.severity !== rule.severity) marks.push(SEVERITY_LABEL[lang][f.severity])
        if (f.confidence !== rule.confidence) marks.push(CONFIDENCE_LABEL[lang][f.confidence])
        out.push(code(`  ${bold(where)}  ${what}`) + (marks.length ? prose(`  [${marks.join(' · ')}]`) : ''))
        if (f.note) out.push(prose(`    ${f.note[lang]}`))
        const gutter = String(f.line).padStart(5)
        out.push(code(`  ${dim(gutter + ' |')} ${f.snippet}`))
        // A windowed quote starts with `…` and at column `snippetStart` of the line.
        const lead = f.snippetStart !== undefined ? 1 : 0
        const shift = f.snippetStart !== undefined ? f.snippetStart - 1 : 0
        const quote = f.snippet.slice(lead)
        const col = lead + displayColumn(quote, f.column - shift)
        const width = f.endLine === f.line ? Math.max(1, lead + displayColumn(quote, f.endColumn - shift) - col) : Math.max(1, f.snippet.length - col)
        const pad = f.snippet.slice(0, col).replace(/[^\t]/g, ' ')
        out.push(code(`  ${dim('      |')} ${pad}${paint(sevColor[f.severity], '^'.repeat(Math.min(width, Math.max(1, f.snippet.length - col))))}`))
      }
      if (shown.length < list.length) out.push(prose(`  ${dim(t.more(list.length - shown.length))}`))
      out.push('')
    }
  }

  out.push(prose(bold(t.summary)))
  if (s.total === 0) out.push(prose(`  ${t.none}`))
  else {
    out.push(prose(`  ${t.counts(s.bySeverity.error, s.bySeverity.warning, s.bySeverity.info)} — ${t.conf(s.byConfidence.certain, s.byConfidence.likely, s.byConfidence.review)} — ${t.inFiles(s.filesWithFindings, s.filesScanned)}`))
  }
  if (s.fixable) out.push(prose(`  ${t.fixCount}: ${ltr(String(s.fixable))}`))
  if (s.suppressed) out.push(prose(`  ${t.suppressed}: ${ltr(String(s.suppressed))}` + (s.suppressedWithoutReason ? ` (${ltr(String(s.suppressedWithoutReason))} ${t.noReason})` : '')))
  if (s.baselined) out.push(prose(`  ${t.baselined}: ${ltr(String(s.baselined))}`))
  if (result.skipped.length) out.push(prose(`  ${t.skipped}: ${ltr(String(result.skipped.length))}`))
  out.push(prose(`  ${t.score}: ${ltr(`${s.heuristicScore}/100`)} — ${t.scoreNote}`))
  out.push(prose(`  ${t.disclaimer}`))
  return out.join('\n') + '\n'
}
