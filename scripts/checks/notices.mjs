// NOTICE.md for every package that ships data derived from somebody else's: which table, from which source, under
// which licence, and the licence texts that have to travel with it.
//   node scripts/checks/notices.mjs            write packages/*/NOTICE.md
//   node scripts/checks/notices.mjs --check    exit 1 when one is stale or missing
//   node scripts/checks/notices.mjs --blockers list the sources that need an owner's decision before publishing
//
// Nothing is typed in here: the corpus files a table was compiled from are named in its header, the licence of each of
// those files is in knowledge/data, and the decision per licence is in knowledge/tools/licences.json.
import fs from 'node:fs'
import path from 'node:path'
import { validateCorpus } from '../../knowledge/tools/validate.mjs'
import { PACKAGES, packageDir, ROOT, walk } from '../release/packages.mjs'

const TEXTS = { 'Unicode-3.0': 'Unicode-3.0.txt', 'Apache-2.0': 'Apache-2.0.txt' }
/** Sources a table names that are not corpus files: the Unicode Character Database, read directly. */
const DIRECT = [{ pattern: /Unicode Character Database (\d+\.\d+\.\d+)/, source: (m) => ({ name: 'Unicode Character Database', versions: [m[1]], license: 'Unicode-3.0', url: `https://www.unicode.org/Public/${m[1]}/ucd/` }) }]

/** The corpus groups CLDR under the first npm package it was read from; the project page is the useful link. */
const HOME = { 'Unicode CLDR': 'https://cldr.unicode.org/' }

const licences = JSON.parse(fs.readFileSync(path.join(ROOT, 'knowledge/tools/licences.json'), 'utf8')).licences
const sources = validateCorpus().sources

/** The generated tables of a package that ship (test fixtures do not), with the sources behind each. */
export function tablesOf(name) {
  const src = path.join(packageDir(name), 'src')
  return walk(src, (f) => /[\\/]generated[\\/][^\\/]+\.ts$/.test(f) && !/fixtures/.test(f)).flatMap((file) => {
    const text = fs.readFileSync(file, 'utf8')
    const header = text.slice(0, text.search(/^(export|import|const) /m))
    if (/scripts\/gen\.mjs/.test(header)) return []
    const from = new Set()
    for (const pattern of [DIRECT].flat()) {
      const match = header.match(pattern.pattern)
      if (match) from.add(pattern.source(match))
    }
    // A fixture file named only to pin a version is not a source of values.
    for (const [, ref] of header.matchAll(/(?:data\/)?((?:[a-z-]+\/)+[A-Za-z0-9_.-]+\.json)/g))
      if (!ref.startsWith('fixtures/')) for (const s of sources) if (s.files.includes(`data/${ref}`)) from.add(s)
    if (from.size === 0) throw new Error(`${path.relative(ROOT, file)}: its header names no source this check can find. A shipped table must say where it comes from.`)
    return [{ file: path.relative(src, file).split(path.sep).join('/'), sources: [...from].sort((a, b) => (a.name < b.name ? -1 : 1)) }]
  })
}

const decision = (s) => licences[s.license]?.ship ?? 'review'
const ltr = (t) => `<span dir="ltr">${t}</span>`

function render(name, tables) {
  const all = [...new Set(tables.flatMap((t) => t.sources))]
  const used = [...new Set(all.map((s) => s.license))]
  const lines = [
    '<div dir="rtl" lang="ar">', '', `# إشعارات ${ltr(`\`@hayzo/${name}\``)}`, '',
    `ملف مولَّد، لا يُعدَّل باليد (${ltr('`scripts/checks/notices.mjs`')}). كود هذه الحزمة برخصة MIT. والجداول التالية مشتقة من مصادر لها رخصها، ومذكورة هنا بنصها كما سُجّلت.`, '',
  ]
  for (const t of tables) {
    lines.push(`## ${ltr(`\`${t.file}\``)}`, '', '| المصدر | الإصدار | الرخصة |', '|---|---|---|')
    for (const s of t.sources) lines.push(`| ${ltr(`[${s.name}](${HOME[s.name] ?? s.url})`)} | ${ltr(s.versions.join(', ') || '—')} | ${ltr(`\`${s.license}\``)}${decision(s) === 'review' ? ' (قيد المراجعة)' : ''} |`)
    lines.push('')
  }
  lines.push('</div>', '')
  for (const license of used) if (TEXTS[license]) lines.push(`## ${license}`, '', '```text', fs.readFileSync(path.join(import.meta.dirname, 'licences', TEXTS[license]), 'utf8').trim(), '```', '')
  return lines.join('\n')
}

/** Sources that reach a published package and still need a decision: `[{ package, table, source, licence, note }]`. */
export function publishingBlockers() {
  return PACKAGES.flatMap((p) => tablesOf(p.name).flatMap((t) => t.sources.filter((s) => decision(s) !== 'ok' && decision(s) !== 'notice').map((s) => ({ package: p.name, table: t.file, source: s.name, licence: s.license }))))
}

export function noticeProblems({ write = false } = {}) {
  const problems = []
  for (const p of PACKAGES) {
    const tables = tablesOf(p.name)
    const file = path.join(packageDir(p.name), 'NOTICE.md')
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
    const wanted = tables.length ? render(p.name, tables) : null
    if (current === wanted) continue
    if (p.managed === false) {
      if (current === null) problems.push({ warning: true, text: `packages/${p.name} ships ${tables.map((t) => t.file).join(', ')} without a NOTICE.md` })
    } else if (write && wanted) {
      fs.writeFileSync(file, wanted)
      console.log(`wrote packages/${p.name}/NOTICE.md`)
    } else problems.push({ text: `packages/${p.name}/NOTICE.md is ${current === null ? 'missing' : wanted ? 'stale' : 'not needed any more'} — run \`node scripts/checks/notices.mjs\`` })
  }
  return problems
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv.includes('--blockers')) for (const b of publishingBlockers()) console.log(`@hayzo/${b.package}  ${b.table}  ${b.source}  (${b.licence})`)
  else {
    const problems = noticeProblems({ write: !process.argv.includes('--check') })
    for (const p of problems) console[p.warning ? 'log' : 'error'](`${p.warning ? 'note' : 'FAIL'} ${p.text}`)
    if (problems.some((p) => !p.warning)) process.exit(1)
  }
}
