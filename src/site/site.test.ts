import { describe, expect, test } from 'vitest'
import { CASE_COUNT, describe as describeEntry, ENTRIES, parseProse, type SpotEntry } from './blind-spots/data'
import { PROBLEMS_EN } from './blind-spots/problems.en'
import { loadRunners, NotRunnable, runEntry, summarise, type Runner } from './blind-spots/run'
import { discoverEngines, ENGINES, ENGINE_ENTRIES } from './demos/catalogue'
import { loadLabs, type Lab } from './labs/registry'
import { DEFAULT_PREFS, pickText, readPrefs } from './prefs'
import { isSiteRoute, mountsAll, sitePage } from './routes'
import { readPasted } from './sections/Hero'
import { readStatus } from './data/status'

const entry = (patch: Partial<SpotEntry> = {}): SpotEntry => ({ id: 'Z1', family: 'digits', owner: 'number', status: 'fact', name_ar: 'أ', name_en: 'a', op: 'double', needs_review: false, verified: '', rule_en: '', cases: [{ input: 2, expected: 4 }, { input: 3, expected: 7 }], ...patch })
const double: Runner = { calls: 'double(n)', module: 'x', run: (n) => (n as number) * 2 }

describe('blind-spot runner', () => {
  test('ST-01 a runnable case passes or fails by comparing the real result with the expectation', () => {
    const { cases } = runEntry(entry(), { double })
    expect(cases.map((c) => [c.outcome, c.actual])).toEqual([['passed', 4], ['failed', 6]])
  })
  test('ST-02 a needs_review case is never counted as a pass or a failure of the library', () => {
    const summary = summarise([runEntry(entry({ needs_review: true }), { double })])
    expect(summary).toEqual({ total: 2, ran: 2, passed: 0, failed: 0, review: 2, notRunnable: 0 })
  })
  test('ST-03 an op with no runner is reported as not runnable, also for names inherited from Object', () => {
    for (const op of ['unknown', 'toString']) expect(summarise([runEntry(entry({ op }), { double })])).toMatchObject({ ran: 0, failed: 0, notRunnable: 2 })
  })
  test('ST-04 a runner may refuse a case with a reason, and a runner that throws is a failure', () => {
    const refuse: Runner = { ...double, run: () => new NotRunnable({ ar: 'س', en: 'r' }) }
    const crash: Runner = { ...double, run: () => { throw new Error('boom') } }
    expect(runEntry(entry(), { double: refuse }).cases[0]).toMatchObject({ outcome: 'not-runnable', reason: { en: 'r' } })
    expect(runEntry(entry(), { double: crash }).cases[0]).toMatchObject({ outcome: 'failed', actual: 'throws: boom' })
  })
  test('ST-05 a runner file that fails to load removes its own ops and nothing else', async () => {
    const { table, broken } = await loadRunners({ './runners/a.ts': async () => ({ runners: { double } }), './runners/b.ts': () => Promise.reject(new Error('x')) })
    expect(Object.keys(table)).toEqual(['double'])
    expect(broken).toEqual(['b'])
  })
  test('ST-06 every runner file loads, maps only ops the catalogue has, and the totals cover every case', async () => {
    const { table, broken } = await loadRunners()
    expect(broken).toEqual([])
    const ops = new Set(ENTRIES.map((e) => e.op))
    expect(Object.keys(table).filter((op) => !ops.has(op))).toEqual([])
    const s = summarise(ENTRIES.map((e) => runEntry(e, table)))
    expect(s.total).toBe(CASE_COUNT)
    expect(s.passed + s.failed + s.review + s.notRunnable).toBe(s.total)
    expect(s.passed).toBeGreaterThan(0)
  })
  test('ST-07 every entry has an explanation in Arabic from the document and in English', () => {
    for (const e of ENTRIES) {
      expect(describeEntry(e).what.ar, e.id).not.toBe(e.name_ar)
      expect(PROBLEMS_EN[e.id], e.id).toBeTruthy()
    }
    expect(parseProse('### A1 · س / x\n\n- **ما يحدث:** ص **ع**.\n').get('A1')).toEqual({ what: 'ص ع.', impact: '', rule: '' })
  })
})

