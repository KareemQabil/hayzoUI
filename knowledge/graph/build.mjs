#!/usr/bin/env node
/**
 * knowledge/graph/build.mjs — writes knowledge/graph/graph.json: the chain
 *
 *   problem → evidence → UX rule → technical contract → test cases → implementation
 *
 * as data, one node per rule of the corpus.
 *
 *   node knowledge/graph/build.mjs           write graph.json
 *   node knowledge/graph/build.mjs --check   exit 1 when graph.json is stale
 *
 * Inputs
 *   knowledge/data/rules, fixtures, field-reports   the imported corpus (read-only)
 *   knowledge/graph/claims.json                     hand-maintained: module → rule, with the contract it states
 *   knowledge/graph/evidence.json                   hand-maintained: rule → field reports
 *   knowledge/conformance/results.json              written by the conformance runner only
 *
 * Status of a rule, lowest first:
 *   unclaimed    no existing module claims it
 *   claimed      an existing module claims it; none of its linked cases was run against a module that claims it
 *   executable   claimed, and at least one linked case was run against a module that claims it
 *   passing      claimed, every linked case that has an expected value was run against a module that claims the
 *                rule, and all of them passed
 *
 * A case run against a module that does not claim the rule proves that module, not the claim: it is counted in
 * `ran` / `passed` as a fact and left out of `byClaimant`, which is what the status is computed from.
 * A fixture set is linked to a rule when the rule names the set, the set names the rule, or one of the set's
 * cases names the rule.
 *
 * `executable` and `passing` are derived from results.json and from nothing else: this script cannot make a rule
 * pass, and without results.json no rule is above `claimed`. A failing or skipped case keeps a rule at
 * `executable`; the case ids are listed on the rule.
 *
 * Plain Node, no dependencies, deterministic: no dates, stable ordering.
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { KNOWLEDGE, REPO, loadRecords, readManifest } from '../tools/lib/corpus.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, 'graph.json')
const RESULTS = path.join(KNOWLEDGE, 'conformance', 'results.json')
const RUNNER = 'knowledge/conformance/conformance.test.ts'
export const STATUSES = ['unclaimed', 'claimed', 'executable', 'passing']

class GraphError extends Error {}
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** True when `name` is exported by the module at `abs` (a file, or a folder with index.ts). Textual, not a type check. */
function exportsName(abs, name) {
  const files = fs.statSync(abs).isDirectory() ? fs.readdirSync(abs).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => path.join(abs, f)) : [abs]
  const pattern = new RegExp(`export\\s+(?:declare\\s+)?(?:async\\s+)?(?:function|const|let|class|type|interface|enum)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`)
  return files.some((file) => pattern.test(fs.readFileSync(file, 'utf8')))
}

