// Command line: `hayzo-audit [paths…] [options]`.
// Exit codes: 0 clean (nothing at or above --fail-on), 1 findings at or above --fail-on, 2 usage error.
import fs from 'node:fs'
import path from 'node:path'
import { audit } from './audit.ts'
import { writeBaseline } from './baseline.ts'
import { BASELINE_FILE, loadConfig } from './config.ts'
import { renderRuleExplanation, renderRulesMarkdown, renderRulesText } from './docs.ts'
import { AuditError, isAuditError } from './errors.ts'
import { fix } from './fix.ts'
import { formatJson } from './report/json.ts'
import { formatSarif } from './report/sarif.ts'
import { formatText } from './report/terminal.ts'
import { hasRule, SEVERITY_RANK } from './rules.ts'
import { LRI, PDI, RLI } from './text.ts'
import type { AuditOptions, JsModeOption, Lang, Severity } from './types.ts'
import { VERSION } from './version.ts'

export interface CliIo {
  stdout: (text: string) => void
  stderr: (text: string) => void
  /** Whether stdout is a terminal (enables colour). */
  isTTY?: boolean
  env?: Readonly<Record<string, string | undefined>>
}

const HELP_EN = `hayzo-audit ${VERSION} — finds the Arabic and RTL defects left after "RTL support".
Static analysis only. Read-only unless --fix, --update-baseline or --output is given. No network.

Usage
  hayzo-audit [paths…] [options]        (no path: the current directory)

Output
  --lang ar|en            report language (default: en, or ar when LANG starts with ar)
  --format text|json|sarif
  --output <file>         write the report to a file instead of stdout
  --max-per-rule <n>      findings listed per rule in the text report (default 5, 0 = all)
  --quiet                 summary only
  --no-color

Selection
  --rule <id[,id]>        only these rules; an area works too (HZ-CSS, TW)
  --ignore <id[,id]>      skip these rules
  --exclude <glob[,glob]> skip matching files
  --include-tests         also scan test, story and mock files
  --js-mode auto|ast|regex  auto: TypeScript syntax trees when typescript is installed, else regex fallback
  --config <file>         default: hayzo-audit.config.json when present
  --root <dir>            directory that paths, .gitignore, config and baseline are resolved from

CI
  --fail-on error|warning|info|never   exit 1 at or above this severity (default: warning)
  --baseline <file>       known findings that must not fail (default: hayzo-audit-baseline.json when present)
  --no-baseline
  --update-baseline       record the current findings as the baseline, then exit 0

Fixing
  --fix                   apply the mechanical CSS physical → logical rewrites (style sheets only, never JS)
  --dry-run               with --fix: print the diff, write nothing

Rules
  --list-rules            one line per rule (add --format md for the full reference)
  --explain <id>          why a rule exists and how to fix it

Inline suppression (any comment syntax):
  hayzo-audit-disable-next-line HZ-CSS-001 -- reason

A clean report does not mean a correct Arabic experience.
`

const HELP_AR = [
  `${LRI}hayzo-audit ${VERSION}${PDI} — يكشف مشكلات العربية و RTL الباقية بعد «دعم RTL».`,
  'تحليل ساكن فقط. قراءة فقط ما لم تُستخدم الخيارات التي تكتب ملفات. بلا اتصال بالشبكة.',
  '',
  'الاستخدام',
  `${LRI}  hayzo-audit [paths…] [options]${PDI}`,
  '',
  'الخيارات',
  `${LRI}  --lang ar|en${PDI}  لغة التقرير`,
  `${LRI}  --format text|json|sarif${PDI}  صيغة التقرير`,
  `${LRI}  --output <file>${PDI}  كتابة التقرير في ملف`,
  `${LRI}  --max-per-rule <n>${PDI}  عدد النتائج المعروضة لكل قاعدة (الافتراضي 5، و0 للكل)`,
  `${LRI}  --quiet${PDI}  الملخص فقط`,
  `${LRI}  --rule <id[,id]>${PDI}  هذه القواعد فقط (أو مجال كامل مثل ${LRI}HZ-CSS${PDI})`,
  `${LRI}  --ignore <id[,id]>${PDI}  تجاهل هذه القواعد`,
  `${LRI}  --exclude <glob[,glob]>${PDI}  تخطي الملفات المطابقة`,
  `${LRI}  --include-tests${PDI}  فحص ملفات الاختبار والقصص أيضًا`,
  `${LRI}  --js-mode auto|ast|regex${PDI}  طريقة تحليل JavaScript`,
  `${LRI}  --config <file>${PDI}  ملف الإعداد`,
  `${LRI}  --root <dir>${PDI}  المجلد الجذر`,
  `${LRI}  --fail-on error|warning|info|never${PDI}  الخروج بالرمز 1 عند هذه الشدة فأعلى (الافتراضي ${LRI}warning${PDI})`,
  `${LRI}  --baseline <file>${PDI}  نتائج معروفة لا تُفشل الفحص`,
  `${LRI}  --no-baseline${PDI}  تجاهل خط الأساس`,
  `${LRI}  --update-baseline${PDI}  تسجيل النتائج الحالية كخط أساس`,
  `${LRI}  --fix${PDI}  تطبيق تعديلات CSS الآلية فقط (ملفات الأنماط، لا JavaScript أبدًا)`,
  `${LRI}  --dry-run${PDI}  مع ${LRI}--fix${PDI}: عرض الفروق دون كتابة`,
  `${LRI}  --list-rules${PDI}  سطر لكل قاعدة`,
  `${LRI}  --explain <id>${PDI}  شرح قاعدة وطريقة إصلاحها`,
  '',
  'رموز الخروج: 0 لا نتائج عند الشدة المطلوبة، 1 توجد نتائج، 2 خطأ في الاستخدام.',
  'تقرير نظيف لا يعني تجربة عربية صحيحة.',
  '',
]
  .map((line) => (line === '' ? '' : RLI + line + PDI))
  .join('\n')

