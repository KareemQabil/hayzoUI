/** The readable reports. Arabic, like every document of the repository; ids, inputs and code stay as they are. */
import type { NetworkFence } from './sandbox.ts'
import { share, type CaseResult, type Summary, type Tally, type TaskResult } from './score.ts'
import { visible } from './text.ts'
import { taskById, TASKS } from '../tasks/index.ts'

export interface GroupResult {
  /** A condition (A, B, C) or a kind of reference (naive, platform, hayzo). */
  name: string
  summary: Summary
  tasks: TaskResult[]
  /** Why this group must not be compared with others, if so. */
  warnings: string[]
}

export interface RunResults {
  run: string
  date: string
  node: string
  icu: string
  networkFence: NetworkFence
  groups: GroupResult[]
}

export const percent = (value: number | null): string => (value === null ? '—' : `${Math.round(value * 100)}%`)
const fraction = (t: Tally): string => `${t.passed}/${t.total}`
const cell = (text: string): string => visible(text).replace(/\|/g, '\\|').replace(/\n/g, ' ').replace(/`/g, "'")
const code = (text: string): string => `\`${cell(text).slice(0, 260)}\``

export const GROUP_NAMES: Record<string, string> = {
  A: 'أ — بلا مساعدة',
  B: 'ب — صفحة القواعد فقط',
  C: 'ج — حزم hayzo',
  naive: 'حل ساذج',
  platform: 'حل متأنٍّ بأدوات المنصة وحدها',
  hayzo: 'حل بحزم hayzo',
}
const nameOf = (id: string): string => GROUP_NAMES[id] ?? id

const wrap = (body: string[]): string => `<div dir="rtl" lang="ar">\n\n${body.join('\n')}\n\n</div>\n`

export function renderReport(results: RunResults): string {
  const { groups } = results
  const out = [
    `# نتيجة القياس: ${results.run}`,
    '',
    `شُغّل في ${results.date} على Node ${results.node} (ICU ${results.icu}). عزل الشبكة: ${results.networkFence === 'namespace' ? 'مساحة شبكة فارغة' : 'داخل العملية فقط'}.`,
    'الحالات الأساسية والحالات الطرفية لا تُجمعان أبدًا. والأعراف وما يحتاج مراجعة يُعرضان في الآخر ولا يدخلان أي رقم.',
    '',
    '## الخلاصة',
    '',
    '| المجموعة | أساسية (متوسط المهام) | أساسية (حالات) | طرفية (متوسط المهام) | طرفية (حالات) | مهام أساسياتها كاملة |',
    '|---|---|---|---|---|---|',
    ...groups.map((g) => `| ${nameOf(g.name)} | ${percent(g.summary.coreByTask)} | ${fraction(g.summary.core)} | ${percent(g.summary.edgeByTask)} | ${fraction(g.summary.edge)} | ${g.summary.coreClean}/${g.summary.tasks} |`),
    '',
    ...groups.flatMap((g) => g.warnings.map((w) => `- تنبيه (${nameOf(g.name)}): ${w}`)),
    '',
    '## لكل مهمة',
    '',
    `| المهمة | ${groups.map((g) => nameOf(g.name)).join(' | ')} |`,
    `|---|${groups.map(() => '---|').join('')}`,
    ...TASKS.filter((t) => groups.some((g) => g.tasks.some((r) => r.task === t.id))).map((t) => {
      const cells = groups.map((g) => {
        const r = g.tasks.find((x) => x.task === t.id)
        if (!r) return 'لا حل'
        return `أساسية ${fraction(r.core)}، طرفية ${fraction(r.edge)}، ${r.linesOfCode} سطرًا${r.dependencies.length > 0 ? `، \`${r.dependencies.join('` `')}\`` : ''}${r.problem ? ` — لم يعمل: ${cell(r.problem)}` : ''}`
      })
      return `| ${t.title.ar} \`${t.id}\` | ${cells.join(' | ')} |`
    }),
    '',
    '## كل الحالات',
    '',
  ]
  for (const task of TASKS) {
    const present = groups.flatMap((g) => g.tasks.filter((r) => r.task === task.id).map((r) => ({ group: g.name, result: r })))
    if (present.length === 0) continue
    out.push(`### ${task.title.ar} \`${task.id}\``, '')
    for (const scored of [true, false]) {
      const cases = (present[0] as (typeof present)[number]).result.cases.filter((c) => c.scored === scored)
      if (cases.length === 0) continue
      out.push(
        scored ? '' : 'لا تُحسب:',
        '',
        `| الحالة | الصنف | المدخل | المقبول | ${present.map((p) => nameOf(p.group)).join(' | ')} |`,
        `|---|---|---|---|${present.map(() => '---|').join('')}`,
        ...cases.map((c) => {
          const cells = present.map((p) => {
            const r = p.result.cases.find((x) => x.id === c.id) as CaseResult
            return r.pass ? 'نجح' : `**فشل** ${code(r.actual)}${r.reason ? ` (${cell(r.reason).slice(0, 200)})` : ''}`
          })
          return `| ${c.id} | ${c.scored ? (c.cls === 'core' ? 'أساسية' : 'طرفية') : cell(c.unscoredReason ?? '')} | ${code(c.input)} | ${code(c.expected)} | ${cells.join(' | ')} |`
        }),
        '',
      )
    }
  }
  return wrap(out)
}

export interface SummaryGroup {
  key: string
  condition: string
  runs: string[]
  core: { mean: number; min: number; max: number }
  edge: { mean: number; min: number; max: number }
}

export interface CaseRates {
  id: string
  task: string
  cls: string
  input: string
  /** Passed and total by group key. */
  rates: Record<string, Tally>
}

const spread = (values: number[]): { mean: number; min: number; max: number } => ({ mean: values.reduce((a, b) => a + b, 0) / values.length, min: Math.min(...values), max: Math.max(...values) })

/** Repeats of one model, language and condition together. A run with warnings is left out. */
export function aggregate(runs: { results: RunResults; label: string }[]): { groups: SummaryGroup[]; cases: CaseRates[]; excluded: string[] } {
  const byKey = new Map<string, { condition: string; runs: string[]; items: GroupResult[] }>()
  const excluded: string[] = []
  for (const { results, label } of runs) {
    for (const g of results.groups) {
      if (g.warnings.length > 0) {
        excluded.push(`${results.run}/${g.name}: ${g.warnings.join(' ')}`)
        continue
      }
      const key = `${label} · ${g.name}`
      const entry = byKey.get(key) ?? { condition: g.name, runs: [], items: [] }
      entry.runs.push(results.run)
      entry.items.push(g)
      byKey.set(key, entry)
    }
  }
  const cases = new Map<string, CaseRates>()
  for (const [key, { items }] of byKey) {
    for (const task of items.flatMap((g) => g.tasks)) {
      for (const c of task.cases.filter((x) => x.scored)) {
        const row = cases.get(c.id) ?? { id: c.id, task: task.task, cls: c.cls, input: c.input, rates: {} }
        const rate = (row.rates[key] ??= { passed: 0, total: 0 })
        rate.total++
        if (c.pass) rate.passed++
        cases.set(c.id, row)
      }
    }
  }
  return {
    groups: [...byKey].map(([key, { condition, runs: ids, items }]) => ({
      key,
      condition,
      runs: ids,
      core: spread(items.map((g) => g.summary.coreByTask ?? 0)),
      edge: spread(items.map((g) => g.summary.edgeByTask ?? 0)),
    })),
    cases: [...cases.values()],
    excluded,
  }
}

export function renderSummary(data: ReturnType<typeof aggregate>): string {
  const keys = data.groups.map((g) => g.key)
  const range = (r: { mean: number; min: number; max: number }): string => `${percent(r.mean)} (${percent(r.min)}–${percent(r.max)})`
  const failing = data.cases.filter((c) => keys.some((k) => (share(c.rates[k] ?? { passed: 0, total: 0 }) ?? 1) < 1))
  return wrap([
    '# خلاصة كل التشغيلات',
    '',
    'المتوسط ثم أقل تشغيل وأعلى تشغيل. فرق أصغر من التفاوت بين تشغيلات المجموعة الواحدة ليس فرقًا.',
    '',
    '| المجموعة | التشغيلات | أساسية | طرفية |',
    '|---|---|---|---|',
    ...data.groups.map((g) => `| ${cell(g.key)} | ${g.runs.length} | ${range(g.core)} | ${range(g.edge)} |`),
    '',
    `## الحالات التي لم تنجح دائمًا (${failing.length} من ${data.cases.length})`,
    '',
    'ما ليس في هذا الجدول نجح في كل المجموعات كل مرة، أي أن الكود العادي يكفيه.',
    '',
    `| الحالة | الصنف | المدخل | ${keys.map(cell).join(' | ')} |`,
    `|---|---|---|${keys.map(() => '---|').join('')}`,
    ...failing.map((c) => `| ${c.id} \`${taskById(c.task).id}\` | ${c.cls === 'core' ? 'أساسية' : 'طرفية'} | ${code(c.input)} | ${keys.map((k) => (c.rates[k] ? fraction(c.rates[k]) : '—')).join(' | ')} |`),
    '',
    ...(data.excluded.length > 0 ? ['## تشغيلات لم تدخل الخلاصة', '', ...data.excluded.map((e) => `- ${cell(e)}`)] : []),
  ])
}
