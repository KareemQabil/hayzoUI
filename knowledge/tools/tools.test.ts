/**
 * Tests of the knowledge tooling: the import manifest, the validator and the notice. They prove the tools, not
 * the corpus: a passing run says the tree is the pinned import and is well-formed, never that a fact is true.
 */
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { CORPUS_COMMIT, readManifest, verifyTree } from './import.mjs'
import { loadRecords } from './lib/corpus.mjs'
import { inventory, renderNotice } from './notice.mjs'
import { renderReport, validateCorpus } from './validate.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const node = (...args: string[]) => execFileSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' })

type CorpusRecord = ReturnType<typeof loadRecords>[number]
/** A deep copy of the corpus records with one record altered, for proving that a check fires. */
const BASE_RECORDS = loadRecords()
function altered(rel: string, change: (doc: any) => void): CorpusRecord[] {
  const records = structuredClone(BASE_RECORDS)
  const record = records.find((r) => r.rel === rel)
  if (!record) throw new Error(`no record ${rel}`)
  change(record.doc)
  return records
}
const errorsOf = (records: CorpusRecord[], rel: string) =>
  validateCorpus({ records })
    .errors.filter((e) => e.file === rel)
    .map((e) => e.message)

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('import manifest', () => {
  test('KN-01 the README commands run as written: the tree verifies against the manifest and the corpus validates', () => {
    expect(node('knowledge/tools/import.mjs', '--verify')).toMatch(/^verified 602 files, 6545336 bytes, corpus b833d48/)
    expect(node('knowledge/tools/validate.mjs')).toMatch(/582 files, 0 errors, \d+ findings, corpus b833d48/)
  })

  test('KN-02 every imported file has the size and sha256 the manifest records, and nothing unlisted sits beside them', () => {
    expect(verifyTree(readManifest())).toEqual([])
  })

  test('KN-03 the manifest is pinned to one corpus commit and its totals follow from its file list', () => {
    const manifest = readManifest()
    expect(manifest.source.commit).toBe(CORPUS_COMMIT)
    expect(manifest.source.commit).toMatch(/^[0-9a-f]{40}$/)
    const paths = manifest.files.map((f: { path: string }) => f.path)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths).toEqual([...paths].sort())
    for (const file of manifest.files) expect(file.sha256, file.path).toMatch(/^[0-9a-f]{64}$/)
    expect(manifest.directories.reduce((n: number, d: { files: number }) => n + d.files, 0)).toBe(manifest.totals.files)
    expect(manifest.directories.reduce((n: number, d: { bytes: number }) => n + d.bytes, 0)).toBe(manifest.totals.bytes)
    // The three documents are the only adapted files, and each records the hash of the text it was made from.
    const adapted = manifest.files.filter((f: { adapted?: boolean }) => f.adapted)
    expect(adapted.map((f: { path: string }) => f.path)).toEqual(['knowledge/docs/DATA_MODEL.md', 'knowledge/docs/RESEARCH_PROTOCOL.md', 'knowledge/docs/SOURCES.md'])
    for (const file of adapted) expect(file.upstreamSha256).toMatch(/^[0-9a-f]{64}$/)
  })

  test('KN-04 exclusions are listed with a reason, and what was excluded for its licence or size is not in the tree', () => {
    const manifest = readManifest()
    for (const e of manifest.exclusions) {
      expect(e.reason.length, e.from).toBeGreaterThan(20)
      expect(['licence', 'size', 'scope', 'rewritten']).toContain(e.kind)
    }
    const from = manifest.exclusions.map((e: { from: string }) => e.from)
    expect(from).toEqual(expect.arrayContaining(['data/tokens/reference/polaris.json', 'data/fonts/vazir-code.json', 'data/catalog/libraries', 'data/icons/sources']))
    for (const gone of ['data/tokens/reference/polaris.json', 'data/fonts/vazir-code.json', 'data/catalog/libraries', 'data/icons/sources', 'data/icons/gaps.json', 'data/icons/mirror-evidence.json']) {
      expect(fs.existsSync(path.join(REPO, 'knowledge', gone)), gone).toBe(false)
    }
    expect(manifest.files.some((f: { from: string }) => /polaris|vazir-code|catalog\/libraries|icons\/sources/.test(f.from))).toBe(false)
  })

  test('KN-05 regulatory research is kept outside knowledge/data and no table compiler reads it', () => {
    const manifest = readManifest()
    const referenceOnly = manifest.directories.filter((d: { use: string }) => d.use === 'reference-only')
    expect(referenceOnly.map((d: { from: string }) => d.from).sort()).toEqual(['data/finance/commercial-register', 'data/finance/e-invoicing', 'data/finance/national-id', 'data/finance/tax-id', 'data/finance/vat'])
    for (const dir of referenceOnly) expect(dir.path.startsWith('knowledge/reference/finance/'), dir.path).toBe(true)
    expect(fs.readdirSync(path.join(REPO, 'knowledge', 'data', 'finance'))).toEqual(['iban'])
    const compileDir = path.join(REPO, 'knowledge', 'compile')
    for (const file of fs.readdirSync(compileDir).filter((f) => f.endsWith('.mjs'))) {
      const text = fs.readFileSync(path.join(compileDir, file), 'utf8')
      expect(/reference\/finance|reference['"`, ]+finance|finance\/(vat|tax-id|national-id|e-invoicing|commercial-register)/.test(text), `${file} must not read reference-only research`).toBe(false)
    }
  })

  test('KN-06 seed 20261223: over 600 random single changes to a small tree, verifyTree reports each one and is silent after it is undone', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-kn-'))
    try {
      const sha = (bytes: Buffer) => crypto.createHash('sha256').update(bytes).digest('hex')
      const files = Array.from({ length: 8 }, (_, i) => ({ path: `knowledge/data/set${i % 3}/f${i}.json`, content: Buffer.from(JSON.stringify({ id: i, text: 'قيمة'.repeat(i + 1) })) }))
      for (const f of files) {
        fs.mkdirSync(path.dirname(path.join(root, f.path)), { recursive: true })
        fs.writeFileSync(path.join(root, f.path), f.content)
      }
      const manifest = {
        files: files.map((f) => ({ path: f.path, bytes: f.content.length, sha256: sha(f.content) })),
        directories: [0, 1, 2].map((d) => {
          const inside = files.filter((f) => f.path.startsWith(`knowledge/data/set${d}/`))
          return { path: `knowledge/data/set${d}`, files: inside.length, bytes: inside.reduce((n, f) => n + f.content.length, 0) }
        }),
        totals: { files: files.length, bytes: files.reduce((n, f) => n + f.content.length, 0) },
      }
      expect(verifyTree(manifest, root)).toEqual([])
      const random = mulberry32(20261223)
      for (let i = 0; i < 600; i++) {
        const target = files[Math.floor(random() * files.length)]!
        const abs = path.join(root, target.path)
        const kind = Math.floor(random() * 5)
        let expected: RegExp
        let undo: () => void = () => fs.writeFileSync(abs, target.content)
        if (kind === 0) {
          const changed = Buffer.from(target.content)
          const at = Math.floor(random() * changed.length)
          changed[at] = changed[at]! ^ (1 + Math.floor(random() * 255))
          fs.writeFileSync(abs, changed)
          expected = /^content differs: /
        } else if (kind === 1) {
          fs.writeFileSync(abs, target.content.subarray(0, Math.floor(random() * (target.content.length - 1))))
          expected = /^size differs: /
        } else if (kind === 2) {
          fs.writeFileSync(abs, Buffer.concat([target.content, Buffer.from(' ')]))
          expected = /^size differs: /
        } else if (kind === 3) {
          fs.rmSync(abs)
          expected = /^missing: /
        } else {
          const extra = path.join(path.dirname(abs), `extra-${i}.json`)
          fs.writeFileSync(extra, '{}')
          expected = /^not in the manifest: /
          undo = () => fs.rmSync(extra)
        }
        const problems = verifyTree(manifest, root)
        expect(problems.length, `iteration ${i}, change kind ${kind}`).toBe(1)
        expect(problems[0]).toMatch(expected)
        undo()
        expect(verifyTree(manifest, root)).toEqual([])
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('validator', () => {
  const result = validateCorpus()

  test('KN-07 the imported corpus has no errors, and its known weaknesses are reported as findings, not hidden', () => {
    expect(result.errors).toEqual([])
    expect(result.files).toBe(582)
    const count = (code: string) => result.findings.filter((f) => f.code === code).length
    // Every region names the calendar "gregorian"; the calendar record's id is "gregory".
    expect(count('XR-CALENDAR-CLDR-ID')).toBe(22)
    expect(count('FX-NO-EXPECTED')).toBe(14)
    expect(count('XR-RULE-NO-FIXTURE')).toBe(27)
    expect(count('XR-REGION-NO-IBAN')).toBe(1)
    expect(count('SRC-NESTED-ONLY')).toBeGreaterThan(0)
  })

  test('KN-08 cross-references: a rule, fixture case, region, calendar, pattern or icon concept that points nowhere is an error', () => {
    expect(errorsOf(altered('data/rules/R-NUM-001.json', (d) => d.data.fixtures.push('no-such-set')), 'data/rules/R-NUM-001.json')).toContain('fixtures: no fixture set "no-such-set"')
    expect(errorsOf(altered('data/rules/R-NUM-001.json', (d) => (d.data.related = ['R-NOPE-999'])), 'data/rules/R-NUM-001.json')).toContain('related: no rule "R-NOPE-999"')
    expect(errorsOf(altered('data/fixtures/amounts.json', (d) => d.data.rules.push('R-NOPE-999')), 'data/fixtures/amounts.json')).toContain('rules: no rule "R-NOPE-999"')
    expect(errorsOf(altered('data/fixtures/amounts-harvested.json', (d) => (d.data.cases[0].rules = ['R-NOPE-999'])), 'data/fixtures/amounts-harvested.json')).toContain('case CI-F01: no rule "R-NOPE-999"')
    expect(errorsOf(altered('data/regions/EG.json', (d) => (d.data.currency.primary = 'XXX')), 'data/regions/EG.json')).toContain('currency: no currency "XXX"')
    expect(errorsOf(altered('data/regions/EG.json', (d) => d.data.calendars.push('julian')), 'data/regions/EG.json')).toContain('calendars: no calendar "julian" by id or cldrId')
    expect(errorsOf(altered('data/regions/EG.json', (d) => (d.data.phone.callingCode = '21')), 'data/regions/EG.json')[0]).toMatch(/calling code 21 differs/)
    expect(errorsOf(altered('data/patterns/combobox.json', (d) => d.data.components.push('no-such-component')), 'data/patterns/combobox.json')).toContain('components: no component "no-such-component"')
    expect(errorsOf(altered('data/icons/core-set.json', (d) => (d.data.content.concepts[0].mirrorRule = 'no-such-rule')), 'data/icons/core-set.json')[0]).toMatch(/no mirror rule "no-such-rule"/)
  })

  test('KN-09 envelope: a wrong id, a duplicate case id and an extraction script the corpus never had are errors', () => {
    expect(errorsOf(altered('data/regions/EG.json', (d) => (d.id = 'SA')), 'data/regions/EG.json').some((m) => m.includes('does not match the file path'))).toBe(true)
    expect(errorsOf(altered('data/fixtures/amounts.json', (d) => (d.data.cases[1].id = d.data.cases[0].id)), 'data/fixtures/amounts.json')).toContain('duplicate case id "AM-001"')
    expect(errorsOf(altered('data/fixtures/amounts.json', (d) => (d.data.cases[1].id = 'CI-F01')), 'data/fixtures/amounts.json')[0]).toMatch(/case id "CI-F01" is also used by fixture set "amounts-harvested"/)
    expect(errorsOf(altered('data/phone/EG.json', (d) => (d.provenance.script = 'tools/extract/phone/invented.mjs')), 'data/phone/EG.json')[0]).toMatch(/is not an extraction script of the corpus at b833d48/)
    expect(errorsOf(altered('data/phone/EG.json', (d) => (d.provenance.sources = [])), 'data/phone/EG.json')).toContain('/provenance/sources must list at least one source unless method is "authored"')
  })

  test('KN-10 nested provenance: a field path that names nothing, an undated nested source and an invalid confidence are errors', () => {
    expect(errorsOf(altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].path = 'symbol.nope')), 'data/currencies/SAR.json')[0]).toMatch(/path "symbol.nope" names no field/)
    expect(errorsOf(altered('data/currencies/SAR.json', (d) => delete d.data.fieldProvenance[0].sources[0].retrievedAt), 'data/currencies/SAR.json').some((m) => m.includes('has no valid retrievedAt date'))).toBe(true)
    expect(errorsOf(altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].confidence = 'certain')), 'data/currencies/SAR.json').some((m) => m.includes('/data/fieldProvenance/0/confidence must be one of'))).toBe(true)
    expect(errorsOf(altered('data/finance/iban/EG.json', (d) => (d.data.claims[0].confidence = 'sure')), 'data/finance/iban/EG.json').some((m) => m.includes('/data/claims/0/confidence must be one of'))).toBe(true)
  })

  test('KN-11 nested provenance: a file marked verified that holds a needs-review claim, and a sourceless field, are findings', () => {
    const verified = validateCorpus({ records: altered('data/finance/iban/EG.json', (d) => (d.data.claims[0].confidence = 'needs-review')) })
    expect(verified.findings.filter((f) => f.code === 'NP-FILE-ABOVE-NESTED').map((f) => f.file)).toEqual(['data/finance/iban/EG.json'])
    const sourceless = validateCorpus({ records: altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].sources = [])) })
    expect(sourceless.findings.filter((f) => f.code === 'NP-NO-SOURCES').map((f) => f.file)).toEqual(['data/currencies/SAR.json'])
    expect(result.findings.filter((f) => f.code === 'NP-FILE-ABOVE-NESTED' || f.code === 'NP-NO-SOURCES')).toEqual([])
  })

  test('KN-12 confidence mix: every record is counted once at file level, and what the corpus marks needs-review stays counted as such', () => {
    expect(result.fileMix.reduce((n, m) => n + m.total, 0)).toBe(result.files)
    for (const m of result.fileMix) expect(m.verified + m['needs-review'] + m.unverified, m.dataset).toBe(m.total)
    const file = (dataset: string) => result.fileMix.find((m) => m.dataset === dataset)!
    expect(file('data/regions')).toMatchObject({ total: 22, verified: 0, 'needs-review': 22 })
    expect(file('data/rules')).toMatchObject({ total: 91, verified: 0, 'needs-review': 91 })
    expect(file('data/currencies')).toMatchObject({ total: 25, verified: 2, 'needs-review': 23 })
    const nested = (dataset: string, layer: string) => result.nestedMix.find((m) => m.dataset === dataset && m.layer === layer)!
    // The file badge hides this: all 22 regions are needs-review because of one authored field each.
    expect(nested('data/regions', 'fieldProvenance')).toMatchObject({ total: 22, 'needs-review': 22 })
    expect(nested('data/currencies', 'fieldProvenance')).toMatchObject({ total: 49, verified: 2, 'needs-review': 47 })
    expect(nested('data/field-reports', 'reports')).toMatchObject({ total: 327, verified: 243, 'needs-review': 84 })
    expect(nested('reference/finance/vat', 'claims')).toMatchObject({ total: 83, verified: 25, 'needs-review': 58 })
  })

  test('KN-13 the committed corpus report is what the validator writes today', () => {
    expect(fs.readFileSync(path.join(REPO, 'docs', 'knowledge', 'CORPUS_REPORT.md'), 'utf8')).toBe(renderReport(result))
  })
})