interface Parsed {
  paths: string[]
  lang?: Lang
  format: 'text' | 'json' | 'sarif' | 'md'
  output?: string
  maxPerRule?: number
  quiet: boolean
  color?: boolean
  rules: string[]
  ignore: string[]
  exclude: string[]
  includeTests: boolean
  jsMode?: JsModeOption
  config?: string
  root?: string
  failOn?: Severity | 'never'
  baseline?: string | false
  updateBaseline: boolean
  fix: boolean
  dryRun: boolean
  listRules: boolean
  explain?: string
  help: boolean
  version: boolean
}

function usage(code: 'HZA-E001' | 'HZA-E002' | 'HZA-E005' | 'HZA-E007', en: string, ar: string, fixEn: string, fixAr: string): AuditError {
  return new AuditError(code, { en, ar }, { en: fixEn, ar: fixAr })
}

const VALUE_OPTIONS = new Set([
  '--lang', '--format', '--output', '--max-per-rule', '--rule', '--ignore', '--exclude', '--js-mode', '--config', '--root',
  '--fail-on', '--baseline', '--explain',
])

function parseArgs(argv: readonly string[]): Parsed {
  const p: Parsed = {
    paths: [], format: 'text', quiet: false, rules: [], ignore: [], exclude: [], includeTests: false,
    updateBaseline: false, fix: false, dryRun: false, listRules: false, help: false, version: false,
  }
  const oneOf = <T extends string>(flag: string, value: string, allowed: readonly T[]): T => {
    if (!(allowed as readonly string[]).includes(value)) {
      throw usage('HZA-E002', `Option ${flag} does not accept "${value}".`, `الخيار ${flag} لا يقبل القيمة "${value}".`, `Use one of: ${allowed.join(', ')}.`, `استخدم إحدى القيم: ${allowed.join('، ')}.`)
    }
    return value as T
  }
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i] as string
    let inline: string | undefined
    if (a.startsWith('--') && a.includes('=')) {
      inline = a.slice(a.indexOf('=') + 1)
      a = a.slice(0, a.indexOf('='))
    }
    if (!a.startsWith('-') || a === '-') {
      p.paths.push(a)
      continue
    }
    let value = ''
    if (VALUE_OPTIONS.has(a)) {
      const next = inline ?? argv[i + 1]
      if (next === undefined || (inline === undefined && next.startsWith('--'))) {
        throw usage('HZA-E002', `Option ${a} needs a value.`, `الخيار ${a} يحتاج قيمة.`, `Example: ${a} ${a === '--lang' ? 'ar' : a === '--format' ? 'sarif' : '<value>'}. See hayzo-audit --help.`, `مثال: ${a} ${a === '--lang' ? 'ar' : a === '--format' ? 'sarif' : '<value>'}. راجع hayzo-audit --help.`)
      }
      value = next
      if (inline === undefined) i++
    }
    switch (a) {
      case '-h':
      case '--help': p.help = true; break
      case '-v':
      case '--version': p.version = true; break
      case '--lang': p.lang = oneOf(a, value, ['ar', 'en'] as const); break
      case '--format': p.format = oneOf(a, value, ['text', 'json', 'sarif', 'md'] as const); break
      case '--output': p.output = value; break
      case '--max-per-rule': {
        const n = Number(value)
        if (!Number.isInteger(n) || n < 0) {
          throw usage('HZA-E002', `Option --max-per-rule does not accept "${value}".`, `الخيار \u200E--max-per-rule لا يقبل القيمة "${value}".`, 'Use a whole number; 0 lists everything.', 'استخدم عددًا صحيحًا؛ 0 يعرض الكل.')
        }
        p.maxPerRule = n
        break
      }
      case '--quiet': p.quiet = true; break
      case '--no-color': p.color = false; break
      case '--color': p.color = true; break
      case '--rule': p.rules.push(...value.split(',').filter(Boolean)); break
      case '--ignore': p.ignore.push(...value.split(',').filter(Boolean)); break
      case '--exclude': p.exclude.push(...value.split(',').filter(Boolean)); break
      case '--include-tests': p.includeTests = true; break
      case '--js-mode': p.jsMode = oneOf(a, value, ['auto', 'ast', 'regex'] as const); break
      case '--config': p.config = value; break
      case '--root': p.root = value; break
      case '--fail-on': p.failOn = oneOf(a, value, ['error', 'warning', 'info', 'never'] as const); break
      case '--baseline': p.baseline = value; break
      case '--no-baseline': p.baseline = false; break
      case '--update-baseline': p.updateBaseline = true; break
      case '--fix': p.fix = true; break
      case '--dry-run': p.dryRun = true; break
      case '--list-rules': p.listRules = true; break
      case '--explain': p.explain = value; break
      default:
        throw usage('HZA-E001', `Unknown option ${a}.`, `خيار غير معروف ${a}.`, 'Run hayzo-audit --help to see every option.', 'شغّل hayzo-audit --help لعرض كل الخيارات.')
    }
  }
  if (p.dryRun && !p.fix) {
    throw usage('HZA-E007', '--dry-run only has a meaning together with --fix.', 'الخيار \u200E--dry-run له معنى مع \u200E--fix فقط.', 'Add --fix, or drop --dry-run: the audit itself never writes.', 'أضف \u200E--fix، أو احذف \u200E--dry-run: الفحص نفسه لا يكتب شيئًا.')
  }
  if (p.fix && p.updateBaseline) {
    throw usage('HZA-E007', '--fix and --update-baseline cannot be combined.', 'لا يمكن الجمع بين \u200E--fix و \u200E--update-baseline.', 'Run --fix first, review the diff, then run --update-baseline.', 'شغّل \u200E--fix أولًا وراجع الفروق، ثم شغّل \u200E--update-baseline.')
  }
  if (p.format === 'md' && !p.listRules) {
    throw usage('HZA-E007', '--format md is only available with --list-rules.', 'الصيغة md متاحة مع \u200E--list-rules فقط.', 'Use --format text, json or sarif for a report.', 'استخدم text أو json أو sarif للتقرير.')
  }
  return p
}

