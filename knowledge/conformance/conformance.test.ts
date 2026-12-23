/**
 * The conformance runner: every case of every fixture set of the corpus, run against the function that claims
 * to implement it. One Vitest test per case that can run, named with the case's own corpus id. A case that
 * cannot run is not a test: it is listed with its reason in COVERAGE.md and counted by KN-20.
 *
 * Side effects of a run, all generated and deterministic:
 *   knowledge/conformance/results.json   what passed, failed and was skipped — the only source of "passing"
 *   knowledge/conformance/COVERAGE.md    the same, for people
 *   knowledge/graph/graph.json           rebuilt, so rule statuses follow the results
 */
import fs from 'node:fs'
import { afterAll, describe, expect, test } from 'vitest'
import { buildGraph, serialize, writeGraph } from '../graph/build.mjs'
import { ADAPTERS, deepEqual, loadFixtureSets, planCase, runAll, runCase, runFixtureSet } from './index'
import { DECISIONS, decidedExpectation } from './decisions'
import type { FixtureCase } from './types'
import { COVERAGE_FILE, RESULTS_FILE, renderCoverage, serializeResults, toResults, writeAtomic } from './report'

const sets = loadFixtureSets()

describe('corpus conformance', () => {
  for (const set of sets) {
    const runnable = set.cases.filter((c) => planCase(set, c).run)
    if (runnable.length === 0) continue
    describe(set.id, () => {
      for (const c of runnable) {
        test(`${c.id} ${set.id}: ${c.tags.join(', ')}`, () => {
          const outcome = runCase(set, c)
          if (outcome.status === 'failed' && outcome.message?.startsWith('threw')) throw new Error(`${c.id}: the function under test ${outcome.message}`)
          // The verdict is runCase's; toEqual is here for the readable diff.
          if (outcome.status === 'failed') expect(outcome.actual).toEqual(outcome.expected)
          expect(outcome.status).toBe('passed')
        })
      }
    })
  }

  afterAll(() => {
    const results = toResults(runAll())
    writeAtomic(RESULTS_FILE, serializeResults(results))
    writeAtomic(COVERAGE_FILE, renderCoverage(sets, results))
    writeGraph()
  })
})