describe('notice', () => {
  test('KN-14 every licence string in the corpus has a decision in licences.json, and no record cites an excluded licence', () => {
    const { unknown, groups, table } = inventory()
    expect(unknown).toEqual([])
    for (const group of groups) expect(table.licences[group.license].class, group.license).not.toBe('excluded')
    for (const entry of Object.values(table.licences) as { class: string; ship: string; note: string }[]) {
      expect(Object.keys(table.classes)).toContain(entry.class)
      expect(['ok', 'notice', 'review', 'never']).toContain(entry.ship)
      expect(entry.note.length).toBeGreaterThan(10)
    }
  })

  test('KN-15 NOTICE.md is current and lists the sources cited only inside records, which the upstream source list misses', () => {
    const notice = fs.readFileSync(path.join(REPO, 'knowledge', 'NOTICE.md'), 'utf8')
    expect(notice).toBe(renderNotice())
    const upstream = fs.readFileSync(path.join(REPO, 'knowledge', 'docs', 'SOURCES.md'), 'utf8')
    const nestedOnly = inventory().sources.filter((s) => s.nestedOnly)
    expect(nestedOnly.map((s) => s.name)).toEqual(expect.arrayContaining(['Wikipedia (en): List of circulating currencies', 'Wikipedia (ar): قائمة العملات المتداولة', 'Saudi Central Bank (SAMA): Saudi riyal symbol']))
    for (const source of nestedOnly) {
      expect(notice, source.name).toContain(source.name)
      expect(upstream.includes(`[${source.name}]`), `${source.name} is in the upstream list after all`).toBe(false)
    }
  })

  test('KN-16 sources that ship in generated tables under share-alike, copyleft or unrecorded terms are flagged for review', () => {
    const { table } = inventory()
    for (const licence of ['CC-BY-SA-4.0', 'CC-BY-SA-4.0, facts only', 'LGPL-3.0, facts only', 'SWIFT publication, facts only; repository is MIT']) {
      expect(table.licences[licence].ship, licence).toBe('review')
    }
    const notice = fs.readFileSync(path.join(REPO, 'knowledge', 'NOTICE.md'), 'utf8')
    const review = notice.slice(notice.indexOf('## يحتاج إلى قرار'), notice.indexOf('## مرجعي فقط'))
    expect(review).toContain('`CC-BY-SA-4.0`')
    expect(review).toContain('`LGPL-3.0, facts only`')
  })
})

