import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { formatText, main, RULES, toSarif, VERSION, type CliIo } from '../src/index.ts'
import { auditFixture, auditMemory, copyDir, fixture, PACKAGE_DIR, removeDir, tempProject, type CliRun } from './helpers.ts'

function run(args: string[], env: Record<string, string> = {}): CliRun {
  let out = ''
  let err = ''
  const io: CliIo = { stdout: (s) => (out += s), stderr: (s) => (err += s), isTTY: false, env }
  const code = main(args, io)
  return { code, out, err }
}

const temps: string[] = []
afterEach(() => {
  while (temps.length) removeDir(temps.pop() as string)
})

const LRI = '\u2066'
const RLI = '\u2067'
const PDI = '\u2069'

describe('command line', () => {
  test('AUD-02 `hayzo-audit` with no arguments audits the current directory: the real bin, in a child process', () => {
    const bin = path.join(PACKAGE_DIR, 'bin', 'hayzo-audit.mjs')
    const r = spawnSync(process.execPath, [bin], { cwd: fixture('next-layout'), encoding: 'utf8', env: { ...process.env, LANG: 'C', NO_COLOR: '1' } })
    expect(r.status).toBe(1)
    expect(r.stderr).toBe('')
    expect(r.stdout).toContain('HZ-DIR-003')
    expect(r.stdout).toContain('app/layout.tsx:11:5')
    expect(r.stdout).toContain('JavaScript analysis: TypeScript syntax trees')
    expect(r.stdout).toContain('Heuristic score:')
    expect(r.stdout).toContain('A clean report does not mean a correct Arabic experience')
    const version = execFileSync(process.execPath, [bin, '--version'], { encoding: 'utf8' })
    expect(version.trim()).toBe(VERSION)
  })

  test('AUD-53 exit codes: 0 clean, 1 at or above --fail-on, 0 below it, 2 on a usage error', () => {
    expect(run(['--root', fixture('logical-clean')]).code).toBe(0)
    expect(run(['--root', fixture('next-layout')]).code).toBe(1)
    // mui-form has warnings and info but no errors
    expect(run(['--root', fixture('mui-form'), '--fail-on', 'error']).code).toBe(0)
    expect(run(['--root', fixture('mui-form'), '--fail-on', 'warning']).code).toBe(1)
    expect(run(['--root', fixture('mui-form'), '--fail-on=never']).code).toBe(0)
    expect(run(['--root', fixture('mui-form'), '--rule', 'HZ-ICO-001', '--fail-on', 'warning']).code).toBe(0) // info only
    expect(run(['--root', fixture('mui-form'), '--rule', 'HZ-ICO-001', '--fail-on', 'info']).code).toBe(1)
    for (const bad of [['--nope'], ['--format', 'xml'], ['--lang'], ['--fail-on', 'maybe'], ['--dry-run'], ['--rule', 'HZ-XX-1'], ['missing-dir'], ['--max-per-rule', '-1'], ['--explain', 'HZ-NOPE-1'], ['--fix', '--update-baseline']]) {
      const r = run(['--root', fixture('logical-clean'), ...bad])
      expect(r.code, bad.join(' ')).toBe(2)
      expect(r.err, bad.join(' ')).toMatch(/^hayzo-audit: HZA-E00\d .+\nFix: .+\n$/)
      expect(r.out).toBe('')
    }
  })

  test('AUD-54 usage errors are explained in Arabic with --lang ar or an Arabic LANG, with the code kept left-to-right', () => {
    const a = run(['--nope', '--lang', 'ar'])
    expect(a.code).toBe(2)
    expect(a.err).toContain(`${LRI}hayzo-audit: HZA-E001${PDI}`)
    expect(a.err).toContain('خيار غير معروف')
    expect(a.err).toContain('الحل:')
    const b = run(['--nope'], { LANG: 'ar_EG.UTF-8' })
    expect(b.err).toContain('خيار غير معروف')
    expect(run(['--nope'], { LANG: 'en_US.UTF-8' }).err).toContain('Unknown option --nope')
  })

  test('AUD-55 the text report groups by rule with file:line:column, a code frame and a labelled heuristic score', () => {
    const r = run(['--root', fixture('antd-admin'), '--max-per-rule', '1'])
    expect(r.out).toContain('HZ-CSS-002  warning · certain · fixable with --fix  ×1')
    expect(r.out).toContain('  src/pages/orders.less:4:3  padding-left → padding-inline-start')
    expect(r.out).toContain('      4 |   padding-left: @gutter;')
    expect(r.out).toContain('        |   ^^^^^^^^^^^^')
    expect(r.out).toContain('… not shown: 1 (use --max-per-rule 0 to list all)')
    expect(r.out).toContain('Heuristic score:')
    expect(r.out).toContain('not a measure of Arabic quality')
    // orders.less declares `direction: rtl`: it already renders right to left, so none of it is offered to --fix.
    expect(r.out).not.toContain('Mechanical CSS rewrites available')
    expect(run(['--root', fixture('plain-css-site'), '--quiet']).out).toContain('Mechanical CSS rewrites available (--fix): 8')
    expect(r.out).not.toMatch(/\u001b\[/) // no colour when not a terminal
    const quiet = run(['--root', fixture('antd-admin'), '--quiet'])
    expect(quiet.out).not.toContain('orders.less:4:3')
    expect(quiet.out).toContain('Summary')
    const all = run(['--root', fixture('antd-admin'), '--max-per-rule', '0'])
    expect(all.out).not.toContain('not shown')
    const regex = run(['--root', fixture('antd-admin'), '--js-mode', 'regex', '--quiet'])
    expect(regex.out).toContain('JavaScript analysis: regex fallback')
    const colour = formatText(auditFixture('antd-admin'), { color: true })
    expect(colour).toMatch(/\u001b\[33mwarning\u001b\[0m/)
  })

  test('AUD-56 the Arabic report is bidi-safe: prose in RTL isolates, paths and code in LTR isolates, all balanced', () => {
    const r = run(['--root', fixture('antd-admin'), '--lang', 'ar', '--max-per-rule', '0'])
    expect(r.code).toBe(1)
    const lines = r.out.split('\n').filter((l) => l !== '')
    for (const line of lines) {
      // Every line is exactly one isolate (or two side by side), never bare text.
      expect(line.startsWith(RLI) || line.startsWith(LRI), line).toBe(true)
      expect(line.endsWith(PDI), line).toBe(true)
      let depth = 0
      for (const ch of line) {
        if (ch === LRI || ch === RLI) depth++
        if (ch === PDI) depth--
        expect(depth).toBeGreaterThanOrEqual(0)
      }
      expect(depth, line).toBe(0)
      expect(line).not.toMatch(/[\u202A-\u202E]/) // no embeddings or overrides, ever
    }
    // A path and a code frame are left-to-right isolates; a sentence is a right-to-left one that isolates its Latin parts.
    expect(lines).toContain(`${LRI}  src/pages/orders.less:4:3  padding-left → padding-inline-start${PDI}`)
    expect(lines).toContain(`${LRI}      4 |   padding-left: @gutter;${PDI}`)
    expect(lines.some((l) => l.startsWith(`${RLI}${LRI}HZ-CSS-002${PDI}  تحذير · مؤكد`))).toBe(true)
    expect(r.out).toContain('مؤشر تقديري')
    expect(r.out).toContain('تقرير نظيف لا يعني تجربة عربية صحيحة')
    expect(run(['--help', '--lang', 'ar']).out).toContain(`${LRI}  --fix${PDI}`)
  })

  test('AUD-57 bidi controls in the audited source can never reorder the report: they are printed as visible code points', () => {
    const result = auditMemory({ 'evil.ts': `const role = 'user\u202E \u2066// check\u2069 \u2066'\n` })
    for (const lang of ['ar', 'en'] as const) {
      const text = formatText(result, { lang, maxPerRule: 0 })
      expect(text).toContain("const role = 'user<U+202E> <U+2066>// check<U+2069> <U+2066>'")
      expect(text).not.toMatch(/\u202E/)
      if (lang === 'en') expect(text).not.toMatch(/[\u2066-\u2069]/)
    }
    // The underline covers the visible <U+202E> token that stands for source column 19.
    const frame = formatText(result, { lang: 'en' }).split('\n')
    const codeLine = frame.findIndex((l) => l.includes("const role = 'user<U+202E>"))
    expect(frame[codeLine + 1]).toBe(`        | ${' '.repeat(18)}${'^'.repeat(8)}`)
  })

  test('AUD-58 --format json is parseable, bilingual, and labels the score as a heuristic', () => {
    const r = run(['--root', fixture('next-layout'), '--format', 'json'])
    expect(r.code).toBe(1)
    const data = JSON.parse(r.out)
    expect(data.tool).toEqual({ name: '@hayzo/audit', version: VERSION })
    expect(data.js.mode).toBe('typescript-ast')
    expect(data.summary.total).toBe(data.findings.length)
    expect(data.summary.heuristicScoreNote).toContain('heuristic')
    expect(data.findings[0]).toMatchObject({ ruleId: 'HZ-CSS-016', file: 'app/globals.css', line: 4, baselined: false })
    expect(data.findings[0].message.ar).toBe('قائمة خطوط بلا خط يدعم العربية')
    expect(data.findings[0].message.en).toBe('Font stack without an Arabic-capable family')
    expect(Object.keys(data.rules)).toContain('HZ-DIR-003')
    expect(data.rules['HZ-DIR-003'].reason.ar.length).toBeGreaterThan(20)
  })

  test('AUD-59 --format sarif produces a SARIF 2.1.0 log with the required properties, valid indexes and 1-based regions', () => {
    const result = auditFixture('plain-css-site')
    const log = toSarif(result) as any
    expect(log.version).toBe('2.1.0')
    expect(log.$schema).toContain('sarif-2.1.0')
    expect(log.runs).toHaveLength(1)
    const run0 = log.runs[0]
    expect(run0.tool.driver.name).toBe('@hayzo/audit')
    expect(run0.tool.driver.rules).toHaveLength(RULES.length)
    expect(run0.columnKind).toBe('utf16CodeUnits')
    expect(run0.originalUriBaseIds['%SRCROOT%'].uri).toMatch(/^file:\/\/\/.*\/$/)
    for (const rule of run0.tool.driver.rules) {
      expect(rule.id).toMatch(/^HZ-[A-Z]+-\d{3}$/)
      expect(typeof rule.shortDescription.text).toBe('string')
      expect(typeof rule.fullDescription.text).toBe('string')
      expect(typeof rule.help.text).toBe('string')
      expect(['error', 'warning', 'note']).toContain(rule.defaultConfiguration.level)
      expect(['certain', 'likely', 'review']).toContain(rule.properties.confidence)
    }
    expect(run0.results).toHaveLength(result.findings.length)
    for (const res of run0.results) {
      expect(run0.tool.driver.rules[res.ruleIndex].id).toBe(res.ruleId)
      expect(['error', 'warning', 'note']).toContain(res.level)
      expect(res.message.text.length).toBeGreaterThan(0)
      expect(res.locations).toHaveLength(1)
      const loc = res.locations[0].physicalLocation
      expect(loc.artifactLocation.uriBaseId).toBe('%SRCROOT%')
      expect(loc.artifactLocation.uri).not.toMatch(/^\/|\\|^file:/)
      expect(loc.region.startLine).toBeGreaterThanOrEqual(1)
      expect(loc.region.startColumn).toBeGreaterThanOrEqual(1)
      expect(loc.region.endLine).toBeGreaterThanOrEqual(loc.region.startLine)
      expect(typeof loc.region.snippet.text).toBe('string')
      expect(res.partialFingerprints['hayzoAudit/v1']).toMatch(/^[0-9a-f]{16}$/)
      expect(res.baselineState).toBe('new')
      for (const f of res.fixes ?? []) {
        const rep = f.artifactChanges[0].replacements[0]
        expect(rep.deletedRegion.charLength).toBeGreaterThan(0)
        expect(typeof rep.insertedContent.text).toBe('string')
        expect(typeof f.description.text).toBe('string')
      }
    }
    expect(run0.results.filter((r: any) => r.fixes).length).toBe(result.summary.fixable)
    const error = run0.results.find((r: any) => r.ruleId === 'HZ-DIR-002')
    expect(error.level).toBe('error')
    const arabic = toSarif(result, { lang: 'ar' }) as any
    expect(arabic.runs[0].results[0].message.text).toContain('قائمة خطوط')
    // The CLI prints the same document.
    const cli = run(['--root', fixture('plain-css-site'), '--format', 'sarif'])
    expect(JSON.parse(cli.out).runs[0].results).toHaveLength(result.findings.length)
  })

  test('AUD-60 adoption flow from the CLI: --update-baseline, then clean, then --fix --dry-run and --fix', () => {
    const dir = copyDir(fixture('antd-admin'))
    temps.push(dir)
    expect(run(['--root', dir, '--quiet']).code).toBe(1)

    const recorded = run(['--root', dir, '--update-baseline'])
    expect(recorded.code).toBe(0)
    expect(recorded.out).toContain('findings recorded: 24')
    const baseline = JSON.parse(fs.readFileSync(path.join(dir, 'hayzo-audit-baseline.json'), 'utf8'))
    expect(baseline.version).toBe(1)
    expect(Object.keys(baseline.findings)).toEqual(['src/pages/Orders.tsx', 'src/pages/orders.less'])
    expect(JSON.stringify(baseline)).not.toMatch(/\d{4}-\d{2}-\d{2}T/) // no timestamp: the file is diff-stable

    const clean = run(['--root', dir, '--quiet'])
    expect(clean.code).toBe(0)
    expect(clean.out).toContain('In the baseline (not failing): 24')
    expect(run(['--root', dir, '--quiet', '--no-baseline']).code).toBe(1)

    fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'src/styles/new.less'), '.new { margin-left: 4px }\n')
    const failing = run(['--root', dir])
    expect(failing.code).toBe(1)
    expect(failing.out).toContain('src/styles/new.less:1:8  margin-left → margin-inline-start')

    // orders.less sets `direction: rtl`, so --fix must leave all of it alone; the new left-to-right sheet is rewritten.
    const lessBefore = fs.readFileSync(path.join(dir, 'src/pages/orders.less'), 'utf8')
    const dry = run(['--root', dir, '--fix', '--dry-run'])
    expect(dry.code).toBe(0)
    expect(dry.out).toContain('--- a/src/styles/new.less')
    expect(dry.out).toContain('+.new { margin-inline-start: 4px }')
    expect(dry.out).not.toContain('orders.less')
    expect(dry.out).toContain('Dry run, nothing was written — rewrites: 1, files: 1.')
    expect(fs.readFileSync(path.join(dir, 'src/styles/new.less'), 'utf8')).toBe('.new { margin-left: 4px }\n')

    const tsxBefore = fs.readFileSync(path.join(dir, 'src/pages/Orders.tsx'), 'utf8')
    const fixed = run(['--root', dir, '--fix', '--quiet'])
    expect(fixed.err).toContain('rewrites: 1, files: 1')
    expect(fs.readFileSync(path.join(dir, 'src/styles/new.less'), 'utf8')).toBe('.new { margin-inline-start: 4px }\n')
    expect(fs.readFileSync(path.join(dir, 'src/pages/orders.less'), 'utf8')).toBe(lessBefore)
    expect(fs.readFileSync(path.join(dir, 'src/pages/Orders.tsx'), 'utf8')).toBe(tsxBefore)
    expect(fixed.code).toBe(0) // the new finding was mechanical; the rest is still in the baseline
  })

  test('AUD-61 --output writes the report to a file; --list-rules and --explain document every rule in both languages', () => {
    const dir = tempProject({ 'a.css': '.a { margin-left: 1px }\n' })
    temps.push(dir)
    const target = path.join(dir, 'reports', 'audit.sarif')
    const r = run(['--root', dir, '--format', 'sarif', '--output', target])
    expect(r.out).toBe('')
    expect(JSON.parse(fs.readFileSync(target, 'utf8')).runs[0].results).toHaveLength(1)

    const list = run(['--list-rules'])
    expect(list.out.trim().split('\n')).toHaveLength(RULES.length)
    expect(list.out).toContain('HZ-CSS-001  warning · certain · --fix  Physical margin')
    const listAr = run(['--list-rules', '--lang', 'ar'])
    expect(listAr.out).toContain('هامش فيزيائي')
    const explain = run(['--explain', 'hz-num-001', '--lang', 'ar'])
    expect(explain.code).toBe(0)
    expect(explain.out).toContain('السبب:')
    expect(explain.out).toContain('<input type="number" name="amount" />')
    expect(run(['--explain', 'HZ-NUM-001']).out).toContain('Why: Most browsers do not accept')
    expect(run(['--help']).out).toContain('hayzo-audit-disable-next-line HZ-CSS-001 -- reason')
    expect(run(['--version']).out).toBe(VERSION + '\n')
  })

  test('AUD-62 the language comes from --lang, then the config file, then LANG', () => {
    const dir = tempProject({ 'a.css': '.a { margin-left: 1px }\n', 'hayzo-audit.config.json': '{ "lang": "ar", "failOn": "error" }' })
    temps.push(dir)
    const fromConfig = run(['--root', dir])
    expect(fromConfig.out).toContain('الملخص')
    expect(fromConfig.code).toBe(0) // failOn: error from the config, and the finding is a warning
    expect(run(['--root', dir, '--lang', 'en']).out).toContain('Summary')
    expect(run(['--root', dir, '--fail-on', 'warning']).code).toBe(1)
    expect(run(['--root', fixture('logical-clean')], { LC_ALL: 'ar_SA.UTF-8' }).out).toContain('لا توجد نتائج.')
  })
})