describe('conformance accounting', () => {
  test('KN-20 every case of every fixture set is either run or skipped with a reason, and none is counted twice', () => {
    const reports = runAll()
    const seen = new Set<string>()
    for (const report of reports) {
      const set = sets.find((s) => s.id === report.set)!
      const ids = [...report.passed, ...report.failed, ...report.skipped.map((s) => s.id)]
      expect(ids.slice().sort()).toEqual(set.cases.map((c) => c.id).sort())
      for (const id of ids) {
        expect(seen.has(id), `case id ${id} appears twice`).toBe(false)
        seen.add(id)
      }
      for (const skip of report.skipped) expect(skip.detail.length, `${skip.id} is skipped without a detail`).toBeGreaterThan(10)
    }
    expect(seen.size).toBe(sets.reduce((n, s) => n + s.cases.length, 0))
  })

  test('KN-21 every fixture set of the corpus has an adapter file and every adapter names a set of the corpus', () => {
    const setIds = sets.map((s) => s.id).sort()
    expect(Object.keys(ADAPTERS).sort()).toEqual(setIds)
    for (const id of setIds) expect(fs.existsSync(new URL(`./adapters/${id}.ts`, import.meta.url)), `adapters/${id}.ts`).toBe(true)
  })

  test('KN-22 a case without an expected value is never run, and "no-expected" is used for exactly those cases of runnable sets', () => {
    for (const set of sets) {
      for (const c of set.cases) {
        const plan = planCase(set, c)
        if (c.expected === undefined) expect(plan.run, `${c.id} has no expected value`).toBe(false)
        if (!plan.run && plan.skip.reason === 'no-expected') expect(c.expected).toBeUndefined()
      }
    }
  })

  test('KN-23 AM-044 (the comma-suggestion stack overflow) is run as a real case, not skipped', () => {
    const amounts = sets.find((s) => s.id === 'amounts')!
    const c = amounts.cases.find((x) => x.id === 'AM-044')!
    expect(planCase(amounts, c).run).toBe(true)
    expect(runCase(amounts, c).status).not.toBe('skipped')
  })

  test('KN-24 results.json and COVERAGE.md on disk are what this run produced, and COVERAGE.md names every skipped case', () => {
    const results = toResults(runAll())
    expect(fs.readFileSync(RESULTS_FILE, 'utf8')).toBe(serializeResults(results))
    const coverage = fs.readFileSync(COVERAGE_FILE, 'utf8')
    expect(coverage).toBe(renderCoverage(sets, results))
    for (const report of results.sets) for (const skip of report.skipped) expect(coverage, skip.id).toContain(`\`${skip.id}\``)
  })

  test('KN-25 graph.json follows the results: it is up to date and no rule is "passing" with a failed, skipped or un-run expected case', () => {
    const graph = buildGraph()
    expect(fs.readFileSync(new URL('../graph/graph.json', import.meta.url), 'utf8')).toBe(serialize(graph))
    for (const rule of graph.rules) {
      if (rule.status !== 'passing') continue
      expect(rule.cases.failed, rule.id).toBe(0)
      expect(rule.cases.passed, rule.id).toBe(rule.cases.withExpected)
      expect(rule.cases.passed, rule.id).toBeGreaterThan(0)
      expect(rule.contracts.length, rule.id).toBeGreaterThan(0)
    }
  })

  test('KN-26 the README snippet: runFixtureSet reports one set case by case', () => {
    const report = runFixtureSet('phones-harvested')
    expect(report.passed.length + report.failed.length + report.skipped.length).toBe(6)
    expect(report.module).toBe('phone-eg')
    expect(() => runFixtureSet('no-such-set')).toThrow(/\[unknown-fixture-set\]/)
  })
})

/** Every leaf of a JSON value with its path; an empty array or object is a leaf too. */
function leaves(value: unknown, path: (string | number)[] = [], out: { path: (string | number)[]; value: unknown }[] = []) {
  const children = Array.isArray(value) ? value.map((v, i) => [i, v] as const) : value !== null && typeof value === 'object' ? Object.entries(value) : null
  if (children === null || children.length === 0) out.push({ path, value })
  else for (const [key, child] of children) leaves(child, [...path, key], out)
  return out
}
function withLeaf(root: unknown, path: (string | number)[], leaf: unknown): unknown {
  if (path.length === 0) return leaf
  const copy = structuredClone(root) as any
  let at = copy
  for (const key of path.slice(0, -1)) at = at[key]
  at[path[path.length - 1]!] = leaf
  return copy
}
/** A different value of the same kind. A string gets an invisible U+200F appended: the hardest change to see. */
const otherValue = (v: unknown) => (typeof v === 'boolean' ? !v : typeof v === 'number' ? v + 1 : typeof v === 'string' ? `${v}\u200f` : v === null ? 0 : Array.isArray(v) ? ['x'] : { x: 1 })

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

