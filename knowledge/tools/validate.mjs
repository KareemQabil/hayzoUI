#!/usr/bin/env node
/**
 * knowledge/tools/validate.mjs — validates the imported corpus.
 *
 *   node knowledge/tools/validate.mjs                        everything under knowledge/data and knowledge/reference
 *   node knowledge/tools/validate.mjs knowledge/data/regions  print problems of one directory or file only
 *                                                            (cross-references are still resolved against everything)
 *   node knowledge/tools/validate.mjs --report               also write docs/knowledge/CORPUS_REPORT.md
 *   node knowledge/tools/validate.mjs --json                 print the result as JSON instead of text
 *   node knowledge/tools/validate.mjs --strict               exit 1 on findings too, not only on errors
 *
 * Carried over from `tools/validate.mjs` of the knowledge-base branch (commit b833d48) and made stricter. It never
 * rewrites data. Two severities:
 *
 *   error    the corpus is broken: schema violation, an id that points nowhere, provenance that cannot be
 *            followed. Exit code 1.
 *   finding  a weakness that is really in the corpus at the pinned commit and can only be fixed upstream (for
 *            example every region naming the calendar `gregorian` while the calendar record's id is `gregory`).
 *            Reported with counts and examples; exit code stays 0 unless --strict.
 *
 * What the upstream validator checked, kept as is:
 *   - JSON Schema of the record's `kind` (Ajv 2020, strict: false); file not larger than 6 MB
 *   - sources present unless method is "authored"; `script` present when method is "extracted"
 * Changed because of where the files now live:
 *   - `provenance.script` is checked against the list of extraction scripts recorded in MANIFEST.json
 *     (the scripts stay on the knowledge-base branch)
 *   - ajv-formats is not a dependency of this repository; the two formats the schemas use (`date`, `uri`) are
 *     implemented below
 * Added:
 *   - envelope: id matches the file path and the id the record repeats inside `data`, no duplicate kind + id
 *   - fixtures: a string and the code points recorded beside it (`text` / `codePoints`, `query` /
 *     `queryCodePoints`, …) are the same characters, so an invisible or look-alike character cannot change
 *     unnoticed
 *   - cross-references: rule ↔ fixture set, fixture case → rule, rule → related rule, region ↔ currency,
 *     region ↔ calendar, region ↔ phone plan, IBAN → region, pattern → component, component → component,
 *     icon concept → mirror rule
 *   - nested provenance: `fieldProvenance` (path resolves, method and confidence are valid, sources present unless
 *     authored), `claims` (sources present, date present), every nested source carries a licence and a retrieval
 *     date, and the file-level confidence is not above the lowest confidence inside the record
 *   - the confidence mix per dataset, at file level and inside records
 *
 * "0 errors" means well-formed and internally consistent. It never means the facts are true.
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import { KNOWLEDGE, REPO, eachSource, loadRecords, posix, readManifest, writeIfChanged } from './lib/corpus.mjs'

const SCHEMA_DIR = path.join(KNOWLEDGE, 'schema')
const REPORT = path.join(REPO, 'docs', 'knowledge', 'CORPUS_REPORT.md')
const CONFIDENCE = ['verified', 'needs-review', 'unverified']
const RANK = { verified: 2, 'needs-review': 1, unverified: 0 }
const METHODS = ['extracted', 'derived', 'researched', 'authored']

/** `date` as ajv-formats defines it: a real calendar day written YYYY-MM-DD. */
function isDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return false
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= (days[month - 1] ?? 0)
}
/** `uri`: an absolute URI with a scheme and no whitespace. Slightly looser than ajv-formats (RFC 3986 grammar). */
function isUri(text) {
  return /^[a-z][a-z0-9+.-]*:\S+$/i.test(text) && URL.canParse(text)
}