export function buildGraph({ results = fs.existsSync(RESULTS) ? readJson(RESULTS) : null, claims = readJson(path.join(HERE, 'claims.json')), evidence = readJson(path.join(HERE, 'evidence.json')) } = {}) {
  const manifest = readManifest()
  const problems = []
  const records = loadRecords([path.join(KNOWLEDGE, 'data', 'rules'), path.join(KNOWLEDGE, 'data', 'fixtures'), path.join(KNOWLEDGE, 'data', 'field-reports')])
  const rules = new Map(records.filter((r) => r.doc.kind === 'rule').map((r) => [r.doc.id, r.doc]))
  const sets = new Map(records.filter((r) => r.doc.kind === 'fixture').map((r) => [r.doc.id, r.doc]))
  const reports = new Map()
  for (const record of records.filter((r) => r.doc.kind === 'field-report')) {
    for (const report of record.doc.data.reports) reports.set(`${record.doc.id}#${report.number}`, { ...report, library: record.doc.id })
  }

  if (results && results.writtenBy !== RUNNER) problems.push(`conformance/results.json was not written by ${RUNNER} (writtenBy: ${JSON.stringify(results.writtenBy)})`)
  if (results && results.corpus !== manifest.source.commitShort) problems.push(`conformance/results.json is for corpus ${results.corpus}, the tree is at ${manifest.source.commitShort}; run the conformance tests again`)
  /** case id → 'passed' | 'failed' | 'skipped' */
  const outcome = new Map()
  for (const set of results?.sets ?? []) {
    for (const id of set.passed) outcome.set(id, 'passed')
    for (const id of set.failed) outcome.set(id, 'failed')
    for (const skip of set.skipped) outcome.set(skip.id, 'skipped')
    // A verdict on a case the set does not have, or on a case without an expected value, is not a result of
    // the conformance runner (it never runs such a case) and would let a rule pass on a count alone.
    const cases = new Map((sets.get(set.set)?.data.cases ?? []).map((c) => [c.id, c]))
    for (const id of [...set.passed, ...set.failed]) {
      if (!sets.has(set.set)) continue
      if (!cases.has(id)) problems.push(`conformance/results.json: set "${set.set}" reports case ${id}, which that set does not have at ${manifest.source.commitShort}`)
      else if (cases.get(id).expected === undefined) problems.push(`conformance/results.json: set "${set.set}" reports case ${id} as run, but the corpus has no expected value for it`)
    }
  }

  // ── implementation claims ──────────────────────────────────────────────────────────────────────────────────
  const claimsByRule = new Map()
  const plannedByRule = new Map()
  const modules = []
  const moduleIds = new Set()
  for (const module of claims.modules) {
    if (moduleIds.has(module.id)) problems.push(`claims.json: duplicate module id "${module.id}"`)
    moduleIds.add(module.id)
    if (!['exists', 'placeholder'].includes(module.status)) problems.push(`claims.json: module "${module.id}" has status ${JSON.stringify(module.status)}; expected exists or placeholder`)
    const abs = path.join(REPO, module.path)
    if (module.status === 'exists') {
      if (!fs.existsSync(abs)) problems.push(`claims.json: module "${module.id}" is marked exists but ${module.path} is not there`)
      for (const claim of module.claims ?? []) {
        if (!rules.has(claim.rule)) problems.push(`claims.json: module "${module.id}" claims a rule the corpus does not have: ${claim.rule}`)
        if (!claim.contract?.ar || !claim.contract?.en) problems.push(`claims.json: module "${module.id}" claims ${claim.rule} without a contract in Arabic and English`)
        if (!(claim.exports?.length > 0)) problems.push(`claims.json: module "${module.id}" claims ${claim.rule} without naming an export`)
        for (const name of claim.exports ?? []) {
          if (fs.existsSync(abs) && !exportsName(abs, name)) problems.push(`claims.json: module "${module.id}" claims ${claim.rule} through "${name}", which ${module.path} does not export`)
        }
        if (!claimsByRule.has(claim.rule)) claimsByRule.set(claim.rule, [])
        claimsByRule.get(claim.rule).push({ module: module.id, import: module.import, exports: claim.exports, contract: claim.contract })
      }
      if (module.planned) problems.push(`claims.json: module "${module.id}" exists; move its planned rules into claims`)
    } else {
      if (module.claims) problems.push(`claims.json: placeholder "${module.id}" cannot hold claims; promote it to exists first`)
      for (const rule of module.planned ?? []) {
        if (!rules.has(rule)) problems.push(`claims.json: placeholder "${module.id}" plans a rule the corpus does not have: ${rule}`)
        if (!plannedByRule.has(rule)) plannedByRule.set(rule, [])
        plannedByRule.get(rule).push(module.id)
      }
    }
    modules.push({
      id: module.id,
      package: module.package,
      import: module.import,
      path: module.path,
      status: module.status,
      claims: (module.claims ?? []).map((c) => c.rule),
      planned: module.planned ?? [],
    })
  }

  // ── evidence ───────────────────────────────────────────────────────────────────────────────────────────────
  const reportsByRule = new Map()
  for (const link of evidence.links) {
    if (!rules.has(link.rule)) problems.push(`evidence.json: no rule "${link.rule}"`)
    for (const id of link.reports) {
      const report = reports.get(id)
      if (!report) {
        problems.push(`evidence.json: ${link.rule} cites a field report the corpus does not have: ${id}`)
        continue
      }
      if (!reportsByRule.has(link.rule)) reportsByRule.set(link.rule, new Map())
      const known = reportsByRule.get(link.rule)
      if (known.has(id)) known.get(id).basis.push(link.basis)
      else known.set(id, { id, url: report.url, category: report.category, confidence: report.confidence, basis: [link.basis] })
    }
  }

  // ── rule nodes ─────────────────────────────────────────────────────────────────────────────────────────────
  const resultBySet = new Map((results?.sets ?? []).map((s) => [s.set, s]))
  const ruleNodes = []
  for (const [id, doc] of [...rules].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const data = doc.data
    // A link holds when either side names the other; the validator reports the one-way ones.
    const linked = new Map()
    for (const set of data.fixtures ?? []) if (sets.has(set)) linked.set(set, 'rule')
    for (const [setId, set] of sets) {
      if ((set.data.rules ?? []).includes(id)) linked.set(setId, linked.has(setId) ? 'both' : 'fixture')
      // A case that names the rule links its set even when neither the set nor the rule says so.
      else if (!linked.has(setId) && set.data.cases.some((c) => (c.rules ?? []).includes(id))) linked.set(setId, 'case')
    }
    const claimants = new Set((claimsByRule.get(id) ?? []).map((c) => c.module))
    const fixtures = []
    const totals = { linked: 0, withExpected: 0, ran: 0, passed: 0, failed: 0, skipped: 0, byClaimant: { ran: 0, passed: 0 } }
    const failing = []
    for (const [setId, link] of [...linked].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const cases = sets.get(setId).data.cases
      // Case-level links win when this rule is named by at least one case of a set whose cases carry rules.
      const named = cases.filter((c) => (c.rules ?? []).includes(id))
      const granularity = named.length > 0 ? 'case' : 'set'
      const mine = granularity === 'case' ? named : cases
      const count = { cases: mine.length, withExpected: 0, ran: 0, passed: 0, failed: 0, skipped: 0 }
      for (const c of mine) {
        if (c.expected !== undefined) count.withExpected++
        const result = outcome.get(c.id)
        if (result === 'passed') count.passed++
        else if (result === 'failed') {
          count.failed++
          failing.push(c.id)
        } else if (result === 'skipped') count.skipped++
      }
      count.ran = count.passed + count.failed
      // The module the set's adapter ran against, and whether that module claims this rule.
      const module = resultBySet.get(setId)?.module ?? null
      const byClaimant = module !== null && claimants.has(module)
      fixtures.push({ set: setId, link, granularity, module, byClaimant, ...count })
      totals.linked += count.cases
      for (const key of ['withExpected', 'ran', 'passed', 'failed', 'skipped']) totals[key] += count[key]
      if (byClaimant) {
        totals.byClaimant.ran += count.ran
        totals.byClaimant.passed += count.passed
      }
    }

    const claimed = claimsByRule.get(id) ?? []
    let status = 'unclaimed'
    if (claimed.length > 0) {
      status = 'claimed'
      if (totals.byClaimant.ran > 0) status = 'executable'
      if (totals.byClaimant.ran > 0 && totals.failed === 0 && totals.byClaimant.passed === totals.withExpected && totals.withExpected > 0) status = 'passing'
    }

    ruleNodes.push({
      id,
      title: data.title,
      area: data.area,
      severity: data.severity,
      origin: data.origin,
      corpusStatus: data.status,
      confidence: doc.provenance.confidence,
      status,
      problem: data.problem ?? null,
      evidence: {
        sources: doc.provenance.sources.map((s) => ({ name: s.name, url: s.url, license: s.license })),
        references: (data.references ?? []).map((r) => ({ name: r.name, url: r.url, ...(r.section ? { section: r.section } : {}) })),
        fieldReports: [...(reportsByRule.get(id)?.values() ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1)),
      },
      checks: data.checks.length,
      contracts: claimed,
      planned: plannedByRule.get(id) ?? [],
      fixtures,
      cases: totals,
      failing: failing.sort(),
    })
  }

  // ── fixture set nodes ──────────────────────────────────────────────────────────────────────────────────────
  const setNodes = [...sets]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([id, doc]) => {
      const r = resultBySet.get(id)
      return {
        id,
        confidence: doc.provenance.confidence,
        method: doc.provenance.method,
        cases: doc.data.cases.length,
        withExpected: doc.data.cases.filter((c) => c.expected !== undefined).length,
        rules: ruleNodes.filter((rule) => rule.fixtures.some((f) => f.set === id)).map((rule) => rule.id),
        adapter: r ? r.adapter : null,
        module: r ? r.module : null,
        ran: r ? r.passed.length + r.failed.length : 0,
        passed: r ? r.passed.length : 0,
        failed: r ? r.failed : [],
        skipped: r ? r.skipped.length : 0,
      }
    })
  if (results) {
    for (const set of results.sets) {
      if (!sets.has(set.set)) problems.push(`conformance/results.json names a fixture set the corpus does not have: ${set.set}`)
      if (set.module && !moduleIds.has(set.module)) problems.push(`conformance/results.json: set "${set.set}" runs against module "${set.module}", which claims.json does not list`)
    }
  }

  if (problems.length) throw new GraphError(problems.join('\n'))

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, ruleNodes.filter((r) => r.status === s).length]))
  return {
    graphVersion: 1,
    generator: 'knowledge/graph/build.mjs',
    corpus: manifest.source.commitShort,
    results: results ? { writtenBy: results.writtenBy, ran: results.totals.ran, passed: results.totals.passed, failed: results.totals.failed, skipped: results.totals.skipped } : null,
    summary: {
      rules: ruleNodes.length,
      byStatus,
      withFieldReports: ruleNodes.filter((r) => r.evidence.fieldReports.length > 0).length,
      withProblemStatement: ruleNodes.filter((r) => r.problem !== null).length,
      withFixtures: ruleNodes.filter((r) => r.fixtures.length > 0).length,
      planned: ruleNodes.filter((r) => r.status === 'unclaimed' && r.planned.length > 0).length,
      fieldReportsCited: new Set(ruleNodes.flatMap((r) => r.evidence.fieldReports.map((f) => f.id))).size,
      fieldReportsInCorpus: reports.size,
      fixtureSets: setNodes.length,
      cases: setNodes.reduce((n, s) => n + s.cases, 0),
    },
    rules: ruleNodes,
    fixtureSets: setNodes,
    modules,
  }
}