describe('conformance under attack', () => {
  test('KN-27 every value an expectation states is compared: changing any one of them, even by an invisible mark, fails its case', () => {
    let mutations = 0
    const undetected: string[] = []
    for (const set of sets) {
      for (const c of set.cases) {
        if (!planCase(set, c).run) continue
        for (const leaf of leaves(c.expected)) {
          mutations++
          const altered: FixtureCase = { ...c, expected: withLeaf(c.expected, leaf.path, otherValue(leaf.value)) }
          // An altered expectation may move the case to "skipped" (a status removed); it must never pass.
          const status = planCase(set, altered).run ? runCase(set, altered).status : 'skipped'
          if (status === 'passed') undetected.push(`${c.id} ${leaf.path.join('.')}`)
        }
      }
    }
    expect(mutations).toBeGreaterThan(700)
    expect(undetected).toEqual([])
  })

  test('KN-28 deepEqual tells apart what looks the same: digit systems, tashkeel, tatweel, hamza forms, bidi marks, NFC and NFD, lone surrogates', () => {
    const lookAlikes: [string, string][] = [
      ['١٢٣', '123'], // Arabic-Indic and Latin digits
      ['١٢٣', '۱۲۳'], // Arabic-Indic and Extended Arabic-Indic digits
      ['٤', '۴'], // U+0664 and U+06F4
      ['محمد', 'مُحَمَّد'], // tashkeel
      ['محمد', 'محـمد'], // tatweel
      ['أحمد', 'احمد'], // hamza on alef
      ['إيمان', 'ايمان'],
      ['مؤمن', 'مومن'],
      ['علي', 'على'], // yeh and alef maksura
      ['علي', 'علی'], // Arabic yeh and Farsi yeh
      ['مدرسة', 'مدرسه'], // teh marbuta and heh
      ['كتاب', 'کتاب'], // kaf and keheh
      ['أحمد', 'أحمد\u200f'], // trailing RLM
      ['abc', '\u2066abc\u2069'], // isolates
      ['1 000', '1\u00a0000'], // space and no-break space
      ['1\u00a0000', '1\u202f000'], // no-break and narrow no-break space
      ['آ', 'ا\u0653'], // NFC and NFD of alef with madda
      ['\ud83d', '\ud83d\ude00'], // lone surrogate and the pair
      ['', ' '],
    ]
    for (const [a, b] of lookAlikes) {
      expect(deepEqual(a, b), `${JSON.stringify(a)} vs ${JSON.stringify(b)}`).toBe(false)
      expect(deepEqual({ text: a }, { text: b })).toBe(false)
      expect(deepEqual([a], [b])).toBe(false)
      expect(deepEqual(a, a)).toBe(true)
    }
    // Shapes: null, empty and absent are three things; an undefined property is absent.
    expect(deepEqual(null, undefined)).toBe(false)
    expect(deepEqual(null, 0)).toBe(false)
    expect(deepEqual(null, '')).toBe(false)
    expect(deepEqual({ minor: null }, {})).toBe(false)
    expect(deepEqual({ minor: undefined }, {})).toBe(true)
    expect(deepEqual({}, [])).toBe(false)
    expect(deepEqual([], [undefined])).toBe(false)
    expect(deepEqual({ a: 1 }, { b: 1 })).toBe(false)
    expect(deepEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
    expect(deepEqual(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(deepEqual(1, '1')).toBe(false)
    expect(deepEqual(0.1 + 0.2, 0.3)).toBe(false)
    expect(deepEqual(9007199254740993n, 9007199254740993n)).toBe(true)
  })

  test('KN-29 seed 20261225: over 2,000 random pairs of JSON values deepEqual agrees with comparing their canonical JSON, and is symmetric', () => {
    const random = mulberry32(20261225)
    const atoms = [null, true, false, 0, 1, -1, 1.5, '', ' ', '0', '٠', '۰', 'أ', 'ا', 'ـ', 'مُ', '\u200f', '\ud83d\ude00', 'a']
    const make = (depth: number): unknown => {
      const roll = random()
      if (depth === 0 || roll < 0.5) return atoms[Math.floor(random() * atoms.length)]
      const size = Math.floor(random() * 3)
      if (roll < 0.75) return Array.from({ length: size }, () => make(depth - 1))
      return Object.fromEntries(Array.from({ length: size }, () => [['a', 'b', 'ي', 'ی'][Math.floor(random() * 4)]!, make(depth - 1)]))
    }
    /** The naive model: JSON text with object keys sorted. */
    const canonical = (v: unknown): string =>
      Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v !== null && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v)
    let equalPairs = 0
    for (let i = 0; i < 2000; i++) {
      const a = make(3)
      // Half the pairs are a copy with at most one change, so that equal and nearly-equal values are both common.
      const b = random() < 0.5 ? make(3) : random() < 0.5 ? structuredClone(a) : withLeaf(a, leaves(a)[0]!.path, make(1))
      const model = canonical(a) === canonical(b)
      expect(deepEqual(a, b), `pair ${i}: ${canonical(a)} vs ${canonical(b)}`).toBe(model)
      expect(deepEqual(b, a), `pair ${i}, reversed`).toBe(model)
      if (model) equalPairs++
    }
    expect(equalPairs).toBeGreaterThan(200)
    expect(equalPairs).toBeLessThan(1800)
  })

  test('KN-60 runCase never throws: hostile inputs (null, empty, whitespace, 100,000 tatweels, bidi controls, a lone surrogate) fail or pass, and never escape', () => {
    const hostileTexts = ['', ' ', '\u00a0\u202f\t\n', 'ـ'.repeat(100_000), '٩'.repeat(100_000), '\u202e\u2066\u2067\u2068\u2069\u200f\u200e', '\ud83d', 'مُ\u0651'.repeat(5_000), '١۲3٫٤،٥']
    let ran = 0
    const started = performance.now()
    for (const set of sets) {
      const first = set.cases.find((c) => planCase(set, c).run)
      if (!first) continue
      const inputs: unknown[] = [null, undefined, 42, 'text', [], {}, ...hostileTexts.map((text) => ({ ...(first.input as object), text, query: text, target: text, name: text }))]
      for (const input of inputs) {
        const outcome = runCase(set, { ...first, input })
        expect(['passed', 'failed', 'skipped'], `${set.id} with ${JSON.stringify(input)?.slice(0, 40)}`).toContain(outcome.status)
        expect(outcome.id).toBe(first.id)
        ran++
      }
      // An expectation of the wrong shape is a failure or a skip with a reason; it is never a pass.
      for (const expected of [null, 'valid', 0, [], {}]) expect(runCase(set, { ...first, expected }).status, `${set.id} with expected ${JSON.stringify(expected)}`).not.toBe('passed')
    }
    expect(ran).toBeGreaterThan(100)
    // Generous budget: the nine sets, fifteen hostile inputs each, some of them 100,000 characters long.
    expect(performance.now() - started).toBeLessThan(20_000)
  }, 120_000)

  test('KN-63 a case without an expected value is skipped as "no-expected" and nothing else, in every set that has an adapter: 14 cases today', () => {
    let count = 0
    for (const set of sets) {
      if (ADAPTERS[set.id]!.kind === 'none') continue
      for (const c of set.cases) {
        if (c.expected !== undefined) continue
        count++
        expect(planCase(set, c), c.id).toMatchObject({ run: false, skip: { reason: 'no-expected' } })
      }
      // Take the expectation away from a case that runs today: it stops running, for that reason.
      const runnable = set.cases.find((c) => planCase(set, c).run)
      if (runnable) {
        const { expected: _expected, ...bare } = runnable
        expect(planCase(set, bare), `${runnable.id} without its expectation`).toMatchObject({ run: false, skip: { reason: 'no-expected' } })
        expect(runCase(set, bare).status).toBe('skipped')
      }
    }
    expect(count).toBe(14)
    const reasons = toResults(runAll()).sets.flatMap((s) => s.skipped.map((skip) => skip.reason))
    expect(reasons.filter((r) => r === 'no-expected').length).toBe(14)
  })

  test('KN-64 the totals of results.json are the corpus counts: 693 cases, every one either run or skipped, and COVERAGE.md prints the same numbers', () => {
    const results = toResults(runAll())
    const cases = sets.reduce((n, s) => n + s.cases.length, 0)
    expect(cases).toBe(693)
    expect(results.totals.cases).toBe(cases)
    expect(results.totals.ran + results.totals.skipped).toBe(cases)
    expect(results.totals.passed + results.totals.failed).toBe(results.totals.ran)
    expect(results.totals.passed).toBe(results.sets.reduce((n, s) => n + s.passed.length, 0))
    expect(results.totals.skipped).toBe(results.sets.reduce((n, s) => n + s.skipped.length, 0))
    const coverage = renderCoverage(sets, results)
    expect(coverage).toContain(`| حالات في قاعدة المعرفة | ${cases} |`)
    expect(coverage).toContain(`| نُفِّذت | ${results.totals.ran} |`)
    expect(coverage).toContain(`| تُخطّيت مع ذكر السبب | ${results.totals.skipped} |`)
    // Per set, the row adds up to the set's own case count.
    for (const report of results.sets) expect(report.passed.length + report.failed.length + report.skipped.length, report.set).toBe(sets.find((s) => s.id === report.set)!.cases.length)
  })

  test('KN-61 running is repeatable and leaves the fixtures as they were: two runs give the same results, and no adapter changes a case', () => {
    const before = JSON.stringify(sets)
    const first = serializeResults(toResults(runAll()))
    const second = serializeResults(toResults(runAll()))
    expect(second).toBe(first)
    expect(JSON.stringify(sets)).toBe(before)
    for (const set of sets) for (const c of set.cases) if (planCase(set, c).run) runCase(set, c)
    expect(JSON.stringify(sets)).toBe(before)
    expect(JSON.stringify(loadFixtureSets())).toBe(before)
  })

  test('KN-62 only EG runs for phones and only the three currencies of the amount module run for amounts: every other region or currency is skipped with a reason, never guessed', () => {
    for (const id of ['phone-inputs', 'phones-harvested']) {
      const set = sets.find((s) => s.id === id)!
      for (const c of set.cases) {
        const region = (c.input as { region: string }).region
        const plan = planCase(set, c)
        if (region !== 'EG') {
          expect(plan.run, `${c.id} (${region})`).toBe(false)
          if (!plan.run) expect(['needs-module', 'no-expected']).toContain(plan.skip.reason)
        }
      }
      // A region nobody supports yet is skipped by name, whatever the case says about it.
      const first = set.cases.find((c) => planCase(set, c).run)!
      for (const region of ['AE', 'SA', 'XX', '', 'eg']) {
        const plan = planCase(set, { ...first, input: { ...(first.input as object), region } })
        expect(plan.run, `region ${JSON.stringify(region)}`).toBe(false)
        if (!plan.run) expect(plan.skip.detail).toContain(`region ${region}`)
      }
    }
    for (const id of ['amounts', 'amounts-harvested']) {
      const set = sets.find((s) => s.id === id)!
      const first = set.cases.find((c) => planCase(set, c).run)!
      for (const currency of ['USD', 'AED', 'egp', '', 'constructor', 'toString']) {
        const plan = planCase(set, { ...first, input: { ...(first.input as object), currency } })
        expect(plan.run, `currency ${JSON.stringify(currency)}`).toBe(false)
      }
    }
  })

  test('KN-65 every replaced expectation names an existing ADR and the value the corpus holds today, and lapses when that value changes', () => {
    const adrs = fs.readdirSync(new URL('../../docs/adr/', import.meta.url))
    const cases = new Map(sets.flatMap((s) => s.cases.map((c) => [c.id, c] as const)))
    for (const [id, decision] of Object.entries(DECISIONS)) {
      expect(adrs.some((file) => file.startsWith(`${decision.adr}-`)), id).toBe(true)
      expect(cases.get(id)?.expected, id).toEqual(decision.was)
      expect(decision.now, id).not.toEqual(decision.was)
      expect(decidedExpectation(id, decision.was), id).toEqual(decision.now)
      const changed = { status: 'valid', canonical: '1.00' }
      expect(decidedExpectation(id, changed), id).toBe(changed)
    }
    const untouched = { status: 'invalid' }
    expect(decidedExpectation('AM-044', untouched)).toBe(untouched)
    expect(decidedExpectation('constructor', untouched)).toBe(untouched)
  })
})
