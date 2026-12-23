import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ADAPTERS } from './adapters/index'
import type { FixtureSet, SetReport, SkipReason } from './types'

const HERE = fileURLToPath(new URL('./', import.meta.url))
export const RESULTS_FILE = `${HERE}results.json`
export const COVERAGE_FILE = `${HERE}COVERAGE.md`
export const RUNNER = 'knowledge/conformance/conformance.test.ts'

export interface Results {
  writtenBy: string
  corpus: string
  totals: { cases: number; ran: number; passed: number; failed: number; skipped: number }
  sets: SetReport[]
}

export function corpusCommit(): string {
  const manifest = JSON.parse(fs.readFileSync(`${HERE}../MANIFEST.json`, 'utf8')) as { source: { commitShort: string } }
  return manifest.source.commitShort
}

export function toResults(reports: SetReport[]): Results {
  const sum = (pick: (r: SetReport) => number) => reports.reduce((n, r) => n + pick(r), 0)
  const passed = sum((r) => r.passed.length)
  const failed = sum((r) => r.failed.length)
  const skipped = sum((r) => r.skipped.length)
  return { writtenBy: RUNNER, corpus: corpusCommit(), totals: { cases: passed + failed + skipped, ran: passed + failed, passed, failed, skipped }, sets: reports }
}

/** One line per set, so that a diff reads set by set. */
export function serializeResults(results: Results): string {
  const lines = ['{', `  "writtenBy": ${JSON.stringify(results.writtenBy)},`, `  "corpus": ${JSON.stringify(results.corpus)},`, `  "totals": ${JSON.stringify(results.totals)},`, '  "sets": [']
  results.sets.forEach((set, i) => lines.push(`    ${JSON.stringify(set)}${i === results.sets.length - 1 ? '' : ','}`))
  lines.push('  ]', '}')
  return `${lines.join('\n')}\n`
}

const REASON_TEXT: Record<SkipReason, string> = {
  'no-expected': 'لا نتيجة متوقعة للحالة في قاعدة المعرفة',
  'adapter-stub': 'موائم المجموعة هيكل ينتظر وحدته',
  'no-adapter': 'لا موائم للمجموعة بعد؛ السبب في ملف الموائم',
  'needs-module': 'الموائم يعمل، لكن لا دالة بعد لهذه الحالة',
  'not-machine-checkable': 'لا يمكن للآلة فحص النتيجة المتوقعة من البيانات وحدها',
}
const ADAPTER_TEXT = { ready: 'يعمل', stub: 'هيكل', none: 'لا يوجد' } as const

export function renderCoverage(sets: FixtureSet[], results: Results): string {
  const ltr = (text: string) => `<span dir="ltr">\`${text}\`</span>`
  const lines: string[] = []
  const open = () => lines.push('<div dir="rtl" lang="ar">', '')
  const close = () => lines.push('', '</div>', '')
  const byId = new Map(sets.map((s) => [s.id, s]))
  const t = results.totals

  open()
  lines.push(
    '# تغطية فحص المطابقة',
    '',
    `ملف مولَّد، لا يُعدَّل باليد. يكتبه ${ltr(RUNNER)} في كل تشغيل كامل، من حالات قاعدة المعرفة عند الإيداع \`${results.corpus}\`.`,
    '',
    'الأمر:',
  )
  close()
  lines.push('```bash', 'pnpm exec vitest run knowledge/conformance', '```', '')
  open()
  lines.push(
    '## الحصيلة',
    '',
    '| | |',
    '|---|---:|',
    `| حالات في قاعدة المعرفة | ${t.cases} |`,
    `| نُفِّذت | ${t.ran} |`,
    `| نجحت | ${t.passed} |`,
    `| فشلت | ${t.failed} |`,
    `| تُخطّيت مع ذكر السبب | ${t.skipped} |`,
    '',
    'الحالة المتخطّاة ليست ناجحة ولا تُحسب كذلك. والنجاح يعني أن الدالة أعطت ما تتوقعه قاعدة المعرفة، لا أن ما تتوقعه قاعدة المعرفة صحيح: أغلب المجموعات موسوم `needs-review`. والدليل اختبارات وحدة في Node وحدها.',
    '',
    '## المجموعات',
    '',
    '| المجموعة | ثقتها | الموائم | الوحدة | الدوال | حالات | نُفِّذت | نجحت | فشلت | تُخطّيت |',
    '|---|---|---|---|---|---:|---:|---:|---:|---:|',
    ...results.sets.map((r) => {
      const set = byId.get(r.set)
      const total = r.passed.length + r.failed.length + r.skipped.length
      return `| ${ltr(r.set)} | \`${set?.confidence ?? '?'}\` | ${ADAPTER_TEXT[r.adapter]} | ${r.module ? ltr(r.module) : '—'} | ${r.functions.length ? r.functions.map(ltr).join('، ') : '—'} | ${total} | ${r.passed.length + r.failed.length} | ${r.passed.length} | ${r.failed.length} | ${r.skipped.length} |`
    }),
    '',
    'عمود «الوحدة» معرّف الوحدة في <span dir="ltr">`knowledge/graph/claims.json`</span>.',
    '',
    '## الحالات الفاشلة',
    '',
  )
  const failed = results.sets.flatMap((r) => r.failed.map((id) => `${id} (${r.set})`))
  if (failed.length === 0) lines.push('لا حالات فاشلة في هذا التشغيل.')
  else {
    close()
    for (const item of failed) lines.push(`- \`${item}\``)
    lines.push('')
    open()
  }
  const reasons = new Map<SkipReason, number>()
  for (const r of results.sets) for (const s of r.skipped) reasons.set(s.reason, (reasons.get(s.reason) ?? 0) + 1)
  lines.push(
    '',
    '## أسباب التخطّي',
    '',
    '| السبب | معناه | حالات |',
    '|---|---|---:|',
    ...(Object.keys(REASON_TEXT) as SkipReason[]).filter((reason) => reasons.has(reason)).map((reason) => `| \`${reason}\` | ${REASON_TEXT[reason]} | ${reasons.get(reason)} |`),
    '',
    '## الموائمات التي تنتظر وحداتها',
    '',
    'كل ملف منها في <span dir="ltr">`knowledge/conformance/adapters/`</span> يشرح طريقة وصله.',
  )
  close()
  for (const adapter of Object.values(ADAPTERS)) {
    if (adapter.kind !== 'stub') continue
    lines.push(`- \`${adapter.set}\` → \`${adapter.from}\` (module \`${adapter.module}\`). ${adapter.notes}`)
    for (const need of adapter.needs) lines.push(`  - ${need}`)
  }
  lines.push('')
  open()
  lines.push('## كل حالة متخطّاة', '', 'مجمّعة حسب المجموعة ثم السبب. لا حالة خارج هذه القائمة وخارج الحالات المنفَّذة.')
  close()
  for (const r of results.sets) {
    if (r.skipped.length === 0) continue
    lines.push(`### \`${r.set}\` — ${r.skipped.length}`, '')
    const groups = new Map<string, string[]>()
    for (const s of r.skipped) {
      const key = `\`${s.reason}\` — ${s.detail}`
      groups.set(key, [...(groups.get(key) ?? []), s.id])
    }
    for (const [key, ids] of groups) lines.push(`- ${key} (${ids.length}): ${ids.map((id) => `\`${id}\``).join(' ')}`)
    lines.push('')
  }
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`
}

/** Writes through a temporary file so a concurrent reader never sees half a file. Returns true when it wrote. */
export function writeAtomic(file: string, text: string): boolean {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, file)
  return true
}
