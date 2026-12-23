#!/usr/bin/env node
/**
 * knowledge/tools/notice.mjs — writes knowledge/NOTICE.md: every source the imported corpus names, with its
 * licence, where it is used and what has to happen before a value derived from it ships in a package.
 *
 *   node knowledge/tools/notice.mjs          write knowledge/NOTICE.md
 *   node knowledge/tools/notice.mjs --check  exit 1 when the file is stale
 *
 * Unlike the upstream docs/SOURCES.md, the inventory is built from all three provenance layers (file, field,
 * claim), so sources cited only inside a record are listed too. The judgement per licence string is the
 * hand-maintained knowledge/tools/licences.json; a licence string missing from it is an error here.
 * Deterministic: no dates, stable ordering.
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { KNOWLEDGE, readManifest, writeIfChanged } from './lib/corpus.mjs'
import { validateCorpus } from './validate.mjs'

const OUT = path.join(KNOWLEDGE, 'NOTICE.md')
const HERE = path.dirname(fileURLToPath(import.meta.url))

export function licenceTable() {
  return JSON.parse(fs.readFileSync(path.join(HERE, 'licences.json'), 'utf8'))
}

/**
 * Sources grouped by licence string, each with the datasets that use it. `sources` and `table` default to the
 * imported corpus and licences.json; tests pass their own to prove that an undecided licence is caught.
 */
export function inventory({ sources = validateCorpus().sources, table = licenceTable() } = {}) {
  const groups = new Map()
  for (const source of sources) {
    const entry = groups.get(source.license) ?? { license: source.license, sources: [], datasets: new Set(), files: new Set() }
    entry.sources.push(source)
    for (const file of source.files) {
      entry.datasets.add(path.posix.dirname(file))
      entry.files.add(file)
    }
    groups.set(source.license, entry)
  }
  const unknown = [...groups.keys()].filter((l) => !(l in table.licences))
  return { sources, groups: [...groups.values()].sort((a, b) => (a.license < b.license ? -1 : 1)), table, unknown }
}

const ltr = (text) => `<span dir="ltr">\`${text}\`</span>`
const cell = (text) => String(text).replace(/\|/g, '\\|')

