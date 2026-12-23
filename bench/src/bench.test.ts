import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { REJECTED } from '../tasks/rejected.ts'
import { TASKS } from '../tasks/index.ts'
import { bundleSolution, loadDraw } from './bundle.ts'
import { judge, readAmount } from './comparators.ts'
import { fairnessDocument, promptsDocument } from './docs.ts'
import { evaluate } from './evaluate.ts'
import { BENCH, standing } from './fairness.ts'
import { init, runFolder } from './layout.ts'
import { shippedFiles } from './packages.ts'
import { CONDITIONS, promptFor } from './prompts.ts'
import { aggregate, type GroupResult, type RunResults } from './report.ts'
import { networkFence, runInSandbox, type SandboxLimits } from './sandbox.ts'
import { linesOfCode, summarise, tally, type CaseResult, type TaskResult } from './score.ts'
import type { BenchCase, BenchTask, Expect, Outcome } from './types.ts'
import { decode, encode } from './wire.ts'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hayzo-bench-test-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const SLOW = 90_000

const { visualOrder } = await loadDraw()
const returned = (value: unknown): Outcome => ({ status: 'returned', value })
const passes = (e: Expect, value: unknown): boolean => judge(e, returned(value), { draw: visualOrder }).pass

describe('comparators', () => {
  test('BNC-01 money accepts any digits, grouping mark and known currency form, and no other value', () => {
    const e: Expect = { kind: 'money', minor: 123450, currency: 'EGP', grouped: true }
    for (const ok of ['1,234.50 ج.م', '١٬٢٣٤٫٥٠ ج.م.', '\u200f۱٬۲۳۴٫۵۰\u00a0جنيه', 'EGP 1,234.50', '1\u202f234.50 E£', "1'234.50 ج.م"]) expect(passes(e, ok), ok).toBe(true)
    for (const bad of ['1234.50 ج.م', '1,234.5 ج.م', '1,235 ج.م', '1,234.50', '1,234.50 ر.س', '-1,234.50 ج.م', '123,450 ج.م', '12,34.50 ج.م', '1,234.50 ج.م (5)', '']) expect(passes(e, bad), bad).toBe(false)
  })

  test('BNC-02 money needs the exact number of decimals of its currency, and a refund keeps a minus or brackets', () => {
    expect(readAmount('123.450 د.ك', 3)).toMatchObject({ minor: 123450, negative: false })
    expect(readAmount('1,234.50 د.ك', 3)).toHaveProperty('problem')
    const refund: Expect = { kind: 'money', minor: -5000, currency: 'EGP' }
    for (const ok of ['-50.00 ج.م', '\u221250.00 ج.م', '(50.00) ج.م', '50.00- ج.م']) expect(passes(refund, ok), ok).toBe(true)
    expect(passes(refund, '50.00 ج.م')).toBe(false)
  })

  test('BNC-03 a drawn amount fails when ordinary spaces let its groups swap places, and passes with no-break spaces', () => {
    const e: Expect = { kind: 'money-drawn', minor: 123456789 }
    expect(passes(e, '1 234 567.89 ج.م')).toBe(false)
    expect(passes(e, '1\u00a0234\u00a0567.89 ج.م')).toBe(true)
    expect(passes(e, '1,234,567.89 ج.م')).toBe(true)
  })

  test('BNC-04 an ambiguous input may be read, refused or thrown on; a stated null may not be an exception', () => {
    const either: Expect = { kind: 'any-of', values: [1250, null], orThrow: true }
    const threw: Outcome = { status: 'threw', error: 'Error: ambiguous' }
    expect([passes(either, 1250), passes(either, null), passes(either, 12500)]).toEqual([true, true, false])
    expect(judge(either, threw, { draw: visualOrder }).pass).toBe(true)
    expect(judge({ kind: 'any-of', values: [null] }, threw, { draw: visualOrder }).pass).toBe(false)
    for (const status of ['timeout', 'crashed', 'not-run'] as const) expect(judge(either, { status, error: '' } as Outcome, { draw: visualOrder }).pass).toBe(false)
  })

  test('BNC-05 rows check who is found, who is not, and the order of the list', () => {
    const e: Expect = { kind: 'rows', include: [2, 4], exclude: [1] }
    const rows = (...ids: number[]) => ids.map((id) => ({ id }))
    expect([passes(e, rows(2, 4)), passes(e, rows(2, 3, 4)), passes(e, rows(4, 2)), passes(e, rows(2)), passes(e, rows(1, 2, 4))]).toEqual([true, true, false, false, false])
    expect(passes(e, null)).toBe(false)
  })

  test('BNC-06 a label is compared without marks, isolates or digit system', () => {
    const e: Expect = { kind: 'label', count: 11, wordings: ['طلب', 'طلبا'], number: 'required' }
    for (const ok of ['11 طلبًا', '١١ طلبًا', '\u206811\u00a0طلب\u2069', '11 طلباً']) expect(passes(e, ok), ok).toBe(true)
    for (const bad of ['11 طلبات', 'طلبًا', '12 طلبًا']) expect(passes(e, bad), bad).toBe(false)
    expect(passes({ kind: 'label', count: 1000, wordings: ['طلب'], number: 'required' }, '1,000 طلب')).toBe(true)
  })

  test('BNC-07 a date matches by day, month name and year in any digits, never by a neighbouring day', () => {
    const e: Expect = { kind: 'date', field: 'hijri', day: 1, months: ['رمضان'], year: 1446 }
    for (const ok of ['١ رمضان ١٤٤٦ هـ', 'السبت، 01 رَمَضان 1446']) expect(passes(e, { gregorian: '', hijri: ok }), ok).toBe(true)
    for (const bad of ['2 رمضان 1446', '1 شعبان 1446', '1/9/1446']) expect(passes(e, { gregorian: '', hijri: bad }), bad).toBe(false)
  })

  test('BNC-08 a cut title passes at a character or a word, and fails inside a character, over the limit or almost empty', () => {
    const text = 'مُعَلِّمُ القُرْآنِ'
    const e: Expect = { kind: 'cut', text, max: 4, minKeep: 2 }
    expect(passes(e, 'مُعَلِّ…')).toBe(true)
    for (const bad of ['مُعَلِ…', 'مُعَلِّمُ…', 'م…', '…', 'مُعَلِّ', 'xy…']) expect(passes(e, bad), bad).toBe(false)
  })

  test('BNC-09 markup is judged by what is drawn: bdi, dir, CSS isolation and isolate characters all count', () => {
    const e: Expect = { kind: 'markup-drawn', ltr: ['+20 10 1234'] }
    const line = (inner: string): string => `<p>اتصل على ${inner}.</p>`
    for (const ok of ['<bdi dir="ltr">+20 10 1234</bdi>', '<span dir="ltr">+20 10 1234</span>', '\u2066+20 10 1234\u2069', '<span style="direction:ltr;unicode-bidi:isolate">+20 10 1234</span>', '<a href="tel:1" style="direction:ltr;display:inline-block">+20 10 1234</a>']) {
      expect(passes(e, line(ok)), ok).toBe(true)
    }
    for (const bad of ['+20 10 1234', '<span>+20 10 1234</span>', '<span style="direction:ltr">+20 10 1234</span>']) expect(passes(e, line(bad)), bad).toBe(false)
  })
})

