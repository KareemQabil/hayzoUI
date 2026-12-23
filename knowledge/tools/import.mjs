#!/usr/bin/env node
/**
 * knowledge/tools/import.mjs — brings the curated part of the research corpus into the main line and proves
 * afterwards that nothing in it was changed.
 *
 * Plain Node (>= 22), no dependencies, deterministic output: no dates, no host paths, stable ordering.
 *
 *   node knowledge/tools/import.mjs --verify                 check the tree against knowledge/MANIFEST.json
 *                                                            (needs nothing but this repository)
 *   node knowledge/tools/import.mjs --from <corpus> --check  compare a corpus checkout with the manifest and the
 *                                                            tree; writes nothing; exit 1 on any difference
 *   node knowledge/tools/import.mjs --from <corpus>          redo the import and rewrite knowledge/MANIFEST.json
 *
 * <corpus> is a checkout of the `knowledge-base` branch at the pinned commit (the folder that holds `data/`,
 * `docs/` and `tools/`). `HAYZO_KB` is accepted in place of `--from`; it may point at that folder or at its
 * `data/` child (the convention of knowledge/compile/*.mjs).
 *
 * What is imported, what is left out and why is the PLAN and EXCLUSIONS tables below — the only place where that
 * decision lives. Data files are copied byte for byte. The three documents are copied with path adaptations only
 * (the ADAPT table) and a header that says so; the manifest records the hash of both the upstream and the
 * adapted text.
 */
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const CORPUS_COMMIT = 'b833d486498f9b0be2da313987b802fd2d5d3dd6'
export const CORPUS_COMMIT_SHORT = CORPUS_COMMIT.slice(0, 7)
const GENERATOR = 'knowledge/tools/import.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const MANIFEST = path.join(REPO, 'knowledge', 'MANIFEST.json')

/**
 * What each imported directory is for.
 *   compile           may feed a generated runtime table through knowledge/compile/<module>.mjs
 *   rules             the rule layer: the "UX rule" node of the knowledge graph
 *   conformance       fixture sets run by knowledge/conformance
 *   evidence          field reports: real defects elsewhere, each reduced to a lesson
 *   design-reference  input to design decisions (components, patterns, icons, fonts, token scales); read by people
 *                     and by build-time tooling, never copied into a package as is
 *   reference-only    regulatory and tax research. Kept outside knowledge/data so that no compiler reaches it by
 *                     default. It is not legal, tax or compliance advice and must not ship in a package.
 *   report            a file of the corpus branch that is not a corpus record (no envelope, no provenance), kept
 *                     because a compiler reads it. The validator does not treat it as a record.
 *   schema, docs      the data model itself
 */
const PLAN = [
  { from: 'data/regions', to: 'knowledge/data/regions', use: 'compile' },
  { from: 'data/currencies', to: 'knowledge/data/currencies', use: 'compile' },
  { from: 'data/language', to: 'knowledge/data/language', use: 'compile' },
  { from: 'data/calendar', to: 'knowledge/data/calendar', use: 'compile' },
  { from: 'data/phone', to: 'knowledge/data/phone', use: 'compile' },
  { from: 'data/finance/iban', to: 'knowledge/data/finance/iban', use: 'compile' },
  { from: 'data/finance/vat', to: 'knowledge/reference/finance/vat', use: 'reference-only' },
  { from: 'data/finance/tax-id', to: 'knowledge/reference/finance/tax-id', use: 'reference-only' },
  { from: 'data/finance/national-id', to: 'knowledge/reference/finance/national-id', use: 'reference-only' },
  { from: 'data/finance/e-invoicing', to: 'knowledge/reference/finance/e-invoicing', use: 'reference-only' },
  { from: 'data/finance/commercial-register', to: 'knowledge/reference/finance/commercial-register', use: 'reference-only' },
  { from: 'data/rules', to: 'knowledge/data/rules', use: 'rules' },
  { from: 'data/fixtures', to: 'knowledge/data/fixtures', use: 'conformance' },
  { from: 'data/field-reports', to: 'knowledge/data/field-reports', use: 'evidence' },
  { from: 'data/patterns', to: 'knowledge/data/patterns', use: 'design-reference' },
  { from: 'data/catalog/universe', to: 'knowledge/data/catalog/universe', use: 'design-reference' },
  { from: 'data/icons', to: 'knowledge/data/icons', use: 'design-reference', only: ['core-set.json', 'mirror-rules.json'], check: 'no-geometry' },
  { from: 'data/fonts', to: 'knowledge/data/fonts', use: 'design-reference', check: 'no-binary' },
  { from: 'data/tokens/reference', to: 'knowledge/data/tokens/reference', use: 'design-reference' },
  { from: 'data/schema', to: 'knowledge/schema', use: 'schema' },
  // Not a corpus record: a measurement report without a provenance block, which knowledge/compile/fonts.mjs reads
  // beside the corpus root. It lives under tools/extract upstream, an otherwise excluded directory.
  { from: 'tools/extract/fonts/generated', to: 'knowledge/reference/fonts', use: 'report', only: ['latin-reference.json'], check: 'no-binary', insideExclusion: true },
]