function resolvePath(data, dotted) {
  let value = data
  for (const key of dotted.split('.')) {
    // Own properties only: "constructor" or "toString" names no field of a record.
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined
    value = value[key]
  }
  return value
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
/** The array, or an empty one when the schema was violated and the value is something else (already an error). */
const list = (value) => (Array.isArray(value) ? value : [])

/** The field of `data` that repeats the envelope id, per kind. */
const INNER_ID = { calendar: 'id', component: 'id', currency: 'code', pattern: 'id', phone: 'region', region: 'code', rule: 'id' }

const notation = (text) => [...text].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
/**
 * Fixtures record a string twice: as text and as code points in U+XXXX notation (`text` / `codePoints`,
 * `query` / `queryCodePoints`, `long` / `longCodePoints`, …), because the characters that matter here are often
 * invisible or look alike. Calls `pair()` for every pair found and `report(pointer, message)` for every pair that
 * disagrees. A string longer than 64 code points records its first 16 and "… N more".
 */
function eachCodePointMismatch(value, pointer, report, pair) {
  if (Array.isArray(value)) return value.forEach((item, i) => eachCodePointMismatch(item, `${pointer}/${i}`, report, pair))
  if (!isObject(value)) return
  for (const [key, recorded] of Object.entries(value)) {
    const m = /^(.*)[cC]odePoints$/.exec(key)
    const text = m ? value[m[1] === '' ? 'text' : m[1]] : undefined
    if (m && typeof text === 'string' && Array.isArray(recorded)) {
      pair()
      const actual = notation(text)
      const rest = /^… (\d+) more$/.exec(String(recorded.at(-1)))
      const head = rest ? recorded.slice(0, -1) : recorded
      const same = head.every((cp, i) => cp === actual[i]) && (rest ? actual.length === head.length + Number(rest[1]) : actual.length === head.length)
      if (!same) {
        const at = head.findIndex((cp, i) => cp !== actual[i])
        report(`${pointer}/${key}`, at >= 0 ? `code point ${at} is recorded as ${head[at]} but the text has ${actual[at] ?? 'nothing'}` : `records ${head.length + (rest ? Number(rest[1]) : 0)} code points but the text has ${actual.length}`)
      }
    }
    eachCodePointMismatch(recorded, `${pointer}/${key}`, report, pair)
  }
}

/** @type {{ ajv: import('ajv/dist/2020.js').default, kinds: Set<string>, schemaProblems: { file: string, message: string }[] } | null} */
let compiled = null
/** The schemas of knowledge/schema, compiled once per process. */
function schemas() {
  if (compiled) return compiled
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  ajv.addFormat('date', isDate)
  ajv.addFormat('uri', isUri)
  const kinds = new Set()
  /** @type {{ file: string, message: string }[]} */
  const schemaProblems = []
  for (const file of fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith('.schema.json')).sort()) {
    const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, file), 'utf8'))
    if (schema.$id !== file) schemaProblems.push({ file: `schema/${file}`, message: `$id must be "${file}"` })
    ajv.addSchema(schema)
    if (file !== 'common.schema.json') kinds.add(file.replace('.schema.json', ''))
  }
  compiled = { ajv, kinds, schemaProblems }
  return compiled
}

/**
 * Validates corpus records and returns `{ files, errors, findings, checks, fileMix, nestedMix, fixtureSets,
 * sources, retrievedAt }`. `records` defaults to everything under knowledge/data and knowledge/reference; tests
 * pass altered copies to prove that each check fires.
 */