export function renderNotice(options) {
  const manifest = readManifest()
  const { sources, groups, table, unknown } = inventory(options)
  if (unknown.length) throw new Error(`licence strings with no entry in knowledge/tools/licences.json: ${unknown.map((u) => JSON.stringify(u)).join(', ')}. Add each with a class and a ship decision.`)
  const lines = []
  const open = () => lines.push('<div dir="rtl" lang="ar">', '')
  const close = () => lines.push('', '</div>', '')
  const groupRows = (ship) =>
    groups
      .filter((g) => table.licences[g.license].ship === ship)
      .map((g) => `| ${ltr(g.license)} | ${table.classes[table.licences[g.license].class]} | ${g.sources.length} | ${g.files.size} | ${[...g.datasets].sort().map(ltr).join('، ')} | ${table.licences[g.license].note} |`)
  const groupTable = (ship) => ['| الرخصة كما سُجّلت | نوعها | مصادر | ملفات | أين | ملاحظة |', '|---|---|---:|---:|---|---|', ...groupRows(ship)]

  open()
  lines.push(
    '# الإشعارات والرخص',
    '',
    `ملف مولَّد، لا يُعدَّل باليد. يكتبه ${ltr('knowledge/tools/notice.mjs')} من مصادر كل سجل مستورد (على مستوى الملف، وداخل السجل) ومن الجدول اليدوي ${ltr('knowledge/tools/licences.json')}. إيداع قاعدة المعرفة: \`${manifest.source.commitShort}\`.`,
    '',
    'هذا جرد لمساعدة من يراجع، وليس رأيًا قانونيًا. الرخص مسجَّلة كما كتبها الباحث في قاعدة المعرفة، ولم يتحقق أحد هنا من أن كل رخصة مذكورة هي رخصة مصدرها فعلًا.',
    '',
    '## رخصة قاعدة المعرفة نفسها',
    '',
    'قاعدة المعرفة برخصة MIT (حقوق النشر 2026 لمساهمي Hayzo)، وفي ملف رخصتها هذه الفقرة عن بيانات الأطراف الأخرى:',
  )
  close()
  lines.push(
    '> Data under data/ that was taken from third parties keeps its upstream license; each file names its sources and',
    '> their licenses in `provenance`, and docs/SOURCES.md lists them all.',
    '',
  )
  open()
  lines.push(
    'أي أن رخصة MIT تغطي ما كتبه المشروع (المخطط، والقواعد، والحالات المؤلَّفة، وإعادة الصياغة)، ولا تغيّر رخصة ما أُخذ من غيره. والجملة الأخيرة غير دقيقة: الوثيقة المذكورة لا تسرد المصادر الموجودة داخل السجلات وحدها. هي مسرودة هنا.',
    '',
    '## يحتاج إلى قرار قبل شحن قيمة مشتقة منه',
    '',
    'مصادر رخصتها ليست متساهلة بوضوح، أو شروطها غير مسجّلة، وقيم منها تصل أو قد تصل إلى جدول مولَّد داخل حزمة برخصة MIT. القرار للمشرف.',
    '',
    ...groupTable('review'),
    '',
    '## مرجعي فقط، لا يُشحن',
    '',
    `مصادر تظهر في ${ltr('knowledge/reference/')} وحده (أبحاث الضرائب والفوترة والهوية). لا يقرؤها أي مولِّد جداول، وليست مشورة قانونية ولا ضريبية ولا ادعاء امتثال.`,
    '',
    ...groupTable('never').filter((row) => !row.includes('مستبعدة من الاستيراد')),
    '',
    '## متساهلة، بشرط الإشعار',
    '',
    'يحمل كل جدول مولَّد منها في رأسه اسم المصدر وإصداره ومعرّف رخصته. نصوص الرخص: [Unicode-3.0](https://www.unicode.org/license.txt)، [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)، [OFL-1.1](https://openfontlicense.org/open-font-license-official-text/)، [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/legalcode)، [CC-BY-SA-4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode)، [W3C-20150513](https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document).',
    '',
    ...groupTable('notice'),
    ...groupRows('ok'),
    '',
    '## ما استُبعد من الاستيراد',
    '',
    '| المسار في الفرع `knowledge-base` | السبب | ملفات | بايت |',
    '|---|---|---:|---:|',
    ...manifest.exclusions.map((e) => `| ${ltr(e.from)} | \`${e.kind}\` | ${e.files} | ${e.bytes} |`),
    '',
    'تفصيل كل سبب في حقل `reason` في <span dir="ltr">`knowledge/MANIFEST.json`</span>. المستبعدان بسبب الرخصة:',
    '',
  )
  close()
  for (const e of manifest.exclusions.filter((x) => x.kind === 'licence')) lines.push(`- \`${e.from}\` — ${e.reason}`)
  lines.push('')
  open()
  const reports = manifest.files.filter((f) => manifest.directories.some((d) => d.use === 'report' && f.path.startsWith(`${d.path}/`)))
  lines.push(
    '## ملفات بلا مصدر مسجَّل',
    '',
    'ملفات من الفرع ليست سجلات: لا غلاف لها ولا حقل `provenance`، فلا تدخل في الجرد أدناه ولا تفحصها أداة التحقق. استُوردت لأن مولِّد جداول يقرؤها.',
    '',
    ...reports.map((f) => `- ${ltr(f.path)} (من ${ltr(f.from)}): قياسات ستة خطوط لاتينية مرجعية (Inter وRoboto وIBM Plex Sans وNoto Sans وLexend وOpen Sans) من مستودع Google Fonts، بالمستخرِج نفسه الذي قاس الخطوط العربية. أرقام مَقيسة فقط، بلا ملفات خطوط. الملف يذكر مسار كل خط تحت <span dir="ltr">\`ofl/\`</span> ولا يذكر رخصته صراحةً.`),
    '',
  )
  const nestedOnly = sources.filter((s) => s.nestedOnly)
  lines.push(
    '## مصادر داخل السجلات وحدها',
    '',
    `${nestedOnly.length} مصادر لا تظهر في مصادر أي ملف، فهي غائبة عن ${ltr('knowledge/docs/SOURCES.md')} المنقولة من الفرع:`,
  )
  close()
  lines.push('| Source | Licence | Records | Used in |', '|---|---|---:|---|', ...nestedOnly.map((s) => `| [${cell(s.name)}](${s.url}) | ${cell(s.license)} | ${s.nested} | ${[...new Set(s.files.map((f) => path.posix.dirname(f)))].join(', ')} |`), '')
  open()
  lines.push('## كل المصادر', '', `${sources.length} زوجًا من (مصدر، رخصة). «ملف» عدد السجلات التي تذكره في مصادرها، و«داخل» عدد السجلات التي تذكره داخلها فقط أو أيضًا، و«موصوف» أنه عمل يصفه السجل ولا يستشهد به.`)
  close()
  lines.push(
    '| Source | Licence | Versions read | File | Inside | Described | Used in |',
    '|---|---|---|---:|---:|---:|---|',
    ...sources.map((s) => `| [${cell(s.name)}](${s.url}) | ${cell(s.license)} | ${cell(s.versions.join('; ') || '—')} | ${s.fileLevel} | ${s.nested} | ${s.subject} | ${[...new Set(s.files.map((f) => path.posix.dirname(f)))].join(', ')} |`),
  )
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`
}

function main() {
  const text = renderNotice()
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) {
      console.error('knowledge/NOTICE.md is stale. Run: node knowledge/tools/notice.mjs')
      process.exit(1)
    }
    console.log('knowledge/NOTICE.md is up to date')
    return
  }
  console.log(`${writeIfChanged(OUT, text) ? 'wrote' : 'unchanged'} knowledge/NOTICE.md`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