function printError(e: AuditError, lang: Lang, io: CliIo): void {
  if (lang === 'ar') {
    io.stderr(`${RLI}${LRI}hayzo-audit: ${e.code}${PDI} ${e.messages.ar}${PDI}\n${RLI}الحل: ${e.fix.ar}${PDI}\n`)
  } else {
    io.stderr(`hayzo-audit: ${e.code} ${e.messages.en}\nFix: ${e.fix.en}\n`)
  }
}

const defaultIo: CliIo = {
  stdout: (s) => void process.stdout.write(s),
  stderr: (s) => void process.stderr.write(s),
  isTTY: Boolean(process.stdout.isTTY),
  env: process.env,
}

/** Runs the CLI and returns the exit code. Never calls `process.exit`. */
export function main(argv: readonly string[], io: CliIo = defaultIo): number {
  const env = io.env ?? {}
  const envLang: Lang = /^ar(?:[_.@-]|$)/i.test(env.LC_ALL || env.LC_MESSAGES || env.LANG || '') ? 'ar' : 'en'
  // The language for error messages is needed before parsing succeeds.
  const langFlag = argv.findIndex((a) => a === '--lang' || a.startsWith('--lang='))
  const rawLang = langFlag === -1 ? undefined : (argv[langFlag] as string).includes('=') ? (argv[langFlag] as string).split('=')[1] : argv[langFlag + 1]
  let lang: Lang = rawLang === 'ar' || rawLang === 'en' ? rawLang : envLang

  try {
    const p = parseArgs(argv)
    if (p.help) {
      io.stdout(lang === 'ar' ? HELP_AR : HELP_EN)
      return 0
    }
    if (p.version) {
      io.stdout(VERSION + '\n')
      return 0
    }
    if (p.listRules) {
      io.stdout(p.format === 'md' ? renderRulesMarkdown(lang) : renderRulesText(lang))
      return 0
    }
    if (p.explain !== undefined) {
      const id = p.explain.toUpperCase()
      if (!hasRule(id)) {
        throw usage('HZA-E005', `Unknown rule "${p.explain}".`, `قاعدة غير معروفة "${p.explain}".`, 'Run hayzo-audit --list-rules to see every rule id.', 'شغّل hayzo-audit --list-rules لعرض كل المعرّفات.')
      }
      io.stdout(renderRuleExplanation(id, lang))
      return 0
    }

    const options: AuditOptions = {
      ...(p.root !== undefined ? { root: p.root } : {}),
      ...(p.rules.length ? { rules: p.rules } : {}),
      ...(p.ignore.length ? { ignore: p.ignore } : {}),
      ...(p.exclude.length ? { exclude: p.exclude } : {}),
      ...(p.config !== undefined ? { config: p.config } : {}),
      ...(p.baseline !== undefined ? { baseline: p.baseline } : {}),
      ...(p.jsMode !== undefined ? { jsMode: p.jsMode } : {}),
      ...(p.includeTests ? { includeTests: true } : {}),
    }
    const paths = p.paths.length ? p.paths : ['.']

    if (p.updateBaseline) {
      const result = audit(paths, { ...options, baseline: false })
      const config = loadConfig(result.root, options.config)
      const target = path.resolve(result.root, typeof p.baseline === 'string' ? p.baseline : (config.baseline ?? BASELINE_FILE))
      const n = writeBaseline(target, result.findings)
      io.stdout(
        lang === 'ar'
          ? `${RLI}سُجّل خط الأساس في ${LRI}${target}${PDI} — عدد النتائج المسجلة: ${LRI}${n}${PDI}. الفحوص القادمة تفشل عند النتائج الجديدة فقط.${PDI}\n`
          : `Baseline written to ${target} — findings recorded: ${n}. Later runs fail on new findings only.\n`,
      )
      return 0
    }

    if (p.fix) {
      const fixed = fix(paths, { ...options, dryRun: p.dryRun })
      if (p.dryRun) {
        io.stdout(fixed.diff)
        io.stdout(
          lang === 'ar'
            ? `${RLI}معاينة فقط، لم يُكتب شيء — تعديلات: ${LRI}${fixed.totalEdits}${PDI}، ملفات: ${LRI}${fixed.files.length}${PDI}.${PDI}\n`
            : `Dry run, nothing was written — rewrites: ${fixed.totalEdits}, files: ${fixed.files.length}.\n`,
        )
        return 0
      }
      io.stderr(
        lang === 'ar'
          ? `${RLI}طُبّقت تعديلات CSS الآلية — تعديلات: ${LRI}${fixed.totalEdits}${PDI}، ملفات: ${LRI}${fixed.files.length}${PDI}. راجع الفروق قبل الاعتماد.${PDI}\n`
          : `Applied the mechanical CSS rewrites — rewrites: ${fixed.totalEdits}, files: ${fixed.files.length}. Review the diff before committing.\n`,
      )
    }

    const result = audit(paths, options)
    const config = loadConfig(result.root, options.config)
    if (p.lang === undefined && config.lang) lang = config.lang
    const failOn = p.failOn ?? config.failOn ?? 'warning'

    let report: string
    if (p.format === 'json') report = formatJson(result)
    else if (p.format === 'sarif') report = formatSarif(result, { lang })
    else {
      const color = p.color ?? (io.isTTY === true && !env.NO_COLOR && p.output === undefined)
      report = formatText(result, { lang, color, quiet: p.quiet, ...(p.maxPerRule !== undefined ? { maxPerRule: p.maxPerRule } : {}) })
    }
    if (p.output !== undefined) {
      const target = path.resolve(p.output)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, report)
    } else io.stdout(report)

    if (failOn === 'never') return 0
    const threshold = SEVERITY_RANK[failOn]
    return result.findings.some((f) => SEVERITY_RANK[f.severity] >= threshold) ? 1 : 0
  } catch (e) {
    if (isAuditError(e)) {
      printError(e, lang, io)
      return 2
    }
    throw e
  }
}