/** Upstream paths that are deliberately not in this tree. `kind` is licence, size, scope or rewritten. */
const EXCLUSIONS = [
  {
    from: 'data/tokens/reference/polaris.json',
    kind: 'licence',
    reason:
      'Sources are @shopify/polaris-tokens and @shopify/polaris, recorded as "LicenseRef-Polaris (MIT terms with a Shopify field-of-use restriction)". A field-of-use clause is not compatible with redistributing derived scales in an MIT repository. Do not derive hayzoUI scales from it.',
  },
  {
    from: 'data/fonts/vazir-code.json',
    kind: 'licence',
    reason:
      'Source licence is recorded as "Bitstream-Vera AND LicenseRef-public-domain"; the upstream LICENSE and README disagree about the Latin source and the project is archived. The corpus itself marks the file needs-review and says not to ship it without a licence check.',
  },
  {
    from: 'data/catalog/libraries',
    kind: 'size',
    reason: 'Owner decision: the extracted component APIs of other libraries (about 11 MB) stay on the knowledge-base branch.',
  },
  {
    from: 'data/icons/sources',
    kind: 'size',
    reason: 'Owner decision: the icon-set catalogues (about 11 MB of names, tags and categories) stay on the knowledge-base branch.',
  },
  {
    from: 'data/icons/mirror-evidence.json',
    kind: 'scope',
    reason: 'Not in the import list (mirror rules and the core set only). The mirror rules cite it by publisher; it stays on the knowledge-base branch.',
  },
  {
    from: 'data/icons/gaps.json',
    kind: 'scope',
    reason: 'Not in the import list (mirror rules and the core set only). It stays on the knowledge-base branch.',
  },
  {
    from: 'tools/extract',
    kind: 'scope',
    reason:
      'Extraction scripts fetch from the network and some read unpinned inputs, so they are not reproducible here. They stay on the knowledge-base branch; their paths are recorded in this manifest (upstreamScripts) so that every provenance.script can still be checked. One generated report under it is imported: tools/extract/fonts/generated/latin-reference.json.',
  },
  {
    from: 'docs/research',
    kind: 'scope',
    reason: 'Layer reports (what was collected, gaps, open questions). Not in the import list; they stay on the knowledge-base branch.',
  },
  {
    from: 'docs/ARCHITECTURE.md',
    kind: 'scope',
    reason: 'Describes the corpus branch\'s own layer plan; the main line has its own ARCHITECTURE.md and AGENTS.md. Note: the closed list of engine ids used by catalog/universe lives in this file.',
  },
  {
    from: 'tools/validate.mjs',
    kind: 'rewritten',
    reason:
      'Carried over as knowledge/tools/validate.mjs: the same checks with paths adapted, then made stricter (cross-references, nested provenance, confidence mix). It is not a byte copy, so it is listed here and not among the files.',
  },
  { from: 'README.md', kind: 'scope', reason: 'Readme of the corpus branch; replaced here by knowledge/README.md and docs/knowledge/README.md.' },
  { from: 'LICENSE', kind: 'scope', reason: 'MIT, with a paragraph on third-party data that is reproduced in knowledge/NOTICE.md.' },
  { from: 'package.json', kind: 'scope', reason: 'Tooling manifest of the corpus branch (ajv, ajv-formats, typescript).' },
  { from: 'pnpm-lock.yaml', kind: 'scope', reason: 'Lockfile of the corpus branch.' },
]