describe('tools under attack', () => {
  const run = (...args: string[]) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), err: '' }
    } catch (error) {
      const e = error as { status: number; stdout: string; stderr: string }
      return { code: e.status, out: e.stdout, err: e.stderr }
    }
  }
  /** A handful of small records of different kinds: enough for the per-record checks, fast enough to fuzz. */
  const SAMPLE = ['data/regions/EG.json', 'data/currencies/EGP.json', 'data/phone/EG.json', 'data/finance/iban/EG.json', 'data/calendar/gregory.json', 'data/rules/R-NUM-001.json', 'data/fixtures/phones-harvested.json', 'data/fixtures/phone-inputs.json', 'data/patterns/switch.json', 'data/catalog/universe/switch.json', 'reference/finance/vat/EG.json', 'data/field-reports/base-ui.json']
  const sampleRecords = BASE_RECORDS.filter((r) => SAMPLE.includes(r.rel))
  const sample = () => structuredClone(sampleRecords)

  test('KN-17 a record that is not an object, has no data, or holds null where an entry belongs is reported as an error and never crashes the validator', () => {
    const broken: [string, (doc: any, record: any) => void][] = [
      ['data/regions/EG.json', (_d, r) => (r.doc = null)],
      ['data/regions/EG.json', (_d, r) => (r.doc = [])],
      ['data/regions/EG.json', (_d, r) => (r.doc = 'EG')],
      ['data/regions/EG.json', (d) => delete d.data],
      ['data/regions/EG.json', (d) => (d.data = null)],
      ['data/regions/EG.json', (d) => delete d.provenance],
      ['data/regions/EG.json', (d) => (d.data.currency.alsoUsed = 'USD')],
      ['data/regions/EG.json', (d) => (d.data.calendars = null)],
      ['data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0] = null)],
      ['data/currencies/SAR.json', (d) => (d.data.fieldProvenance = { 0: {} })],
      ['data/currencies/SAR.json', (d) => (d.data.arabLeagueRegions = 'SA')],
      ['data/finance/iban/EG.json', (d) => (d.data.claims[0] = null)],
      ['data/finance/iban/EG.json', (d) => (d.data.claims = 'none')],
      ['data/fixtures/amounts.json', (d) => delete d.data.cases],
      ['data/fixtures/amounts.json', (d) => (d.data.cases[0] = null)],
      ['data/fixtures/amounts.json', (d) => (d.data.cases[0].rules = 'R-NUM-001')],
      ['data/fixtures/amounts.json', (d) => delete d.provenance],
      ['data/rules/R-NUM-001.json', (d) => (d.data.fixtures = 'amounts')],
      ['data/calendar/gregory.json', (d) => (d.data.preferredIn[0] = null)],
      ['data/icons/core-set.json', (d) => (d.data.content.concepts[0] = null)],
      ['data/icons/mirror-rules.json', (d) => (d.data.content.rules[0] = null)],
      ['data/field-reports/base-ui.json', (d) => (d.data.reports[0] = null)],
    ]
    for (const [rel, change] of broken) {
      const records = structuredClone(BASE_RECORDS)
      const record = records.find((r) => r.rel === rel)!
      change(record.doc, record)
      let result: ReturnType<typeof validateCorpus> | undefined
      expect(() => (result = validateCorpus({ records })), `${rel}: ${change}`).not.toThrow()
      expect(result!.errors.filter((e) => e.file === rel).length, `${rel}: ${change}`).toBeGreaterThan(0)
    }
  }, 120_000)

  test('KN-18 seed 20261226: 600 random corruptions of a record (a node replaced by null, a string, an array, an object or a number) never crash the validator', () => {
    const random = mulberry32(20261226)
    const junk = [null, '', 'x', [], {}, 0, [null], { id: null }, true]
    let reported = 0
    for (let i = 0; i < 600; i++) {
      const records = sample()
      const record = records[Math.floor(random() * records.length)]!
      // Walk to a random depth and replace what is there.
      let at: any = record.doc
      let parent: any = record
      let key: string | number = 'doc'
      for (let depth = Math.floor(random() * 5); depth > 0 && at !== null && typeof at === 'object'; depth--) {
        const keys = Object.keys(at)
        if (keys.length === 0) break
        parent = at
        key = keys[Math.floor(random() * keys.length)]!
        at = at[key]
      }
      parent[key] = junk[Math.floor(random() * junk.length)]
      let result: ReturnType<typeof validateCorpus> | undefined
      expect(() => (result = validateCorpus({ records })), `iteration ${i}: ${record.rel} at ${String(key)}`).not.toThrow()
      if (result!.errors.some((e) => e.file === record.rel)) reported++
    }
    // Most corruptions break the schema; a few land on a free-form field and are legitimately silent.
    expect(reported).toBeGreaterThan(400)
  }, 120_000)

  test('KN-19 a field path is resolved on the record itself: "constructor", "toString" and "__proto__" name no field, and an id repeated inside data must equal the record id', () => {
    for (const path of ['constructor', 'toString', '__proto__', 'name.constructor', 'symbol.hasOwnProperty', 'regions.map']) {
      expect(errorsOf(altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].path = path)), 'data/currencies/SAR.json'), path).toContain(`/data/fieldProvenance/0/path ${JSON.stringify(path)} names no field of this record`)
    }
    // A path into an array by index is a real field.
    expect(errorsOf(altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].path = 'regions.0')), 'data/currencies/SAR.json')).toEqual([])
    expect(errorsOf(altered('data/phone/EG.json', (d) => (d.data.region = 'SA')), 'data/phone/EG.json')).toContain('/data/region is "SA" but the record\'s id is "EG"')
    expect(errorsOf(altered('data/regions/EG.json', (d) => (d.data.code = 'eg')), 'data/regions/EG.json')).toContain('/data/code is "eg" but the record\'s id is "EG"')
    expect(errorsOf(altered('data/currencies/EGP.json', (d) => (d.data.code = 'SAR')), 'data/currencies/EGP.json')).toContain('/data/code is "SAR" but the record\'s id is "EGP"')
    expect(errorsOf(altered('data/rules/R-NUM-001.json', (d) => (d.data.id = 'R-NUM-002')), 'data/rules/R-NUM-001.json')).toContain('/data/id is "R-NUM-002" but the record\'s id is "R-NUM-001"')
  }, 120_000)

  test('KN-50 a fixture string and the code points recorded beside it must be the same characters: an invisible mark, a look-alike digit or letter, a lost tashkeel is an error naming the case', () => {
    const inText = (id: string, change: (text: string) => string) =>
      errorsOf(
        altered('data/fixtures/phone-inputs.json', (d) => {
          const c = d.data.cases.find((x: { id: string }) => x.id === id)
          c.input.text = change(c.input.text)
        }),
        'data/fixtures/phone-inputs.json',
      )
    // In the corpus as imported every recorded pair agrees.
    expect(validateCorpus().checks.find((c) => c.id === 'fixture text ↔ code points')).toMatchObject({ checked: 505, dangling: 0 })
    // PI-007 is «+٢٠ ١٠ ١٢٣٤ ٥٦٧٨».
    expect(inText('PI-007', (t) => `${t}\u200f`)).toEqual(['case PI-007/input/codePoints: records 16 code points but the text has 17'])
    expect(inText('PI-007', (t) => `\u202a${t}\u202c`)[0]).toMatch(/^case PI-007\/input\/codePoints: code point 0 is recorded as U\+002B but the text has U\+202A/)
    expect(inText('PI-007', (t) => t.replace('٤', '۴'))).toEqual(['case PI-007/input/codePoints: code point 10 is recorded as U+0664 but the text has U+06F4'])
    expect(inText('PI-007', (t) => t.replace('٢', '2'))).toEqual(['case PI-007/input/codePoints: code point 1 is recorded as U+0662 but the text has U+0032'])
    expect(inText('PI-007', (t) => t.replace(' ', '\u00a0'))).toEqual(['case PI-007/input/codePoints: code point 3 is recorded as U+0020 but the text has U+00A0'])
    expect(inText('PI-007', () => '')).toEqual(['case PI-007/input/codePoints: code point 0 is recorded as U+002B but the text has nothing'])
    const pair = (change: (c: any) => void) => errorsOf(altered('data/fixtures/search-pairs.json', (d) => change(d.data.cases[0])), 'data/fixtures/search-pairs.json')
    expect(pair((c) => (c.input.target = c.input.target.normalize('NFD') + '\u064e')).length).toBe(1)
    expect(pair((c) => (c.input.query = `ـ${c.input.query}`))[0]).toMatch(/\/input\/queryCodePoints: code point 0 is recorded as U\+[0-9A-F]{4} but the text has U\+0640/)
    // Long strings record their first 16 code points and "… N more": a change in the head or in the length is seen.
    const long = (change: (text: string) => string) =>
      errorsOf(
        altered('data/fixtures/text-stress.json', (d) => {
          const c = d.data.cases.find((x: { id: string }) => x.id === 'TS-079')
          c.input.text = change(c.input.text)
        }),
        'data/fixtures/text-stress.json',
      )
    expect(long((t) => t)).toEqual([])
    expect(long((t) => t.slice(1))).toEqual(['case TS-079/input/codePoints: records 131 code points but the text has 130'])
    expect(long((t) => `\u2066${t.slice(1)}`)).toEqual(['case TS-079/input/codePoints: code point 0 is recorded as U+2067 but the text has U+2066'])
    // A surrogate pair is one code point, as recorded.
    expect(errorsOf(altered('data/fixtures/phone-inputs.json', (d) => Object.assign(d.data.cases[0].input, { text: '😀١', codePoints: ['U+1F600', 'U+0661'] })), 'data/fixtures/phone-inputs.json')).toEqual([])
  }, 120_000)

  test('KN-51 a mistyped path or option is a usage error with exit code 2, never "0 errors"', () => {
    const path = run('knowledge/tools/validate.mjs', 'knowledge/data/regoins')
    expect(path.code).toBe(2)
    expect(path.err).toMatch(/\[bad-arguments\] no corpus record under knowledge\/data\/regoins/)
    const option = run('knowledge/tools/validate.mjs', '--stric')
    expect(option.code).toBe(2)
    expect(option.err).toMatch(/\[bad-arguments\] unknown option --stric/)
    // The same command with the right spelling is scoped to that folder and exits 0.
    const scoped = run('knowledge/tools/validate.mjs', 'knowledge/data/regions')
    expect(scoped.code).toBe(0)
    expect(scoped.out).toMatch(/582 files, 0 errors, 23 findings/)
    expect(run('knowledge/tools/validate.mjs', '--strict').code).toBe(1)
  }, 120_000)

  test('KN-52 the import refuses to write from a checkout it cannot pin, and the tree is untouched', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-kn-'))
    try {
      const before = fs.readFileSync(path.join(REPO, 'knowledge', 'MANIFEST.json'), 'utf8')
      const unpinned = run('knowledge/tools/import.mjs', '--from', empty, '--allow-unpinned')
      expect(unpinned.code).toBe(1)
      expect(unpinned.err).toMatch(/\[unpinned-write\] --allow-unpinned only works with --check/)
      const notACorpus = run('knowledge/tools/import.mjs', '--from', empty, '--check')
      expect(notACorpus.code).toBe(1)
      expect(notACorpus.err).toMatch(/does not look like the corpus/)
      expect(fs.readFileSync(path.join(REPO, 'knowledge', 'MANIFEST.json'), 'utf8')).toBe(before)
      expect(verifyTree(readManifest())).toEqual([])
    } finally {
      fs.rmSync(empty, { recursive: true, force: true })
    }
  })

  test('KN-53 verifyTree notices a manifest that disagrees with itself: totals, directory counts, a file listed twice', () => {
    const manifest = readManifest()
    expect(verifyTree({ ...manifest, totals: { ...manifest.totals, files: manifest.totals.files + 1 } })).toEqual(['totals differ from the file list'])
    expect(verifyTree({ ...manifest, totals: { ...manifest.totals, bytes: manifest.totals.bytes - 1 } })).toEqual(['totals differ from the file list'])
    const directories = structuredClone(manifest.directories)
    directories[0].bytes += 1
    expect(verifyTree({ ...manifest, directories })[0]).toMatch(/^directory totals differ: knowledge\/data\/regions/)
    const dropped = { ...manifest, files: manifest.files.slice(1) }
    const problems = verifyTree(dropped)
    expect(problems).toContain(`not in the manifest: ${manifest.files[0].path}`)
    expect(problems).toContain('totals differ from the file list')
    // Verification is repeatable and reads only: twice the same answer.
    expect(verifyTree(manifest)).toEqual(verifyTree(manifest))
  })

  test('KN-55 a licence string without a decision is caught: the inventory names it and the notice refuses to be written', () => {
    const table = structuredClone(inventory().table)
    delete table.licences['CC-BY-SA-4.0']
    expect(inventory({ table }).unknown).toEqual(['CC-BY-SA-4.0'])
    expect(() => renderNotice({ table })).toThrow(/licence strings with no entry in knowledge\/tools\/licences\.json: "CC-BY-SA-4\.0"/)
    // A new source under terms nobody has judged yet, cited inside one record only.
    const records = altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].sources[0].license = 'Some new terms'))
    const { sources } = validateCorpus({ records })
    expect(inventory({ sources }).unknown).toEqual(['Some new terms'])
    // A look-alike is a different string: a trailing space or a different dash does not borrow a decision.
    for (const license of ['MIT ', 'mit', 'CC-BY-SA‑4.0']) {
      const changed = validateCorpus({ records: altered('data/currencies/SAR.json', (d) => (d.data.fieldProvenance[0].sources[0].license = license)) })
      expect(inventory({ sources: changed.sources }).unknown, JSON.stringify(license)).toEqual([license])
    }
  }, 120_000)

  test('KN-54 validating twice gives the same result, and validating does not change the records it was given', () => {
    const records = loadRecords()
    const before = JSON.stringify(records)
    const first = validateCorpus({ records })
    const second = validateCorpus({ records })
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
    expect(JSON.stringify(records)).toBe(before)
    expect(renderReport(second)).toBe(renderReport(first))
  })
})