export function validateCorpus({ records = loadRecords() } = {}) {
  const manifest = readManifest()
  const upstreamScripts = new Set(manifest.upstreamScripts)
  const { ajv, kinds, schemaProblems } = schemas()

  /** @type {{ file: string, message: string }[]} */
  const errors = schemaProblems.map((p) => ({ ...p }))
  /** @type {{ code: string, file: string, message: string }[]} */
  const findings = []
  const checks = []
  const error = (file, message) => errors.push({ file, message })
  const finding = (code, file, message) => findings.push({ code, file, message })
  /** Registers a cross-reference check and returns a counter for it. */
  const check = (id, what) => {
    const entry = { id, what, checked: 0, dangling: 0, oneWay: 0 }
    checks.push(entry)
    return entry
  }

  const byKind = new Map()
  const seenIds = new Map()
  const fileMix = new Map()
  const nestedMix = new Map()
  const sources = new Map()
  const retrieved = new Map()
  const bump = (map, key, confidence) => {
    const entry = map.get(key) ?? { verified: 0, 'needs-review': 0, unverified: 0, total: 0 }
    if (confidence in entry) entry[confidence]++
    entry.total++
    map.set(key, entry)
  }

  // ── per record: schema, envelope, provenance at every level ────────────────────────────────────────────────
  for (const record of records) {
    const { rel, doc } = record
    if (record.error) {
      error(rel, `not valid JSON: ${record.error}`)
      continue
    }
    if (!isObject(doc)) {
      error(rel, 'not a JSON object; a record is an envelope { kind, schemaVersion, id, provenance, data }')
      continue
    }
    if (!kinds.has(doc.kind)) {
      error(rel, `unknown kind ${JSON.stringify(doc.kind)}; expected one of: ${[...kinds].join(', ')}`)
      continue
    }
    const schemaCheck = ajv.getSchema(`${doc.kind}.schema.json`)
    if (!schemaCheck(doc)) {
      for (const e of schemaCheck.errors) error(rel, `${e.instancePath || '/'} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`)
    }
    if (record.bytes > 6_000_000) error(rel, 'file is larger than 6 MB; split it')

    // The id is the file name; finance records are `<dataset>-<region>` at `<dataset>/<region>.json`.
    const idPath = doc.kind === 'finance' ? `/${doc.data?.dataset}/${doc.data?.region}.json` : `/${doc.id}.json`
    const idOk = typeof doc.id === 'string' && rel.endsWith(idPath) && (doc.kind !== 'finance' || doc.id === `${doc.data?.dataset}-${doc.data?.region}`)
    if (!idOk) error(rel, `id ${JSON.stringify(doc.id)} does not match the file path`)
    const key = `${doc.kind}|${doc.id}`
    if (seenIds.has(key)) error(rel, `duplicate ${doc.kind} id ${JSON.stringify(doc.id)} (also ${seenIds.get(key)})`)
    seenIds.set(key, rel)
    const inner = INNER_ID[doc.kind]
    if (inner && isObject(doc.data) && Object.hasOwn(doc.data, inner) && doc.data[inner] !== doc.id) error(rel, `/data/${inner} is ${JSON.stringify(doc.data[inner])} but the record's id is ${JSON.stringify(doc.id)}`)
    // A record without a string id or a `data` object is a schema error above; it takes no part in the
    // cross-references.
    if (typeof doc.id === 'string' && isObject(doc.data)) {
      if (!byKind.has(doc.kind)) byKind.set(doc.kind, [])
      byKind.get(doc.kind).push(record)
    }
    if (typeof doc.$schema === 'string' && !fs.existsSync(path.resolve(KNOWLEDGE, path.posix.dirname(rel), doc.$schema))) {
      finding('ENV-SCHEMA-POINTER', rel, `$schema is ${JSON.stringify(doc.$schema)}; schemas now live in knowledge/schema/`)
    }

    const p = doc.provenance
    if (!p) continue
    if (p.method !== 'authored' && !(p.sources?.length > 0)) error(rel, '/provenance/sources must list at least one source unless method is "authored"')
    if (p.method === 'extracted' && !p.script) error(rel, '/provenance/script is required when method is "extracted"')
    if (p.script && !upstreamScripts.has(p.script)) error(rel, `/provenance/script is not an extraction script of the corpus at ${manifest.source.commitShort}: ${p.script}`)
    bump(fileMix, record.dataset, p.confidence)

    // Nested provenance. The lowest confidence found anywhere inside the record is compared with the file's.
    let lowest = null
    const note = (layer, confidence) => {
      bump(nestedMix, `${record.dataset}|${layer}`, confidence)
      if (lowest === null || RANK[confidence] < RANK[lowest]) lowest = confidence
    }
    for (const [i, entry] of list(doc.data?.fieldProvenance).entries()) {
      const at = `/data/fieldProvenance/${i}`
      if (!isObject(entry)) continue
      if (typeof entry.path !== 'string' || resolvePath(doc.data, entry.path) === undefined) error(rel, `${at}/path ${JSON.stringify(entry.path)} names no field of this record`)
      if (!METHODS.includes(entry.method)) error(rel, `${at}/method must be one of ${METHODS.join(', ')}`)
      if (!CONFIDENCE.includes(entry.confidence)) error(rel, `${at}/confidence must be one of ${CONFIDENCE.join(', ')}`)
      else note('fieldProvenance', entry.confidence)
      if (entry.method !== 'authored' && !(entry.sources?.length > 0)) finding('NP-NO-SOURCES', rel, `${at} (${entry.path}) is "${entry.method}" and lists no source`)
      if (entry.method === 'authored' && entry.confidence === 'verified') finding('NP-AUTHORED-VERIFIED', rel, `${at} (${entry.path}) is authored and marked verified`)
    }
    for (const [i, claim] of list(doc.data?.claims).entries()) {
      const at = `/data/claims/${i}`
      if (!isObject(claim)) continue
      if (!CONFIDENCE.includes(claim.confidence)) error(rel, `${at}/confidence must be one of ${CONFIDENCE.join(', ')}`)
      else note('claims', claim.confidence)
      if (!(claim.sources?.length > 0)) finding('NP-NO-SOURCES', rel, `${at} (${claim.key}) lists no source`)
      if (!claim.asOf) finding('NP-CLAIM-NO-DATE', rel, `${at} (${claim.key}) has no asOf date`)
    }
    for (const [i, report] of list(doc.data?.reports).entries()) {
      if (!isObject(report)) continue
      if (!CONFIDENCE.includes(report.confidence)) error(rel, `/data/reports/${i}/confidence must be one of ${CONFIDENCE.join(', ')}`)
      else note('reports', report.confidence)
    }
    if (lowest !== null && RANK[p.confidence] > RANK[lowest]) {
      finding('NP-FILE-ABOVE-NESTED', rel, `file is "${p.confidence}" but holds entries marked "${lowest}"`)
    }

    eachSource(doc, (source, pointer, level) => {
      if (level === 'nested') {
        if (!isUri(source.url)) error(rel, `${pointer}/url is not a URI`)
        if (typeof source.retrievedAt !== 'string' || !isDate(source.retrievedAt)) error(rel, `${pointer} has no valid retrievedAt date`)
      }
      if (!source.license.trim()) error(rel, `${pointer} has an empty license`)
      const id = `${source.name}|${source.license}`
      const entry = sources.get(id) ?? { name: source.name, license: source.license, url: source.url, versions: new Set(), fileLevel: new Set(), nested: new Set(), subject: new Set() }
      if (source.version) entry.versions.add(source.version)
      ;(level === 'file' ? entry.fileLevel : level === 'nested' ? entry.nested : entry.subject).add(rel)
      sources.set(id, entry)
      if (source.retrievedAt) retrieved.set(source.retrievedAt, (retrieved.get(source.retrievedAt) ?? 0) + 1)
    })
  }

  // ── cross-references ───────────────────────────────────────────────────────────────────────────────────────
  const index = (kind, filter = () => true) => new Map((byKind.get(kind) ?? []).filter(filter).map((r) => [r.doc.id, r]))
  const rules = index('rule')
  const fixtures = index('fixture')
  const regions = index('region')
  const currencies = index('currency')
  const phones = index('phone')
  const calendars = index('calendar', (r) => !r.doc.id.includes('/'))
  const components = index('component')
  const ibans = new Map((byKind.get('finance') ?? []).filter((r) => r.doc.data?.dataset === 'iban').map((r) => [r.doc.data.region, r]))
  const calendarByCldrId = new Map([...calendars.values()].map((r) => [r.doc.data.cldrId, r]))

  const ruleToFixture = check('rule → fixture', 'rule.data.fixtures[] names an existing fixture set')
  const fixtureToRule = check('fixture → rule', 'fixture.data.rules[] and case.rules[] name existing rules')
  const ruleToRule = check('rule → rule', 'rule.data.related[] names existing rules')
  const textToCodePoints = check('fixture text ↔ code points', 'a string in a fixture case and the code points recorded beside it are the same characters')
  for (const [id, record] of rules) {
    const listed = list(record.doc.data.fixtures)
    if (listed.length === 0) finding('XR-RULE-NO-FIXTURE', record.rel, `${id} names no fixture set; its checks are prose only`)
    for (const set of listed) {
      ruleToFixture.checked++
      const target = fixtures.get(set)
      if (!target) {
        ruleToFixture.dangling++
        error(record.rel, `fixtures: no fixture set "${set}"`)
      } else if (!list(target.doc.data.rules).includes(id)) {
        ruleToFixture.oneWay++
        finding('XR-RULE-FIXTURE-ONE-WAY', record.rel, `${id} names fixture set "${set}", which does not name ${id} back`)
      }
    }
    for (const other of list(record.doc.data.related)) {
      ruleToRule.checked++
      if (!rules.has(other)) {
        ruleToRule.dangling++
        error(record.rel, `related: no rule "${other}"`)
      }
    }
  }
  const caseOwner = new Map()
  for (const [id, record] of fixtures) {
    const data = record.doc.data
    if (!(data.rules?.length > 0)) finding('XR-FIXTURE-NO-RULE', record.rel, `${id} names no rule at set level`)
    for (const rule of list(data.rules)) {
      fixtureToRule.checked++
      const target = rules.get(rule)
      if (!target) {
        fixtureToRule.dangling++
        error(record.rel, `rules: no rule "${rule}"`)
      } else if (!list(target.doc.data.fixtures).includes(id)) {
        fixtureToRule.oneWay++
        finding('XR-RULE-FIXTURE-ONE-WAY', record.rel, `${id} names rule ${rule}, which does not name ${id} back`)
      }
    }
    const inSet = new Set()
    for (const item of list(data.cases)) {
      if (!isObject(item)) continue
      eachCodePointMismatch(
        item,
        `case ${item.id}`,
        (pointer, message) => {
          textToCodePoints.dangling++
          error(record.rel, `${pointer}: ${message}`)
        },
        () => textToCodePoints.checked++,
      )
      if (inSet.has(item.id)) error(record.rel, `duplicate case id "${item.id}"`)
      inSet.add(item.id)
      if (caseOwner.has(item.id)) error(record.rel, `case id "${item.id}" is also used by fixture set "${caseOwner.get(item.id)}"`)
      else caseOwner.set(item.id, id)
      if (item.expected === undefined) finding('FX-NO-EXPECTED', record.rel, `${item.id} has no expected value`)
      for (const rule of list(item.rules)) {
        fixtureToRule.checked++
        if (!rules.has(rule)) {
          fixtureToRule.dangling++
          error(record.rel, `case ${item.id}: no rule "${rule}"`)
        }
      }
    }
  }

  const regionToCurrency = check('region ↔ currency', 'region.currency names existing currencies, and each currency lists the region back')
  const regionToCalendar = check('region ↔ calendar', 'region.calendars[] names existing calendars; calendar.preferredIn[] names existing regions')
  const regionToPhone = check('region ↔ phone', 'every region has a numbering plan with the same calling code')
  const ibanToRegion = check('IBAN → region', 'every IBAN record belongs to a known region')
  for (const [code, record] of regions) {
    const data = record.doc.data
    const used = [data.currency?.primary, ...list(data.currency?.alsoUsed).map((c) => (typeof c === 'string' ? c : c?.code))].filter(Boolean)
    for (const currency of used) {
      regionToCurrency.checked++
      const target = currencies.get(currency)
      if (!target) {
        regionToCurrency.dangling++
        error(record.rel, `currency: no currency "${currency}"`)
      } else if (!list(target.doc.data.regions).includes(code)) {
        regionToCurrency.oneWay++
        finding('XR-CURRENCY-ONE-WAY', record.rel, `${code} uses ${currency}, whose record does not list ${code}`)
      }
    }
    for (const calendar of list(data.calendars)) {
      regionToCalendar.checked++
      if (calendars.has(calendar)) continue
      if (calendarByCldrId.has(calendar)) {
        regionToCalendar.oneWay++
        finding('XR-CALENDAR-CLDR-ID', record.rel, `${code} names calendar "${calendar}"; the calendar record's id is "${calendarByCldrId.get(calendar).doc.id}" ("${calendar}" is its cldrId)`)
      } else {
        regionToCalendar.dangling++
        error(record.rel, `calendars: no calendar "${calendar}" by id or cldrId`)
      }
    }
    regionToPhone.checked++
    const plan = phones.get(code)
    if (!plan) {
      regionToPhone.dangling++
      error(record.rel, `no numbering plan phone/${code}.json`)
    } else if (plan.doc.data.callingCode !== data.phone?.callingCode) {
      regionToPhone.dangling++
      error(record.rel, `calling code ${data.phone?.callingCode} differs from phone/${code}.json (${plan.doc.data.callingCode})`)
    }
    if (!ibans.has(code)) finding('XR-REGION-NO-IBAN', record.rel, `${code} has no IBAN record`)
  }
  for (const [code, record] of currencies) {
    for (const region of list(record.doc.data.arabLeagueRegions)) {
      regionToCurrency.checked++
      const target = regions.get(region)
      if (!target) {
        regionToCurrency.dangling++
        error(record.rel, `arabLeagueRegions: no region "${region}"`)
      } else {
        const c = target.doc.data.currency ?? {}
        const used = [c.primary, ...list(c.alsoUsed).map((x) => (typeof x === 'string' ? x : x?.code))]
        if (!used.includes(code)) {
          regionToCurrency.oneWay++
          finding('XR-CURRENCY-ONE-WAY', record.rel, `${code} lists ${region}, whose record does not use ${code}`)
        }
      }
    }
  }
  for (const [id, record] of calendars) {
    for (const entry of list(record.doc.data.preferredIn).filter(isObject)) {
      regionToCalendar.checked++
      const target = regions.get(entry.region)
      if (!target) {
        regionToCalendar.dangling++
        error(record.rel, `preferredIn: no region "${entry.region}"`)
      } else if (!list(target.doc.data.calendars).some((c) => c === id || c === record.doc.data.cldrId)) {
        regionToCalendar.oneWay++
        finding('XR-CALENDAR-ONE-WAY', record.rel, `${id} is preferred in ${entry.region}, whose record does not list it`)
      }
    }
  }
  for (const [code, record] of ibans) {
    ibanToRegion.checked++
    if (!regions.has(code)) {
      ibanToRegion.dangling++
      error(record.rel, `IBAN record for a region the corpus does not have: ${code}`)
    }
  }

  const patternToComponent = check('pattern → component', 'pattern.data.components[] names existing components')
  for (const record of byKind.get('pattern') ?? []) {
    for (const component of list(record.doc.data.components)) {
      patternToComponent.checked++
      if (!components.has(component)) {
        patternToComponent.dangling++
        error(record.rel, `components: no component "${component}"`)
      }
    }
  }
  const componentToComponent = check('component → component', 'component.data.dependsOn[] names existing components')
  for (const record of components.values()) {
    for (const other of list(record.doc.data.dependsOn)) {
      componentToComponent.checked++
      if (!components.has(other)) {
        componentToComponent.dangling++
        error(record.rel, `dependsOn: no component "${other}"`)
      }
    }
  }
  const conceptToMirrorRule = check('icon concept → mirror rule', 'every concept of the core set names an existing mirror rule')
  const icons = index('icon')
  const mirrorRules = new Set(list(icons.get('mirror-rules')?.doc.data.content?.rules).filter(isObject).map((r) => r.id))
  for (const concept of list(icons.get('core-set')?.doc.data.content?.concepts).filter(isObject)) {
    conceptToMirrorRule.checked++
    if (!mirrorRules.has(concept.mirrorRule)) {
      conceptToMirrorRule.dangling++
      error(icons.get('core-set').rel, `concept ${concept.id}: no mirror rule "${concept.mirrorRule}"`)
    }
  }

  for (const entry of sources.values()) {
    if (entry.fileLevel.size === 0 && entry.nested.size > 0) finding('SRC-NESTED-ONLY', [...entry.nested][0], `"${entry.name}" (${entry.license}) is cited only inside ${entry.nested.size} record(s), never at file level`)
  }

  const fixtureSets = [...fixtures.values()].map((r) => ({
    id: r.doc.id,
    confidence: r.doc.provenance?.confidence,
    method: r.doc.provenance?.method,
    cases: list(r.doc.data.cases).length,
    withoutExpected: list(r.doc.data.cases).filter((c) => isObject(c) && c.expected === undefined).length,
    rules: list(r.doc.data.rules).length,
  }))

  return {
    commit: manifest.source.commitShort,
    files: records.length,
    errors,
    findings,
    checks,
    fileMix: [...fileMix].sort(([a], [b]) => (a < b ? -1 : 1)).map(([dataset, mix]) => ({ dataset, ...mix })),
    nestedMix: [...nestedMix]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, mix]) => ({ dataset: key.split('|')[0], layer: key.split('|')[1], ...mix })),
    fixtureSets,
    sources: [...sources.values()]
      .map((s) => ({
        name: s.name,
        license: s.license,
        url: s.url,
        versions: [...s.versions],
        fileLevel: s.fileLevel.size,
        nested: s.nested.size,
        subject: s.subject.size,
        nestedOnly: s.fileLevel.size === 0 && s.nested.size > 0,
        files: [...new Set([...s.fileLevel, ...s.nested, ...s.subject])].sort(),
      }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.license < b.license ? -1 : 1)),
    retrievedAt: [...retrieved].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, count]) => ({ date, count })),
  }
}