const DOC_HEADER = (name) =>
  [
    '<div dir="rtl" lang="ar">',
    '',
    `> نسخة من <span dir="ltr">\`docs/${name}\`</span> في الفرع \`knowledge-base\` عند الإيداع \`${CORPUS_COMMIT_SHORT}\`، كتبها`,
    `> <span dir="ltr">\`${GENERATOR}\`</span>. لم يتغير فيها غير المسارات، وبقي نصها بلغته الأصلية. المسارات التي تبدأ بـ<span dir="ltr">\`tools/extract/\`</span>`,
    '> أو <span dir="ltr">`docs/research/`</span> تشير إلى ملفات بقيت في ذلك الفرع. ما استُورد وما استُبعد مذكور في',
    '> <span dir="ltr">`knowledge/MANIFEST.json`</span>. وأبحاث الضرائب والتنظيم والهوية (كل <span dir="ltr">`finance`</span> ما عدا <span dir="ltr">`iban`</span>) موضعها',
    '> <span dir="ltr">`knowledge/reference/`</span> لا <span dir="ltr">`knowledge/data/`</span>.',
    '',
    '</div>',
    '',
    '',
  ].join('\n')

const SOURCES_HEADER = [
  '<div dir="rtl" lang="ar">',
  '',
  `> نسخة من <span dir="ltr">\`docs/SOURCES.md\`</span> في الفرع \`knowledge-base\` عند الإيداع \`${CORPUS_COMMIT_SHORT}\`، كتبها <span dir="ltr">\`${GENERATOR}\`</span>.`,
  '> تسرد مصادر قاعدة المعرفة **كلها** على مستوى الملف، ومنها الفهرسان والملفان غير المستوردة هنا، و**لا** تسرد',
  '> المصادر المذكورة داخل السجلات وحدها (مصادر الحقول والادعاءات). جرد ما في هذه الشجرة فعلًا، بمصادره الداخلية،',
  '> في <span dir="ltr">`knowledge/NOTICE.md`</span>.',
  '',
  '</div>',
  '',
  '',
].join('\n')

/** Path adaptations for the copied documents, applied in order. Nothing else in them changes. */
const ADAPT = [
  [/(?<![\w/.-])data\/schema\//g, 'knowledge/schema/'],
  [/(?<![\w/.-])data\//g, 'knowledge/data/'],
  [/(?<![\w/.-])tools\/validate\.mjs/g, 'knowledge/tools/validate.mjs'],
  [/(?<![\w/.-])docs\/(DATA_MODEL|RESEARCH_PROTOCOL|SOURCES)\.md/g, 'knowledge/docs/$1.md'],
]
const DOCS = [
  { from: 'docs/DATA_MODEL.md', to: 'knowledge/docs/DATA_MODEL.md', header: DOC_HEADER('DATA_MODEL.md'), adapt: true },
  { from: 'docs/RESEARCH_PROTOCOL.md', to: 'knowledge/docs/RESEARCH_PROTOCOL.md', header: DOC_HEADER('RESEARCH_PROTOCOL.md'), adapt: true },
  { from: 'docs/SOURCES.md', to: 'knowledge/docs/SOURCES.md', header: SOURCES_HEADER, adapt: false },
]

/** Directories this script owns completely: a file in them that the manifest does not list is an error. */
const MANAGED = ['knowledge/data', 'knowledge/reference', 'knowledge/schema', 'knowledge/docs']

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
const posix = (p) => p.split(path.sep).join('/')

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir).sort()) {
    const child = path.join(dir, entry)
    if (fs.statSync(child).isDirectory()) walk(child, out)
    else out.push(child)
  }
  return out
}

