/**
 * Tests of the knowledge graph builder. They prove that the graph is consistent with the corpus and that a rule's
 * status cannot be raised by anything but the conformance results; they do not prove that a claim is true.
 */
import fs from 'node:fs'
import { describe, expect, test } from 'vitest'
import { STATUSES, buildGraph, serialize } from './build.mjs'

const read = (name: string) => JSON.parse(fs.readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'))
const results = () => JSON.parse(fs.readFileSync(new URL('../conformance/results.json', import.meta.url), 'utf8'))
type Rule = ReturnType<typeof buildGraph>['rules'][number]
interface Contract {
  module: string
  exports: string[]
}
const rule = (graph: { rules: Rule[] }, id: string) => graph.rules.find((r) => r.id === id)!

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

describe('knowledge graph', () => {
  test('KN-30 the README snippet: buildGraph gives one node per rule with its evidence, contracts, fixtures and status', () => {
    const graph = buildGraph()
    const node = graph.rules.find((r) => r.id === 'R-NUM-001')!
    expect(STATUSES).toContain(node.status)
    expect(node.contracts.map((c: Contract) => c.module)).toEqual(['digits', 'amount', 'phone-eg'])
  })

  test('KN-31 there is one node per rule of the corpus, every status is known, and the summary adds up', () => {
    const graph = buildGraph()
    const ruleFiles = fs.readdirSync(new URL('../data/rules/', import.meta.url)).filter((f) => f.endsWith('.json'))
    expect(graph.rules.map((r) => `${r.id}.json`)).toEqual(ruleFiles.sort())
    expect(graph.summary.rules).toBe(91)
    expect(Object.keys(graph.summary.byStatus)).toEqual(STATUSES)
    expect(Object.values(graph.summary.byStatus).reduce((a, b) => a + b, 0)).toBe(91)
    for (const r of graph.rules) {
      expect(STATUSES, r.id).toContain(r.status)
      expect(r.cases.ran, r.id).toBe(r.cases.passed + r.cases.failed)
      expect(r.cases.linked, r.id).toBe(r.fixtures.reduce((n, f) => n + f.cases, 0))
      if (r.status === 'unclaimed') expect(r.contracts, r.id).toEqual([])
      else expect(r.contracts.length, r.id).toBeGreaterThan(0)
    }
    expect(graph.fixtureSets.length).toBe(17)
    expect(graph.fixtureSets.reduce((n, s) => n + s.cases, 0)).toBe(693)
  })

  test('KN-32 without conformance results no rule is above "claimed"', () => {
    const graph = buildGraph({ results: null })
    expect(graph.results).toBeNull()
    expect(graph.summary.byStatus.executable).toBe(0)
    expect(graph.summary.byStatus.passing).toBe(0)
    expect(graph.summary.byStatus.claimed).toBeGreaterThan(0)
  })

  test('KN-33 results that the conformance runner did not write, or that belong to another corpus commit, are refused', () => {
    expect(() => buildGraph({ results: { ...results(), writtenBy: 'by hand' } })).toThrow(/was not written by knowledge\/conformance\/conformance\.test\.ts/)
    expect(() => buildGraph({ results: { ...results(), corpus: '0000000' } })).toThrow(/is for corpus 0000000/)
  })

  test('KN-34 one failing case takes every rule linked to it out of "passing" and names the case', () => {
    const altered = results()
    const amounts = altered.sets.find((s: { set: string }) => s.set === 'amounts')
    amounts.passed = amounts.passed.filter((id: string) => id !== 'AM-044')
    amounts.failed = ['AM-044']
    const before = buildGraph()
    const after = buildGraph({ results: altered })
    for (const r of after.rules) {
      if (!r.fixtures.some((f) => f.set === 'amounts' && f.granularity === 'set')) continue
      expect(r.status, r.id).not.toBe('passing')
      expect(r.failing, r.id).toContain('AM-044')
    }
    expect(rule(after, 'R-NUM-002').status).toBe('executable')
    // Rules that do not link to the case keep the status they had.
    expect(rule(after, 'R-SRCH-004').status).toBe(rule(before, 'R-SRCH-004').status)
  })

  test('KN-35 a placeholder module raises no status: its rules stay unclaimed and are listed as planned', () => {
    const graph = buildGraph()
    for (const module of graph.modules.filter((m) => m.status === 'placeholder')) {
      expect(module.claims, module.id).toEqual([])
      for (const id of module.planned) {
        const node = rule(graph, id)
        expect(node.planned, id).toContain(module.id)
        expect(node.contracts.some((c: Contract) => c.module === module.id), id).toBe(false)
      }
    }
    expect(rule(graph, 'R-DATE-001').status).toBe('unclaimed')
    expect(rule(graph, 'R-DATE-001').planned).toEqual(['date'])
  })

  test('KN-36 a claim on a rule that does not exist, through an export that does not exist, or without a contract is refused', () => {
    const claims = read('claims.json')
    const withClaim = (claim: unknown) => {
      const copy = structuredClone(claims)
      copy.modules[0].claims.push(claim)
      return copy
    }
    const contract = { ar: 'عقد', en: 'contract' }
    expect(() => buildGraph({ claims: withClaim({ rule: 'R-NOPE-999', exports: ['normalizeDigits'], contract }) })).toThrow(/claims a rule the corpus does not have: R-NOPE-999/)
    expect(() => buildGraph({ claims: withClaim({ rule: 'R-NUM-006', exports: ['noSuchFunction'], contract }) })).toThrow(/through "noSuchFunction", which packages\/arabic\/src\/digits\.ts does not export/)
    expect(() => buildGraph({ claims: withClaim({ rule: 'R-NUM-006', exports: ['normalizeDigits'] }) })).toThrow(/without a contract in Arabic and English/)
    const placeholderWithClaims = structuredClone(claims)
    placeholderWithClaims.modules.find((m: { status: string }) => m.status === 'placeholder').claims = []
    expect(() => buildGraph({ claims: placeholderWithClaims })).toThrow(/cannot hold claims; promote it to exists first/)
  })

  test('KN-37 evidence links name rules and field reports that exist; a link to a missing report is refused', () => {
    const evidence = read('evidence.json')
    const graph = buildGraph()
    expect(graph.summary.withFieldReports).toBe(new Set(evidence.links.map((l: { rule: string }) => l.rule)).size)
    for (const r of graph.rules) for (const report of r.evidence.fieldReports) expect(report.url, report.id).toMatch(/^https:\/\/github\.com\/.+\/issues\/\d+$/)
    const broken = structuredClone(evidence)
    broken.links[0].reports.push('base-ui#999999')
    expect(() => buildGraph({ evidence: broken })).toThrow(/cites a field report the corpus does not have: base-ui#999999/)
  })

  test('KN-38 a rule and a fixture set are linked when either names the other, and the direction is recorded', () => {
    const graph = buildGraph()
    const links = new Set(graph.rules.flatMap((r) => r.fixtures.map((f) => f.link)))
    expect([...links].sort()).toEqual(['both', 'case', 'fixture', 'rule'])
    // R-A11Y-004 names text-stress; text-stress does not name it back.
    expect(rule(graph, 'R-A11Y-004').fixtures).toMatchObject([{ set: 'text-stress', link: 'rule' }])
  })

  test('KN-39 the worked example of docs/knowledge/README.md is in the graph: report → R-NUM-001 → parsePhoneEG → PH-F02', () => {
    const graph = buildGraph()
    const node = rule(graph, 'R-NUM-001')
    expect(node.problem?.en).toMatch(/many fields reject them or delete them without notice/)
    expect(node.evidence.fieldReports.map((f) => f.id)).toContain('base-ui#4718')
    expect(node.contracts.find((c: Contract) => c.module === 'phone-eg')?.exports).toEqual(['parsePhoneEG'])
    expect(node.fixtures.map((f) => f.set)).toContain('phone-inputs')
    const passed = (set: string) => results().sets.find((s: { set: string }) => s.set === set).passed
    expect(passed('phone-inputs')).toEqual(expect.arrayContaining(['PI-001', 'PI-007', 'PI-019']))
    expect(passed('phones-harvested')).toEqual(expect.arrayContaining(['PH-F02', 'PH-F06']))
    expect(node.cases).toMatchObject({ linked: 131, withExpected: 121, ran: 101, passed: 101, failed: 0 })
    // Three linked phone cases need the multi-region parser, 16 table cases have no adapter and PROP-01 is prose,
    // so the rule is executable, not passing.
    expect(node.status).toBe('executable')
  })

  test('KN-40 cases run against a module that does not claim the rule prove that module, not the claim: the rule is not raised by them', () => {
    // Move the claim on R-MONEY-001 from the module its cases run against (amount) to one they do not run against.
    const claims = read('claims.json')
    const amount = claims.modules.find((m: { id: string }) => m.id === 'amount')
    const digits = claims.modules.find((m: { id: string }) => m.id === 'digits')
    const moved = amount.claims.find((c: { rule: string }) => c.rule === 'R-MONEY-001')
    amount.claims = amount.claims.filter((c: { rule: string }) => c.rule !== 'R-MONEY-001')
    digits.claims.push({ ...moved, exports: ['normalizeDigits'] })
    const before = rule(buildGraph(), 'R-MONEY-001')
    const after = rule(buildGraph({ claims }), 'R-MONEY-001')
    expect(before.status).toBe('passing')
    expect(after.contracts.map((c: Contract) => c.module)).toEqual(['digits'])
    // The facts stay: the cases ran and passed. They are just not evidence for this claimant.
    expect(after.cases.passed).toBe(before.cases.passed)
    expect(after.cases.byClaimant).toEqual({ ran: 0, passed: 0 })
    expect(after.status).toBe('claimed')
  })

  test('KN-41 in the graph of today every status follows from claimant-run cases: R-NUM-009 and R-BIDI-006 are not raised by other modules', () => {
    const graph = buildGraph()
    for (const r of graph.rules) {
      const counted = r.fixtures.filter((f) => f.byClaimant)
      expect(r.cases.byClaimant.ran, r.id).toBe(counted.reduce((n, f) => n + f.ran, 0))
      for (const f of r.fixtures) expect(f.byClaimant, `${r.id} ${f.set}`).toBe(f.module !== null && r.contracts.some((c: Contract) => c.module === f.module))
      if (r.status === 'passing') {
        expect(r.cases.byClaimant.passed, r.id).toBe(r.cases.withExpected)
        for (const f of r.fixtures) if (f.withExpected > 0) expect(f.byClaimant, `${r.id} ${f.set}`).toBe(true)
      }
      if (r.status === 'executable') expect(r.cases.byClaimant.ran, r.id).toBeGreaterThan(0)
      if (r.status === 'claimed') expect(r.cases.byClaimant.ran, r.id).toBe(0)
    }
    // R-NUM-009 is claimed by amount; its numerals-in-copy cases run against digits, which does not claim it.
    expect(rule(graph, 'R-NUM-009')).toMatchObject({ status: 'executable', cases: { ran: 24, passed: 24, byClaimant: { ran: 4, passed: 4 } } })
    // R-BIDI-006 is claimed by digits only; every case linked to it runs against amount or phone-eg.
    expect(rule(graph, 'R-BIDI-006')).toMatchObject({ status: 'claimed', cases: { ran: 90, byClaimant: { ran: 0, passed: 0 } } })
  })

  test('KN-42 a case that names a rule links its set to the rule even when neither the set nor the rule says so; none of the 13 such links is dropped', () => {
    const graph = buildGraph()
    const fixtureFiles = fs.readdirSync(new URL('../data/fixtures/', import.meta.url)).filter((f) => f.endsWith('.json'))
    let caseLinks = 0
    let caseOnly = 0
    for (const file of fixtureFiles) {
      const doc = JSON.parse(fs.readFileSync(new URL(`../data/fixtures/${file}`, import.meta.url), 'utf8'))
      for (const c of doc.data.cases) {
        for (const id of c.rules ?? []) {
          caseLinks++
          const entry = rule(graph, id).fixtures.find((f) => f.set === doc.id)
          expect(entry, `${c.id} names ${id}`).toBeDefined()
          if (entry!.link === 'case') caseOnly++
        }
      }
    }
    expect(caseLinks).toBeGreaterThan(50)
    expect(caseOnly).toBe(13)
    // PROP-04 names R-NUM-002. It has an expected value and cannot be run, so the rule is not "passing".
    const node = rule(graph, 'R-NUM-002')
    expect(node.fixtures.find((f) => f.set === 'properties-harvested')).toMatchObject({ link: 'case', granularity: 'case', cases: 1, withExpected: 1, ran: 0, skipped: 1 })
    expect(node.status).toBe('executable')
  })

  test('KN-43 seed 20261224: over 12 random result files (1,092 rule statuses) the status equals a naive model computed from the raw corpus files', () => {
    const random = mulberry32(20261224)
    const claims = read('claims.json')
    const real = results()
    const fixtureDocs = fs
      .readdirSync(new URL('../data/fixtures/', import.meta.url))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(new URL(`../data/fixtures/${f}`, import.meta.url), 'utf8')))
    const ruleDocs = fs
      .readdirSync(new URL('../data/rules/', import.meta.url))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(new URL(`../data/rules/${f}`, import.meta.url), 'utf8')))
    const moduleIds: string[] = claims.modules.filter((m: { status: string }) => m.status === 'exists').map((m: { id: string }) => m.id)
    const seen = new Set<string>()
    let checked = 0
    for (let round = 0; round < 12; round++) {
      // Every case gets a random outcome and every set a random runner module (or none). Round 0 keeps today's
      // runner modules and passes every case that has an expected value, so that "passing" is reached.
      const sets = fixtureDocs.map((doc) => {
        const module: string | null = round === 0 ? real.sets.find((s: { set: string }) => s.set === doc.id).module : random() < 0.2 ? null : moduleIds[Math.floor(random() * moduleIds.length)]!
        const out = { set: doc.id, adapter: 'ready', module, functions: [], passed: [] as string[], failed: [] as string[], skipped: [] as { id: string; reason: string; detail: string }[] }
        for (const c of doc.data.cases) {
          // The runner never runs a case without an expected value, and the builder refuses results that say so.
          const roll = c.expected === undefined ? 1 : random()
          if (roll < (round === 0 ? 1 : 0.9)) out.passed.push(c.id)
          else if (roll < 0.95) out.failed.push(c.id)
          else out.skipped.push({ id: c.id, reason: 'needs-module', detail: 'random' })
        }
        return out
      })
      const graph = buildGraph({ results: { ...real, sets } })
      const outcome = new Map<string, string>()
      for (const s of sets) {
        for (const id of s.passed) outcome.set(id, 'passed')
        for (const id of s.failed) outcome.set(id, 'failed')
      }
      for (const doc of ruleDocs) {
        const id: string = doc.id
        const claimants: string[] = claims.modules.filter((m: any) => m.status === 'exists' && (m.claims ?? []).some((c: any) => c.rule === id)).map((m: any) => m.id)
        let withExpected = 0
        let good = 0
        let ranByClaimant = 0
        for (const set of fixtureDocs) {
          const named = set.data.cases.filter((c: any) => (c.rules ?? []).includes(id))
          const linked = (doc.data.fixtures ?? []).includes(set.id) || (set.data.rules ?? []).includes(id) || named.length > 0
          if (!linked) continue
          const runner = sets.find((s) => s.set === set.id)!.module
          for (const c of named.length > 0 ? named : set.data.cases) {
            if (c.expected !== undefined) withExpected++
            const result = outcome.get(c.id)
            if (result && runner !== null && claimants.includes(runner)) {
              ranByClaimant++
              if (result === 'passed' && c.expected !== undefined) good++
            }
          }
        }
        const allPassed = [...fixtureDocs].every((set) => {
          const named = set.data.cases.filter((c: any) => (c.rules ?? []).includes(id))
          const linked = (doc.data.fixtures ?? []).includes(set.id) || (set.data.rules ?? []).includes(id) || named.length > 0
          return !linked || (named.length > 0 ? named : set.data.cases).every((c: any) => outcome.get(c.id) !== 'failed')
        })
        const model = claimants.length === 0 ? 'unclaimed' : ranByClaimant === 0 ? 'claimed' : withExpected > 0 && good === withExpected && allPassed ? 'passing' : 'executable'
        expect(rule(graph, id).status, `round ${round}, ${id}`).toBe(model)
        seen.add(model)
        checked++
      }
    }
    expect(checked).toBe(12 * 91)
    // The random results reach every status, so the model is compared on each branch.
    expect([...seen].sort()).toEqual([...STATUSES].sort())
  })

  test('KN-45 results that report a case the set does not have, or a verdict on a case without an expected value, are refused', () => {
    const unknown = results()
    unknown.sets.find((s: { set: string }) => s.set === 'amounts').passed.push('AM-999')
    expect(() => buildGraph({ results: unknown })).toThrow(/set "amounts" reports case AM-999, which that set does not have/)
    // AM-080 has no expected value. Counted as passed it would stand in for a skipped case in a bare count.
    const noExpected = results()
    const amounts = noExpected.sets.find((s: { set: string }) => s.set === 'amounts')
    amounts.skipped = amounts.skipped.filter((s: { id: string }) => s.id !== 'AM-080')
    amounts.passed.push('AM-080')
    expect(() => buildGraph({ results: noExpected })).toThrow(/reports case AM-080 as run, but the corpus has no expected value for it/)
  })

  test('KN-44 building twice gives the same bytes, and results that list a case as both passed and skipped never count it as passed', () => {
    expect(serialize(buildGraph())).toBe(serialize(buildGraph()))
    const altered = results()
    const amounts = altered.sets.find((s: { set: string }) => s.set === 'amounts')
    amounts.skipped.push({ id: 'AM-044', reason: 'needs-module', detail: 'listed twice on purpose' })
    const node = rule(buildGraph({ results: altered }), 'R-MONEY-001')
    expect(node.status).toBe('executable')
    expect(node.cases.passed).toBe(rule(buildGraph(), 'R-MONEY-001').cases.passed - 1)
  })
})