/** What each finding code means, in the language of the repository's documentation. */
const FINDING_TEXT = {
  'XR-CALENDAR-CLDR-ID': 'سجلات البلدان تسمّي التقويم الميلادي `gregorian`، ومعرّف سجل التقويم `gregory` (و`gregorian` هو `cldrId` فيه). الربط بالمعرّف `id` يفشل لكل بلد؛ اربط عبر `cldrId`.',
  'XR-RULE-FIXTURE-ONE-WAY': 'رابط من اتجاه واحد بين قاعدة ومجموعة حالات: أحد الطرفين يذكر الآخر ولا يذكره الآخر. مخطط المعرفة يأخذ اتحاد الاتجاهين.',
  'XR-RULE-NO-FIXTURE': 'قاعدة لا تذكر أي مجموعة حالات. فحوصها نثر فقط، فلا يمكن تنفيذها.',
  'XR-FIXTURE-NO-RULE': 'مجموعة حالات لا تذكر أي قاعدة على مستوى المجموعة.',
  'XR-CURRENCY-ONE-WAY': 'بلد يستخدم عملة لا يذكره سجلها، أو عملة تذكر بلدًا لا يستخدمها سجله.',
  'XR-CALENDAR-ONE-WAY': 'تقويم مفضَّل في بلد لا يذكره سجل البلد.',
  'XR-REGION-NO-IBAN': 'بلد بلا سجل IBAN.',
  'NP-NO-SOURCES': 'مدخل مصدر داخلي (حقل أو ادعاء) طريقته ليست `authored` ولا يذكر مصدرًا.',
  'NP-AUTHORED-VERIFIED': 'حقل كتبه المشروع نفسه وموسوم `verified`.',
  'NP-CLAIM-NO-DATE': 'ادعاء بلا تاريخ `asOf`.',
  'NP-FILE-ABOVE-NESTED': 'ثقة الملف أعلى من أدنى ثقة داخله، خلافًا لقاعدة نموذج البيانات «يأخذ الملف أدنى ثقة فيه».',
  'FX-NO-EXPECTED': 'حالة اختبار بلا نتيجة متوقعة. لا تُنفَّذ ولا تُحسب ناجحة.',
  'ENV-SCHEMA-POINTER': 'الحقل `$schema` مسار نسبي إلى موضع المخطط في الفرع الأصلي؛ المخططات هنا في `knowledge/schema/`. الملفات لم تُعدَّل.',
  'SRC-NESTED-ONLY': 'مصدر مذكور داخل السجلات وحدها، فلا يظهر في `knowledge/docs/SOURCES.md` المنقولة. كل هذه المصادر مسرودة في `knowledge/NOTICE.md`.',
}