describe('registries', () => {
  test('ST-10 an engine is ready when its demo file exists, built when only documented, otherwise under construction', () => {
    const infos = ENGINES.filter((e) => ['number', 'text', 'names'].includes(e.id))
    const load = async () => ({ default: () => null, code: '' })
    const found = discoverEngines(infos, { './number.demo.tsx': load, './extra.demo.tsx': load }, ['packages/arabic/src/text/README.md'])
    expect(found.map((e) => [e.id, e.state])).toEqual([['number', 'ready'], ['text', 'built'], ['names', 'building'], ['extra', 'ready']])
  })
  test('ST-11 every demo file in the folder belongs to a listed engine', () => {
    expect(ENGINE_ENTRIES.filter((e) => e.state === 'ready').every((e) => e.title.ar !== e.id)).toBe(true)
  })
  test('ST-12 labs are discovered; a family lab replaces the site demo with its id and a broken one is named', async () => {
    const lab = (id: string): { lab: Lab } => ({ lab: { id, title: { ar: id, en: id }, component: () => null } })
    const { labs, broken } = await loadLabs({ './button.lab.tsx': async () => lab('button'), '../../pages/labs/button.lab.tsx': async () => lab('button'), '../../pages/labs/bad.lab.tsx': () => Promise.reject(new Error('x')) })
    expect(labs.map((l) => [l.id, l.origin])).toEqual([['button', 'family']])
    expect(broken).toEqual(['../../pages/labs/bad.lab.tsx'])
  })
})

describe('preferences, routes and status', () => {
  test('ST-20 a string follows language and numerals, and codes keep their own digits', () => {
    const text = { ar: 'عدد 12 في CUS-08', en: '12 in CUS-08' }
    expect(pickText(text, { language: 'ar', numerals: 'arab' })).toBe('عدد ١٢ في CUS-08')
    expect(pickText(text, { language: 'en', numerals: 'latn' })).toBe('12 in CUS-08')
  })
  test('ST-21 stored preferences keep only known values', () => {
    expect(readPrefs('{"language":"fr","numerals":"arab","x":1}')).toEqual({ ...DEFAULT_PREFS, numerals: 'arab' })
    expect(readPrefs('not json')).toEqual(DEFAULT_PREFS)
  })
  test('ST-22 the empty hash and #/site are the site; every other route stays with the workbench', () => {
    expect([[], ['site'], ['progress'], ['components', 'x']].map(isSiteRoute)).toEqual([true, true, false, false])
    expect(sitePage(['site', 'engines'])).toEqual({ page: 'home', section: 'engines' })
    expect(sitePage(['site', 'blind-spots', 'D11'])).toEqual({ page: 'blind-spots', entry: 'D11' })
    expect([mountsAll('#/site?mount=all'), mountsAll('#/')]).toEqual([true, false])
  })
  test('ST-23 the hero reads typed and pasted amounts to one canonical value and keeps an invalid one invalid', () => {
    for (const s of ['١٬٢٥٠٫٥٠', '1,250.50', '\u200fالإجمالي: ١٬٢٥٠٫٥٠ ر.س ']) expect(readPasted(s).result.canonical).toBe('1250.50')
    expect(readPasted('١٢ ألف').result.canonical).toBeNull()
    expect(readPasted('abc').result.canonical).toBeNull()
  })
  test('ST-24 a missing or malformed status field is null, never zero', () => {
    expect(readStatus(null)).toEqual({ generatedAt: null, commit: null, dirty: null, modules: [], failures: [] })
    expect(readStatus({ modules: [{ package: 'p', passed: '5', failed: -1 }] }).modules).toEqual([{ package: 'p', module: '', passed: null, failed: null, skipped: null, brokenFiles: null }])
  })
})