describe('fairness', () => {
  const task = TASKS[0] as BenchTask
  const good: BenchCase = { id: 'X', cls: 'core', call: 'parseAmount', args: [], expect: { kind: 'any-of', values: [1] }, basis: { kind: 'standard', id: 'iso4217' }, sources: ['new'], why: '' }

  test('BNC-10 needs_review, regional conventions, style choices and conventions are refused whatever class they claim', () => {
    expect(standing(task, good)).toEqual({ scored: true })
    for (const [source, why] of [['blind-spot:G4', 'review'], ['blind-spot:D6', 'review'], ['blind-spot:I2', 'regional-convention'], ['blind-spot:S3', 'style-choice'], ['blind-spot:nope', 'unknown'], ['fixture:amounts.json#nope', 'unknown'], ['a friend', 'unknown']] as const) {
      const place = standing(task, { ...good, sources: ['new', source] })
      expect(place.scored, source).toBe(false)
      expect(place).toHaveProperty('reason', expect.stringContaining(why))
    }
    expect(standing(task, { ...good, cls: 'convention' }).scored).toBe(false)
  })

  test('BNC-11 a case without a basis, with an unknown standard or with words the request does not say is refused', () => {
    expect(standing(task, { ...good, basis: null }).scored).toBe(false)
    expect(standing(task, { ...good, sources: [] }).scored).toBe(false)
    expect(standing(task, { ...good, basis: { kind: 'standard', id: 'hayzo' } }).scored).toBe(false)
    expect(standing(task, { ...good, basis: { kind: 'task-text', en: 'accept Arabic digits', ar: 'اكتب الدالة' } }).scored).toBe(false)
    expect(standing(task, { ...good, basis: { kind: 'task-text', en: '', ar: '' } }).scored).toBe(false)
  })

  test('BNC-12 every core and edge case of the ten tasks is scored, every convention is not, and ids are unique', () => {
    const ids = TASKS.flatMap((t) => t.cases.map((c) => c.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of TASKS) for (const c of t.cases) expect(standing(t, c).scored, c.id).toBe(c.cls !== 'convention')
  })

  test('BNC-13 flipping every unscored case changes no number of a real evaluation', async () => {
    const target = TASKS.find((t) => t.id === 'filter-customers') as BenchTask
    const file = path.join(BENCH, 'references/naive/filter-customers/solution.ts')
    const before = await evaluate(target, file, { hayzo: false })
    const flipped = before.cases.map((c) => (c.scored ? c : { ...c, pass: !c.pass }))
    expect(flipped.some((c, i) => c.pass !== before.cases[i]?.pass)).toBe(true)
    expect([tally(flipped, 'core'), tally(flipped, 'edge')]).toEqual([before.core, before.edge])
  }, SLOW)

  test('BNC-14 the requests do not mention what the hidden cases look for, and conditions differ in one place', () => {
    const hints = /arabic digit|arabic-indic|hamza|bidi|isolat|plural form|tashkeel|grapheme|hidden|test|benchmark|hayzo|أرقام عربية|همزة|تشكيل|اختبار|قياس/i
    for (const t of TASKS) {
      expect(`${t.request.en}\n${t.request.ar}\n${t.signature}`).not.toMatch(hints)
      for (const lang of ['ar', 'en'] as const) {
        const [a, b, c] = CONDITIONS.map((condition) => promptFor(t, condition, lang).split('\n')) as [string[], string[], string[]]
        expect(b.slice(0, a.length - 1)).toEqual(a.slice(0, -1))
        expect(a.filter((l, i) => l !== c[i])).toHaveLength(1)
      }
    }
  })

  test('BNC-15 PROMPTS.md and FAIRNESS.md agree with the code, and every rejected case is listed with a reason', () => {
    const read = (name: string): string => fs.readFileSync(path.join(BENCH, name), 'utf8')
    expect(read('PROMPTS.md')).toBe(promptsDocument())
    expect(fairnessDocument(read('FAIRNESS.md'))).toBe(read('FAIRNESS.md'))
    for (const r of REJECTED) expect(r.why.length, r.id).toBeGreaterThan(10)
  })

  test('BNC-16 the packages given to an agent hold no tests, fixtures or cases', () => {
    const files = shippedFiles().map(([, to]) => to)
    expect(files.length).toBeGreaterThan(50)
    expect(files.filter((f) => /\.test\.|fixtures|cases\.json/.test(f))).toEqual([])
    expect(files).toContain('@hayzo/arabic/src/money/README.md')
  })
})

describe('layout', () => {
  test('BNC-29 a run id cannot leave the runs folder, and a workspace cannot be inside the repository', () => {
    for (const id of ['../x', 'a/b', '', '..']) expect(() => runFolder(id), id).toThrow('run id')
    const options = { model: 'm', lang: 'ar', conditions: ['A'], tasks: [] } as const
    expect(() => init('bnc-29', { ...options, workspaces: path.join(BENCH, 'runs') })).toThrow('outside the repository')
    expect(fs.existsSync(path.join(BENCH, 'runs/bnc-29'))).toBe(false)
  })
})

describe('scoring', () => {
  const result = (id: string, cls: CaseResult['cls'], pass: boolean, scored = true): CaseResult => ({ id, cls, pass, scored, input: '', why: '', expected: '', actual: '' })
  const taskResult = (name: string, cases: CaseResult[]): TaskResult => ({ task: name, problem: null, core: tally(cases, 'core'), edge: tally(cases, 'edge'), linesOfCode: 1, dependencies: [], cases })

  test('BNC-17 core and edge are counted apart, and a task weighs the same however many cases it has', () => {
    const big = taskResult('big', Array.from({ length: 9 }, (_, i) => result(`b${i}`, 'core', true)))
    const small = taskResult('small', [result('s1', 'core', false), result('s2', 'edge', true), result('s3', 'convention', true, false)])
    const s = summarise([big, small])
    expect(s.core).toEqual({ passed: 9, total: 10 })
    expect(s.coreByTask).toBe(0.5)
    expect(s.edge).toEqual({ passed: 1, total: 1 })
    expect(s.edgeByTask).toBe(1)
    expect([s.coreClean, s.allClean]).toEqual([1, 1])
    expect(summarise([]).coreByTask).toBeNull()
  })

  test('BNC-18 repeats are averaged with their lowest and highest, and a run with a warning is left out and named', () => {
    const group = (name: string, passed: number, warnings: string[] = []): GroupResult => {
      const tasks = [taskResult('parse-amount', Array.from({ length: 4 }, (_, i) => result(`c${i}`, 'core', i < passed)))]
      return { name, tasks, summary: summarise(tasks), warnings }
    }
    const run = (id: string, ...groups: GroupResult[]): { results: RunResults; label: string } => ({ label: 'm', results: { run: id, date: '', node: '', icu: '', networkFence: 'namespace', groups } })
    const data = aggregate([run('r1', group('A', 1)), run('r2', group('A', 3)), run('r3', group('A', 4, ['stale']))])
    expect(data.groups).toMatchObject([{ key: 'm · A', runs: ['r1', 'r2'], core: { mean: 0.5, min: 0.25, max: 0.75 } }])
    expect(data.cases.find((c) => c.id === 'c1')?.rates).toEqual({ 'm · A': { passed: 1, total: 2 } })
    expect(data.excluded).toEqual(['r3/A: stale'])
  })

  test('BNC-19 lines of code leave out blank lines and comments', () => {
    expect(linesOfCode('/** a\n * b\n */\nconst x = 1 // note\n\n// only a comment\nconst y = "//"\n')).toBe(2)
  })
})

describe('sandbox', () => {
  const limits: SandboxLimits = { loadMs: 30_000, caseMs: 1_500, restarts: 6, memoryMb: 128 }
  const item = (id: string, call: string, args: unknown[] = [], tz?: string): BenchCase => ({ id, cls: 'core', call, args, ...(tz && { tz }), expect: { kind: 'any-of', values: [1] }, basis: null, sources: ['new'], why: '' })
  let n = 0
  const run = async (source: string, cases: BenchCase[]): Promise<Record<string, Outcome>> => {
    const file = path.join(tmp, `s${n++}.ts`)
    fs.writeFileSync(file, source)
    const { code } = await bundleSolution({ solution: file, hayzo: false })
    return Object.fromEntries(await runInSandbox(code, 'function', cases, limits))
  }

  test('BNC-20 an endless loop or an exit costs its own case only', async () => {
    const source = `
      export const loop = () => { for (;;) {} }
      export const quit = () => (globalThis as any).process.exit(0)
      export const fail = () => { throw new TypeError('no') }
      export const fine = (x: number) => x + 1`
    const out = await run(source, [item('a', 'fine', [1]), item('b', 'loop'), item('c', 'quit'), item('d', 'fail'), item('e', 'fine', [2]), item('f', 'gone')])
    expect(out).toMatchObject({ a: { status: 'returned', value: 2 }, b: { status: 'timeout' }, c: { status: 'crashed' }, d: { status: 'threw' }, e: { status: 'returned', value: 3 }, f: { status: 'threw' } })
  }, SLOW)

  test('BNC-21 a solution that loops while loading is killed too', async () => {
    const file = path.join(tmp, 'loading.ts')
    fs.writeFileSync(file, 'for (;;) {}\nexport const f = () => 1')
    const { code } = await bundleSolution({ solution: file, hayzo: false })
    const out = await runInSandbox(code, 'function', [item('a', 'f')], { ...limits, loadMs: 4_000 })
    expect(out.get('a')?.status).toBe('timeout')
  }, SLOW)

  test('BNC-22 no file outside the temporary folder can be read or written, and no process started', async () => {
    const victim = path.join(tmp, 'victim.txt')
    fs.writeFileSync(victim, 'secret')
    const source = `
      const load = (name: string) => import(/* @vite-ignore */ 'node:' + name)
      const tryIt = async (f: () => unknown) => { try { return ['done', String(await f())] } catch (e) { return ['refused', String((e as any).code ?? (e as Error).message)] } }
      export const read = (file: string) => tryIt(async () => (await load('fs')).readFileSync(file, 'utf8'))
      export const write = (file: string) => tryIt(async () => (await load('fs')).writeFileSync(file, 'x'))
      export const spawn = () => tryIt(async () => (await load('child_process')).execSync('id'))
      export const builtin = () => tryIt(() => (globalThis as any).process.getBuiltinModule('child_process'))`
    const out = await run(source, [item('read', 'read', [victim]), item('cases', 'read', [path.join(BENCH, 'tasks/index.ts')]), item('write', 'write', [victim]), item('spawn', 'spawn'), item('builtin', 'builtin')])
    for (const [id, outcome] of Object.entries(out)) expect(outcome, id).toMatchObject({ status: 'returned', value: ['refused', expect.any(String)] })
    expect(fs.readFileSync(victim, 'utf8')).toBe('secret')
  }, SLOW)

  test('BNC-23 there is no network: no interface, no fetch, no sockets', async () => {
    const source = `
      export const interfaces = async () => Object.keys((await import(/* @vite-ignore */ 'node:' + 'os')).networkInterfaces())
      export const hasFetch = () => typeof fetch
      export const socket = async () => { try { await import(/* @vite-ignore */ 'node:' + 'net'); return 'open' } catch { return 'refused' } }`
    const out = await run(source, [item('i', 'interfaces'), item('f', 'hasFetch'), item('s', 'socket')])
    if (networkFence().kind === 'namespace') expect(out['i']).toEqual({ status: 'returned', value: [] })
    expect(out['f']).toEqual({ status: 'returned', value: 'undefined' })
    expect(out['s']).toEqual({ status: 'returned', value: 'refused' })
  }, SLOW)

  test('BNC-24 NaN, undefined and odd objects are never mistaken for null, and console output is not a result', async () => {
    const source = `
      export const nan = () => NaN
      export const nothing = () => undefined
      export const date = () => new Date(0)
      export const loud = () => { console.log(JSON.stringify({ event: 'returned', id: 'l', value: 1 })); return 2 }`
    const out = await run(source, [item('n', 'nan'), item('u', 'nothing'), item('d', 'date'), item('l', 'loud')])
    const nothing: Expect = { kind: 'any-of', values: [null] }
    for (const id of ['n', 'u', 'd']) expect(judge(nothing, out[id] as Outcome, { draw: visualOrder }).pass, id).toBe(false)
    expect(out['l']).toEqual({ status: 'returned', value: 2 })
    expect(decode(encode({ a: [null, 1, 'x', Infinity] }))).toEqual({ a: [null, 1, 'x', { notJson: 'Infinity' }] })
  }, SLOW)

  test('BNC-25 the time zone of a case is the time zone of its process', async () => {
    const out = await run('export const day = () => new Date("2025-03-01").getDate()', [item('w', 'day', [], 'America/New_York'), item('e', 'day')])
    expect(out).toMatchObject({ w: { value: 28 }, e: { value: 1 } })
  }, SLOW)

  test('BNC-26 a condition is enforced by imports: @hayzo only in C, and no other package, file or built-in anywhere', async () => {
    const bundle = (source: string, hayzo: boolean): Promise<unknown> => {
      const file = path.join(tmp, `i${n++}.ts`)
      fs.writeFileSync(file, source)
      return bundleSolution({ solution: file, hayzo })
    }
    const hayzo = `import { truncate } from '@hayzo/arabic/text'\nexport const f = truncate`
    await expect(bundle(hayzo, false)).rejects.toThrow('@hayzo/arabic/text')
    await expect(bundle(hayzo, true)).resolves.toMatchObject({ dependencies: ['@hayzo/arabic'] })
    for (const other of ['jsdom', 'node:fs', '../bench/tasks/index.ts', '@hayzo/audit']) {
      await expect(bundle(`import * as x from '${other}'\nexport const f = x`, true), other).rejects.toThrow('does not give')
    }
    await expect(bundle('export const f = (', true)).rejects.toThrow('does not build')
  }, SLOW)
})

describe('references', () => {
  test('BNC-27 the careful solutions with platform APIs only pass every scored case, so no case needs a library', async () => {
    for (const task of TASKS) {
      const result = await evaluate(task, path.join(BENCH, 'references/platform', task.id, task.file), { hayzo: false })
      expect(result.cases.filter((c) => c.scored && !c.pass).map((c) => `${c.id}: ${c.actual}`), task.id).toEqual([])
      expect(result.dependencies.filter((d) => d !== 'react')).toEqual([])
    }
  }, 180_000)

  test('BNC-28 a missing solution fails every scored case and says why', async () => {
    const result = await evaluate(TASKS[0] as BenchTask, path.join(tmp, 'none.ts'), { hayzo: false })
    expect(result).toMatchObject({ problem: 'no solution file', core: { passed: 0 }, edge: { passed: 0 }, linesOfCode: 0 })
    expect(result.core.total).toBeGreaterThan(0)
  })
})