function renderReport(result) {
  const ltr = (text) => `<span dir="ltr">\`${text}\`</span>`
  const lines = []
  const open = () => lines.push('<div dir="rtl" lang="ar">', '')
  const close = () => lines.push('', '</div>', '')
  open()
  lines.push(
    '# تقرير قاعدة المعرفة المستوردة',
    '',
    `ملف مولَّد، لا يُعدَّل باليد. يكتبه ${ltr('knowledge/tools/validate.mjs')} من الملفات المستوردة عند إيداع قاعدة المعرفة \`${result.commit}\`.`,
    '',
    'الأمر:',
  )
  close()
  lines.push('```bash', 'node knowledge/tools/validate.mjs --report', '```', '')
  open()
  lines.push(
    '## النتيجة',
    '',
    '| | |',
    '|---|---:|',
    `| ملفات مفحوصة | ${result.files} |`,
    `| أخطاء (تُفشل الأداة) | ${result.errors.length} |`,
    `| ملاحظات (عيوب حقيقية في قاعدة المعرفة عند هذا الإيداع، لا تُصلَح هنا) | ${result.findings.length} |`,
    '',
    '«بلا أخطاء» تعني أن الملفات سليمة البنية ومتسقة فيما بينها. لا تعني أن المعلومات صحيحة.',
    '',
    '## درجات الثقة على مستوى الملف',
    '',
    'المجموعة هي المجلد، منسوبًا إلى <span dir="ltr">`knowledge/`</span>. ثقة الملف هي أدنى ثقة فيه، فهي تخفي ما تحتها: انظر الجدول التالي.',
    '',
    '| المجموعة | ملفات | verified | needs-review | unverified |',
    '|---|---:|---:|---:|---:|',
    ...result.fileMix.map((m) => `| ${ltr(m.dataset)} | ${m.total} | ${m.verified} | ${m['needs-review']} | ${m.unverified} |`),
    `| **المجموع** | **${result.fileMix.reduce((n, m) => n + m.total, 0)}** | **${result.fileMix.reduce((n, m) => n + m.verified, 0)}** | **${result.fileMix.reduce((n, m) => n + m['needs-review'], 0)}** | **${result.fileMix.reduce((n, m) => n + m.unverified, 0)}** |`,
    '',
    '## درجات الثقة داخل السجلات',
    '',
    'ثلاث طبقات لا تراها الثقة على مستوى الملف: `fieldProvenance` (مصدر كل حقل في البلدان والعملات)، و`claims` (الادعاءات المؤرخة في `finance`)، و`reports` (كل بلاغ في بلاغات الخلل). من يولّد جدولًا من قاعدة المعرفة يقرأ هذه الطبقة، لا شارة الملف.',
    '',
    '| المجموعة | الطبقة | مدخلات | verified | needs-review | unverified |',
    '|---|---|---:|---:|---:|---:|',
    ...result.nestedMix.map((m) => `| ${ltr(m.dataset)} | \`${m.layer}\` | ${m.total} | ${m.verified} | ${m['needs-review']} | ${m.unverified} |`),
    '',
    '## الإحالات المتبادلة',
    '',
    '«بلا هدف» خطأ: معرّف لا يشير إلى شيء. «من اتجاه واحد» ملاحظة: الرابط موجود لكنه غير متماثل، أو لا يصح إلا عبر معرّف بديل.',
    '',
    '| الفحص | ما يتحقق منه | روابط مفحوصة | بلا هدف | من اتجاه واحد |',
    '|---|---|---:|---:|---:|',
    ...result.checks.map((c) => `| ${ltr(c.id)} | <span dir="ltr">${c.what}</span> | ${c.checked} | ${c.dangling} | ${c.oneWay} |`),
    '',
    '## مجموعات حالات الاختبار',
    '',
    '| المجموعة | الطريقة | الثقة | حالات | بلا نتيجة متوقعة | قواعد مذكورة |',
    '|---|---|---|---:|---:|---:|',
    ...result.fixtureSets.map((s) => `| ${ltr(s.id)} | \`${s.method}\` | \`${s.confidence}\` | ${s.cases} | ${s.withoutExpected} | ${s.rules} |`),
    `| **المجموع** | | | **${result.fixtureSets.reduce((n, s) => n + s.cases, 0)}** | **${result.fixtureSets.reduce((n, s) => n + s.withoutExpected, 0)}** | |`,
    '',
    'ما نُفِّذ من هذه الحالات فعلًا وما تُخطّي وسببه في <span dir="ltr">`knowledge/conformance/COVERAGE.md`</span>.',
    '',
    '## المصادر',
    '',
    `${result.sources.length} زوجًا من (مصدر، رخصة)، منها ${result.sources.filter((s) => s.nestedOnly).length} مذكورة داخل السجلات وحدها. تواريخ الاسترجاع: ${result.retrievedAt.map((r) => `\`${r.date}\` في ${r.count} استشهادًا`).join('، ')}. القائمة الكاملة بالرخص في <span dir="ltr">\`knowledge/NOTICE.md\`</span>.`,
    '',
    '## الأخطاء',
    '',
  )
  if (result.errors.length === 0) lines.push('لا أخطاء.')
  else {
    close()
    for (const e of result.errors) lines.push(`- \`${e.file}\`: ${e.message}`)
    lines.push('')
    open()
  }
  lines.push('', '## الملاحظات', '')
  const byCode = new Map()
  for (const f of result.findings) {
    if (!byCode.has(f.code)) byCode.set(f.code, [])
    byCode.get(f.code).push(f)
  }
  if (byCode.size === 0) lines.push('لا ملاحظات.')
  for (const [code, list] of [...byCode].sort(([a], [b]) => (a < b ? -1 : 1))) {
    lines.push(`### \`${code}\` — ${list.length}`, '', FINDING_TEXT[code] ?? '', '')
    close()
    for (const f of list.slice(0, 6)) lines.push(`- \`${f.file}\`: ${f.message}`)
    if (list.length > 6) lines.push(`- … and ${list.length - 6} more`)
    lines.push('')
    open()
  }
  lines.push(
    '## ما لا تفحصه الأداة',
    '',
    '- صحة أي قيمة. نتيجة متوقعة في حالة اختبار قد تكون خطأ، والأداة لا تعرف.',
    '- فحوص القواعد (`checks`): جمل نثرية، لا تُنفَّذ. الرابط الوحيد القابل للتنفيذ من قاعدة هو `fixtures`.',
    '- قائمة معرّفات المحرّكات (`engines`) في فهرس المكوّنات: القائمة المغلقة في وثيقة بقيت في الفرع `knowledge-base`.',
    '- أن الرخصة المذكورة لمصدر هي رخصته فعلًا، أو أن النص أُعيدت صياغته ولم يُنسخ.',
    '- اتفاق القيم مع ICU أو CLDR في بيئة التشغيل. إصدار CLDR في قاعدة المعرفة (49) أحدث مما في Node 22 (48).',
  )
  close()
  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`
}

const FLAGS = ['--report', '--json', '--strict']
/** Wrong command line: exit code 2, so that it is never mistaken for a validation result. */
function usage(message) {
  console.error(`validate.mjs: [bad-arguments] ${message}`)
  process.exit(2)
}

function main() {
  const args = process.argv.slice(2)
  const targets = args.filter((a) => !a.startsWith('--')).map((t) => posix(path.relative(KNOWLEDGE, path.resolve(process.cwd(), t))))
  const inScope = (file) => targets.length === 0 || targets.some((t) => file === t || file.startsWith(`${t}/`))
  // A mistyped flag or path must not read as "0 errors".
  const unknownFlags = args.filter((a) => a.startsWith('--') && !FLAGS.includes(a))
  if (unknownFlags.length) usage(`unknown option ${unknownFlags.join(', ')}. Options: ${FLAGS.join(', ')}.`)
  const records = loadRecords()
  const empty = targets.filter((t) => !records.some((r) => r.rel === t || r.rel.startsWith(`${t}/`)))
  if (empty.length) usage(`no corpus record under ${empty.map((t) => `knowledge/${t}`).join(', ')}. Give a file or a folder under knowledge/data or knowledge/reference, relative to where you run the command.`)
  const result = validateCorpus({ records })
  const errors = result.errors.filter((e) => inScope(e.file))
  const findings = result.findings.filter((f) => inScope(f.file))

  if (args.includes('--json')) {
    console.log(JSON.stringify({ ...result, errors, findings }, null, 2))
  } else {
    const byFile = new Map()
    for (const e of errors) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e.message])
    for (const [file, messages] of byFile) {
      console.error(`✗ ${file}`)
      for (const m of messages.slice(0, 12)) console.error(`    ${m}`)
      if (messages.length > 12) console.error(`    … ${messages.length - 12} more`)
    }
    console.log('\ndataset                               files  verified  needs-review  unverified')
    for (const m of result.fileMix) console.log(`${m.dataset.padEnd(38)}${String(m.total).padStart(5)}${String(m.verified).padStart(10)}${String(m['needs-review']).padStart(14)}${String(m.unverified).padStart(12)}`)
    console.log('\ninside records                        layer            entries  verified  needs-review  unverified')
    for (const m of result.nestedMix) console.log(`${m.dataset.padEnd(38)}${m.layer.padEnd(17)}${String(m.total).padStart(7)}${String(m.verified).padStart(10)}${String(m['needs-review']).padStart(14)}${String(m.unverified).padStart(12)}`)
    console.log('\ncross-reference                 links  dangling  one-way')
    for (const c of result.checks) console.log(`${c.id.padEnd(30)}${String(c.checked).padStart(7)}${String(c.dangling).padStart(10)}${String(c.oneWay).padStart(9)}`)
    const counts = new Map()
    for (const f of findings) counts.set(f.code, (counts.get(f.code) ?? 0) + 1)
    console.log('\nfindings (in the corpus at the pinned commit; not fixable here)')
    for (const [code, n] of [...counts].sort()) console.log(`  ${code.padEnd(26)}${String(n).padStart(5)}`)
    console.log(`\n${result.files} files, ${errors.length} errors, ${findings.length} findings, corpus ${result.commit}`)
  }
  if (args.includes('--report')) {
    const wrote = writeIfChanged(REPORT, renderReport(result))
    if (!args.includes('--json')) console.log(`${wrote ? 'wrote' : 'unchanged'} ${posix(path.relative(REPO, REPORT))}`)
  }
  process.exitCode = errors.length > 0 || (args.includes('--strict') && findings.length > 0) ? 1 : 0
}

export { renderReport }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
