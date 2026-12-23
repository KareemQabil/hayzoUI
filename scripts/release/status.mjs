// Writes docs/STATUS.md (Arabic) from recorded facts. Nothing in it is typed by hand, and nothing is run here.
//   node scripts/release/status.mjs                          write
//   node scripts/release/status.mjs --check                  exit 1 when stale
//   node scripts/release/status.mjs --browsers <report.json>  record a Playwright run first (--reporter=json)
//   node scripts/release/status.mjs --ci <run id>             record the browser jobs of a CI run first (needs gh)
//   node scripts/release/status.mjs --consumers <report.json> record a consumer.mjs run first
//
// Facts: packages.mjs (maturity) · docs/api (exports) · scripts/checks/sizes.json (sizes) · src/site/data/status.json (the
// last recorded unit run, by scripts/site-status.mjs) · scripts/release/evidence.json (browser and consumer runs).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { publishingBlockers } from '../checks/notices.mjs'
import { PACKAGES, packageDir, readJson, ROOT, unlistedPackages } from './packages.mjs'

const EVIDENCE = path.join(import.meta.dirname, 'evidence.json')
const OUT = path.join(ROOT, 'docs/STATUS.md')
const option = (name) => {
  const at = process.argv.indexOf(name)
  return at < 0 ? null : process.argv[at + 1]
}
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
const today = () => new Date().toISOString().slice(0, 10)

const evidence = fs.existsSync(EVIDENCE) ? readJson(EVIDENCE) : { browsers: {}, consumers: null }
if (option('--browsers')) {
  const report = readJson(option('--browsers'))
  const tally = {}
  const visit = (suite) => {
    for (const spec of suite.specs ?? []) for (const test of spec.tests) {
      const t = (tally[test.projectName] ??= { passed: 0, failed: 0, skipped: 0 })
      t[{ expected: 'passed', skipped: 'skipped' }[test.status] ?? 'failed']++
    }
    suite.suites?.forEach(visit)
  }
  report.suites.forEach(visit)
  for (const [browser, counts] of Object.entries(tally)) evidence.browsers[browser] = { ...counts, playwright: report.config.version, date: today(), commit: git('rev-parse', '--short', 'HEAD'), dirty: git('status', '--porcelain') !== '' }
}
if (option('--ci')) {
  const gh = (...args) => execFileSync('gh', ['api', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })
  const repo = 'repos/KareemQabil/hayzoUI/actions'
  const { jobs } = JSON.parse(gh(`${repo}/runs/${option('--ci')}/jobs?per_page=100`))
  const playwright = readJson(path.join(ROOT, 'e2e/package.json')).devDependencies['@playwright/test']
  for (const job of jobs) {
    const browser = /^Browser \((\w+)\)$/.exec(job.name)?.[1]
    if (!browser) continue
    const log = gh(`${repo}/jobs/${job.id}/logs`)
    const count = (word) => Number(new RegExp(`Z\\s+(\\d+) ${word}\\b`).exec(log)?.[1] ?? 0)
    evidence.browsers[browser] = { passed: count('passed'), failed: count('failed'), skipped: count('skipped'), playwright, date: job.completed_at.slice(0, 10), commit: job.head_sha.slice(0, 7), dirty: false, run: job.html_url }
  }
}
if (option('--consumers')) evidence.consumers = { date: today(), node: process.version, commit: git('rev-parse', '--short', 'HEAD'), projects: readJson(option('--consumers')) }
if (option('--browsers') || option('--ci') || option('--consumers')) fs.writeFileSync(EVIDENCE, `${JSON.stringify(evidence, null, 2)}\n`)