/** Pretty at the top, one line per node, so that a diff reads rule by rule. */
export function serialize(graph) {
  const lines = ['{']
  const keys = Object.keys(graph)
  keys.forEach((key, index) => {
    const value = graph[key]
    const comma = index === keys.length - 1 ? '' : ','
    if (Array.isArray(value)) {
      lines.push(`  ${JSON.stringify(key)}: [`)
      value.forEach((item, i) => lines.push(`    ${JSON.stringify(item)}${i === value.length - 1 ? '' : ','}`))
      lines.push(`  ]${comma}`)
    } else lines.push(`  ${JSON.stringify(key)}: ${JSON.stringify(value)}${comma}`)
  })
  lines.push('}')
  return `${lines.join('\n')}\n`
}

/** Builds and writes graph.json through a temporary file, so a reader never sees half a file. */
export function writeGraph() {
  const text = serialize(buildGraph())
  if (fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text) return false
  const tmp = `${OUT}.${process.pid}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, OUT)
  return true
}

function main() {
  let text
  try {
    text = serialize(buildGraph())
  } catch (error) {
    if (!(error instanceof GraphError)) throw error
    console.error(`graph/build.mjs: the graph is not consistent:\n  ${error.message.split('\n').join('\n  ')}`)
    process.exit(1)
  }
  const graph = JSON.parse(text)
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) {
      console.error('knowledge/graph/graph.json is stale. Run: node knowledge/graph/build.mjs')
      process.exit(1)
    }
    console.log('knowledge/graph/graph.json is up to date')
  } else {
    console.log(`${writeGraph() ? 'wrote' : 'unchanged'} knowledge/graph/graph.json`)
  }
  const s = graph.summary
  console.log(`${s.rules} rules: ${STATUSES.map((k) => `${s.byStatus[k]} ${k}`).join(', ')}`)
  console.log(`${s.withFieldReports} rules cite field reports (${s.fieldReportsCited} of ${s.fieldReportsInCorpus} reports), ${s.withFixtures} have fixture sets, ${s.planned} unclaimed rules are planned by a placeholder module`)
  if (!graph.results) console.log('no conformance results yet: nothing is above "claimed". Run: pnpm exec vitest run knowledge/conformance')
  const present = claimsPlaceholdersPresent()
  if (present.length) console.log(`note: ${present.length} placeholder module(s) now have files (${present.map((m) => m.id).join(', ')}). Promote each in claims.json to "exists" when its author states the contracts.`)
}

function claimsPlaceholdersPresent() {
  return readJson(path.join(HERE, 'claims.json')).modules.filter((m) => m.status === 'placeholder' && fs.existsSync(path.join(REPO, m.path)))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