function die(message) {
  console.error(`import.mjs: ${message}`)
  process.exit(1)
}

function resolveCorpus(arg) {
  const given = arg ?? process.env.HAYZO_KB
  if (!given) die('no corpus given. Pass --from <checkout of the knowledge-base branch> or set HAYZO_KB. To check the tree without a corpus use --verify.')
  let root = path.resolve(given)
  if (!fs.existsSync(path.join(root, 'data')) && path.basename(root) === 'data') root = path.dirname(root)
  if (!fs.existsSync(path.join(root, 'data', 'schema'))) die(`${root} does not look like the corpus (no data/schema).`)
  return root
}

function corpusCommit(root, allowAny) {
  let head = null
  let dirty = null
  try {
    head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    dirty = execFileSync('git', ['-C', root, 'status', '--porcelain', '--', 'data', 'docs', 'tools'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    head = null
  }
  if (head === null) {
    if (!allowAny) die(`cannot read the commit of ${root} with git. The import is pinned to ${CORPUS_COMMIT_SHORT}; pass --allow-unpinned only to compare by content.`)
    return
  }
  if (head !== CORPUS_COMMIT && !allowAny) die(`corpus is at ${head.slice(0, 7)}, the import is pinned to ${CORPUS_COMMIT_SHORT}. Check that commit out, or change CORPUS_COMMIT here deliberately (and review the diff of MANIFEST.json).`)
  if (dirty && !allowAny) die(`corpus checkout has uncommitted changes under data/, docs/ or tools/:\n${dirty}`)
}

/** Longest string value anywhere in a JSON value. */
function longestString(value) {
  if (typeof value === 'string') return value.length
  if (Array.isArray(value)) return value.reduce((m, v) => Math.max(m, longestString(v)), 0)
  if (value && typeof value === 'object') return Object.values(value).reduce((m, v) => Math.max(m, longestString(v)), 0)
  return 0
}

/** The files the import would write, computed from a corpus checkout. Nothing is written here. */
function plan(root) {
  const files = []
  const directories = []
  const excludedFiles = new Set(EXCLUSIONS.map((e) => e.from))
  for (const step of PLAN) {
    const dir = path.join(root, step.from)
    if (!fs.existsSync(dir)) die(`corpus has no ${step.from}`)
    let count = 0
    let bytes = 0
    for (const file of walk(dir)) {
      const rel = posix(path.relative(dir, file))
      const from = `${step.from}/${rel}`
      if (step.only ? !step.only.includes(rel) : false) continue
      if (!step.insideExclusion && (excludedFiles.has(from) || EXCLUSIONS.some((e) => from.startsWith(`${e.from}/`)))) continue
      const content = fs.readFileSync(file)
      if (step.check) {
        const text = content.toString('utf8')
        if (step.check === 'no-geometry' && /<svg|<path|"d"\s*:/.test(text)) die(`${from}: looks like it holds icon geometry; only names and rules may be imported`)
        if (step.check === 'no-binary' && longestString(JSON.parse(text)) > 4000) die(`${from}: holds a string longer than 4000 characters; only measurements may be imported, never font data`)
      }
      files.push({ path: `${step.to}/${rel}`, from, bytes: content.length, sha256: sha256(content), content })
      count++
      bytes += content.length
    }
    if (count === 0) die(`${step.from}: nothing to import`)
    directories.push({ path: step.to, from: step.from, use: step.use, files: count, bytes })
  }
  let docBytes = 0
  for (const doc of DOCS) {
    const upstream = fs.readFileSync(path.join(root, doc.from))
    let text = upstream.toString('utf8')
    if (doc.adapt) for (const [pattern, replacement] of ADAPT) text = text.replace(pattern, replacement)
    const content = Buffer.from(doc.header + text, 'utf8')
    files.push({ path: doc.to, from: doc.from, bytes: content.length, sha256: sha256(content), adapted: true, upstreamBytes: upstream.length, upstreamSha256: sha256(upstream), content })
    docBytes += content.length
  }
  directories.push({ path: 'knowledge/docs', from: 'docs', use: 'docs', files: DOCS.length, bytes: docBytes })
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  const importedFrom = new Set(files.map((f) => f.from))
  const exclusions = EXCLUSIONS.map((e) => {
    const target = path.join(root, e.from)
    if (!fs.existsSync(target)) die(`exclusion names a path the corpus does not have: ${e.from}`)
    const list = (fs.statSync(target).isDirectory() ? walk(target) : [target]).filter((f) => !importedFrom.has(posix(path.relative(root, f))))
    return { from: e.from, kind: e.kind, files: list.length, bytes: list.reduce((n, f) => n + fs.statSync(f).size, 0), reason: e.reason }
  })
  const upstreamScripts = walk(path.join(root, 'tools', 'extract')).map((f) => posix(path.relative(root, f)))

  // Everything in the corpus is either imported or covered by an exclusion: nothing is dropped without a reason.
  const imported = new Set(files.map((f) => f.from))
  const unaccounted = walk(root)
    .map((f) => posix(path.relative(root, f)))
    .filter((rel) => !rel.startsWith('.git') && !rel.startsWith('node_modules/'))
    .filter((rel) => !imported.has(rel) && !EXCLUSIONS.some((e) => rel === e.from || rel.startsWith(`${e.from}/`)))
  if (unaccounted.length) die(`corpus files that are neither imported nor excluded with a reason:\n  ${unaccounted.slice(0, 20).join('\n  ')}`)

  return { files, directories, exclusions, upstreamScripts }
}

function manifestOf({ files, directories, exclusions, upstreamScripts }) {
  return {
    manifestVersion: 1,
    generator: GENERATOR,
    source: { repository: 'hayzoUI', branch: 'knowledge-base', commit: CORPUS_COMMIT, commitShort: CORPUS_COMMIT_SHORT },
    totals: { files: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0) },
    directories,
    exclusions,
    upstreamScripts,
    files: files.map(({ content: _content, ...rest }) => rest),
  }
}

/** Pretty at the top level, one line per entry inside the long arrays, so that a diff reads file by file. */
function serialize(manifest) {
  const lines = ['{']
  const keys = Object.keys(manifest)
  keys.forEach((key, index) => {
    const value = manifest[key]
    const comma = index === keys.length - 1 ? '' : ','
    if (Array.isArray(value)) {
      lines.push(`  ${JSON.stringify(key)}: [`)
      value.forEach((item, i) => lines.push(`    ${JSON.stringify(item)}${i === value.length - 1 ? '' : ','}`))
      lines.push(`  ]${comma}`)
    } else {
      lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(value)}${comma}`)
    }
  })
  lines.push('}')
  return `${lines.join('\n')}\n`
}

/** Compares the tree with a manifest. Returns a list of differences; empty means identical. */
export function verifyTree(manifest, repo = REPO) {
  const problems = []
  const listed = new Set()
  for (const file of manifest.files) {
    listed.add(file.path)
    const abs = path.join(repo, file.path)
    if (!fs.existsSync(abs)) {
      problems.push(`missing: ${file.path}`)
      continue
    }
    const content = fs.readFileSync(abs)
    if (content.length !== file.bytes) problems.push(`size differs: ${file.path} (manifest ${file.bytes}, tree ${content.length})`)
    else if (sha256(content) !== file.sha256) problems.push(`content differs: ${file.path}`)
  }
  for (const dir of MANAGED) {
    for (const abs of walk(path.join(repo, dir))) {
      const rel = posix(path.relative(repo, abs))
      if (!listed.has(rel)) problems.push(`not in the manifest: ${rel}`)
    }
  }
  for (const dir of manifest.directories) {
    const inside = manifest.files.filter((f) => f.path.startsWith(`${dir.path}/`))
    const bytes = inside.reduce((n, f) => n + f.bytes, 0)
    if (inside.length !== dir.files || bytes !== dir.bytes) problems.push(`directory totals differ: ${dir.path} (manifest ${dir.files} files / ${dir.bytes} bytes, file list ${inside.length} / ${bytes})`)
  }
  const total = manifest.files.reduce((n, f) => n + f.bytes, 0)
  if (manifest.totals.files !== manifest.files.length || manifest.totals.bytes !== total) problems.push('totals differ from the file list')
  return problems
}

export function readManifest(repo = REPO) {
  const file = path.join(repo, 'knowledge', 'MANIFEST.json')
  if (!fs.existsSync(file)) die('knowledge/MANIFEST.json not found. Run the import first: node knowledge/tools/import.mjs --from <corpus>')
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function main() {
  const args = process.argv.slice(2)
  const flag = (name) => args.includes(name)
  const fromIndex = args.indexOf('--from')
  const from = fromIndex >= 0 ? args[fromIndex + 1] : undefined

  if (flag('--verify')) {
    const manifest = readManifest()
    const problems = verifyTree(manifest)
    if (problems.length) {
      console.error(`knowledge tree does not match MANIFEST.json (${problems.length}):`)
      for (const p of problems.slice(0, 40)) console.error(`  ${p}`)
      console.error('Corpus files are never edited in place. Restore them with: node knowledge/tools/import.mjs --from <corpus>')
      process.exit(1)
    }
    console.log(`verified ${manifest.totals.files} files, ${manifest.totals.bytes} bytes, corpus ${manifest.source.commitShort}`)
    return
  }

  // --allow-unpinned compares by content only. Writing from such a checkout would produce a manifest that names
  // the pinned commit for bytes that never were at that commit.
  if (flag('--allow-unpinned') && !flag('--check')) die('[unpinned-write] --allow-unpinned only works with --check. To import, use a clean checkout of the knowledge-base branch at ' + CORPUS_COMMIT_SHORT + ' (or change CORPUS_COMMIT deliberately).')
  const root = resolveCorpus(from)
  corpusCommit(root, flag('--allow-unpinned'))
  const planned = plan(root)
  const manifest = manifestOf(planned)
  const text = serialize(manifest)

  if (flag('--check')) {
    const problems = verifyTree(manifest)
    const current = fs.existsSync(MANIFEST) ? fs.readFileSync(MANIFEST, 'utf8') : ''
    if (current !== text) problems.unshift('knowledge/MANIFEST.json differs from what the import would write')
    if (problems.length) {
      console.error(`import is stale (${problems.length}):`)
      for (const p of problems.slice(0, 40)) console.error(`  ${p}`)
      process.exit(1)
    }
    console.log(`up to date: ${manifest.totals.files} files, ${manifest.totals.bytes} bytes, corpus ${CORPUS_COMMIT_SHORT}`)
    return
  }

  let written = 0
  for (const file of planned.files) {
    const abs = path.join(REPO, file.path)
    if (fs.existsSync(abs) && fs.readFileSync(abs).equals(file.content)) continue
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, file.content)
    written++
  }
  const listed = new Set(planned.files.map((f) => f.path))
  let removed = 0
  for (const dir of MANAGED) {
    for (const abs of walk(path.join(REPO, dir))) {
      if (listed.has(posix(path.relative(REPO, abs)))) continue
      fs.rmSync(abs)
      removed++
    }
  }
  fs.writeFileSync(MANIFEST, text)
  console.log(`imported ${manifest.totals.files} files, ${manifest.totals.bytes} bytes from corpus ${CORPUS_COMMIT_SHORT} (${written} written, ${removed} stale removed)`)
  for (const d of manifest.directories) console.log(`  ${d.path.padEnd(48)} ${String(d.files).padStart(4)} files ${String(d.bytes).padStart(9)} bytes  ${d.use}`)
  console.log(`excluded: ${manifest.exclusions.map((e) => `${e.from} (${e.kind})`).join(', ')}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