const unit = readJson(path.join(ROOT, 'src/site/data/status.json'))
const sizes = readJson(path.join(ROOT, 'scripts/checks/sizes.json'))
const ltr = (t) => `<span dir="ltr">${t}</span>`
const code = (t) => ltr(`\`${t}\``)
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`
const MATURITY = { alpha: 'alpha', experimental: 'experimental' }

const lines = [
  '<div dir="rtl" lang="ar">', '', '# الحالة الآن', '',
  `ملف مولَّد من حقائق مسجّلة، لا يُعدَّل باليد: ${code('node scripts/release/status.mjs')}.`, '',
  'لم يُنشر شيء على npm. ولا شيء هنا تجاوز alpha: الاختبارات اختبارات وحدة، والمتصفحات المذكورة أدناه وحدها هي التي شُغّلت، ولم يُجرَّب قارئ شاشة ولا جهاز حقيقي.', '',
  '## الحزم', '',
  '| الحزمة | نقاط الدخول | الأسماء العامة | اختبارات الوحدة في آخر تسجيل | نقطة الدخول الرئيسية كاملة (gzip) |', '|---|---|---:|---|---:|',
]
const tests = (name) => unit.modules.filter((m) => m.package === `@hayzo/${name}`).reduce((a, m) => ({ passed: a.passed + m.passed, failed: a.failed + m.failed + m.brokenFiles, skipped: a.skipped + m.skipped }), { passed: 0, failed: 0, skipped: 0 })
for (const p of PACKAGES) {
  const levels = Object.values(p.entries)
  const counted = Object.keys(MATURITY).map((m) => [m, levels.filter((l) => l === m).length]).filter(([, n]) => n)
  const report = path.join(ROOT, `docs/api/${p.name}.txt`)
  const names = fs.existsSync(report) ? [...fs.readFileSync(report, 'utf8').matchAll(/\]   (\d+) exports$/gm)].reduce((sum, m) => sum + Number(m[1]), 0) : null
  const t = tests(p.name)
  const size = sizes[`import * from '@hayzo/${p.name}'`]
  lines.push(`| ${code(`@hayzo/${p.name}`)} | ${ltr(counted.map(([m, n]) => `${n} ${m}`).join(' · '))} | ${names ?? '—'} | ${t.passed + t.failed + t.skipped === 0 ? 'غير مسجَّلة' : `${t.passed} ناجح`}${t.failed ? `، ${t.failed} فاشل` : ''}${t.skipped ? `، ${t.skipped} متجاوَز` : ''} | ${size ? ltr(kb(size.js.gzip)) : 'Node فقط'} |`)
}
lines.push('', `اختبارات الوحدة سُجّلت عند ${code(unit.commit)}${unit.dirty ? ' وفي الشجرة تعديلات غير مودَعة' : ''} يوم ${ltr(unit.generatedAt.slice(0, 10))}. وقائمة الأسماء العامة لكل حزمة في ${ltr('[`docs/api/`](api/)')}، ومع كل نقطة دخول درجة نضجها.`)
for (const name of unlistedPackages()) lines.push('', `${code(`packages/${name}`)} موجودة في الشجرة وليست بعد في مسار البناء والنشر.`)

lines.push('', '## كم يكلّف استيراد واحد', '', 'مصغَّرًا بعد إزالة غير المستخدم، بلا React.', '', '| الاستيراد | JavaScript | CSS |', '|---|---:|---:|')
for (const [label, size] of Object.entries(sizes)) if (label.startsWith('import {')) lines.push(`| ${code(label)} | ${ltr(kb(size.js.gzip))} | ${size.css ? ltr(kb(size.css.gzip)) : '—'} |`)
lines.push('', `المكوّن لا يعمل وحده: يحتاج ${code('ExperienceScope')} حوله، فالرقم الصادق لصفحة فيها زر واحد هو سطر الاثنين معًا.`)

lines.push('', '## المتصفحات التي شُغّلت فعلًا', '', '| المتصفح | النتيجة | التشغيل |', '|---|---|---|')
for (const browser of ['chromium', 'firefox', 'webkit']) {
  const run = evidence.browsers[browser]
  lines.push(`| ${ltr(browser)} | ${run ? `${run.passed} ناجح، ${run.failed} فاشل${run.skipped ? `، ${run.skipped} متجاوَز` : ''}` : '**لم يُشغَّل**'} | ${run ? `${ltr(run.date)}، Playwright ${ltr(run.playwright)}، عند ${code(run.commit)}${run.dirty ? ' مع تعديلات غير مودَعة' : ''}` : 'معدّ في CI ولم تُسجَّل له نتيجة بعد'} |`)
}
if (evidence.consumers) {
  lines.push('', '## في مشروع غيرنا', '', `تثبيت الحزم المضغوطة في مشاريع نظيفة خارج المستودع (${ltr(evidence.consumers.date)}، Node ${ltr(evidence.consumers.node)}). الأزمنة على جهاز واحد مشغول بغيرها، فهي للمقارنة لا وعد.`, '', '| المشروع | التثبيت | فحص الأنواع | البناء | أسطر أول شاشة |', '|---|---:|---:|---:|---:|')
  const s = (n) => (n === undefined ? '—' : ltr(`${n} s`))
  for (const [name, r] of Object.entries(evidence.consumers.projects)) lines.push(`| ${ltr({ node: 'Node', vite: 'Vite + React', next: 'Next.js (App Router)' }[name])} | ${s(r.install)} | ${s(r.typecheck)} | ${s(r.build)} | ${r.lines} |`)
}

lines.push('', '## ما يمنع أول نشر', '')
const undecided = publishingBlockers()
const tables = [...new Set(undecided.map((b) => `${b.package}/${b.table}`))]
for (const table of tables) {
  const own = undecided.filter((b) => `${b.package}/${b.table}` === table)
  lines.push(`- قرار رخصة في ${code(table)}: ${own.length} مصادر، منها ${[...new Set(own.map((b) => b.licence))].map(code).join('، ')}.`)
}
for (const p of PACKAGES) if (!fs.existsSync(path.join(packageDir(p.name), 'README.md'))) lines.push(`- ${code(`packages/${p.name}`)} بلا ${code('README.md')}.`)
const unversioned = PACKAGES.filter((p) => readJson(path.join(packageDir(p.name), 'package.json')).version === '0.0.0')
if (unversioned.length) lines.push(`- ${unversioned.length} حزم ما زالت على ${code('0.0.0')}: لم يبدأ إصدار بعد.`)
lines.push('- قرار المالك بالنشر، وحساب npm وبيئة الإصدار (انظر [`RELEASING.md`](RELEASING.md)).', '', '</div>', '')

const text = lines.join('\n')
if (process.argv.includes('--check')) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) {
    console.error('stale: docs/STATUS.md — run `node scripts/release/status.mjs`')
    process.exit(1)
  }
} else {
  fs.writeFileSync(OUT, text)
  console.log('wrote docs/STATUS.md')
}
