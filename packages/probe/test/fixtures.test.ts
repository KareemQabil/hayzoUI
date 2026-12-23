import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { CLEAN_PAGES, DEFECTS, score, type Score } from '../fixtures/defects.ts'
import { startFixtures, type FixtureServer } from '../fixtures/server.ts'
import { formatHtml, formatJson, formatText, main, probe, type Finding, type ProbeResult } from '../src/index.ts'

// Real Chromium. A page takes seconds on an idle machine and a minute on a busy one.
const SLOW = 280_000
const LIMIT = { timeLimitMs: 240_000 }
const PLANTED = [...new Set(DEFECTS.map((d) => d.page))]
/** One test id for each planted page, in the order of the manifest. */
const PLANTED_IDS = [16, 17, 18, 19, 20, 29]
const PROBED: Record<(typeof CLEAN_PAGES)[number], string[]> = {
  'correct-shop': ['#amount', '#qty', '#offer-price', '#budget', '#salary', '#tel', '#tax', '#name', '#q'],
  'correct-cashier': ['#mobile', '#branch', '#cash', '#off', '#who'],
}
/** A page that tries to write in every way the probe must stop. */
const EAGER = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>كتابة</title><body style="font: 16px/1.8 'DejaVu Sans'">
<form id="f" action="/pay" method="post"><label>المبلغ <input name="amount" id="a"></label><button id="go">ادفع</button></form>
<form id="g" action="/leave"><label>رمز التحقق <input name="otp" id="o" maxlength="6"></label></form>
<button id="menu" type="button" aria-haspopup="menu" aria-expanded="false">حذف الكل</button>
<script>
document.querySelector('#a').addEventListener('input', () => { fetch('/save', { method: 'PUT', body: 'x' }).catch(() => {}); navigator.sendBeacon('/beacon', 'x'); document.querySelector('#f').requestSubmit() })
document.querySelector('#o').addEventListener('input', (e) => { if (e.target.value.length === 6) { document.querySelector('#g').submit(); location.href = '/leave?by=script' } })
for (const id of ['go', 'menu']) document.getElementById(id).addEventListener('click', () => fetch('/clicked?' + id))
new WebSocket('ws://' + location.host + '/socket')
</script></body></html>`
/** One field whose value sets the noun, wrong for some counts. */
const NOUNS = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>عدد</title><body style="font: 16px/1.8 'DejaVu Sans'">
<label>عدد القطع <input id="n" inputmode="numeric" value="1"></label><p id="p">1 قطعة</p>
<p data-probe-ignore>مثال مقصود: 3 منتج</p>
<script>const n = document.querySelector('#n'); n.addEventListener('input', () => { const v = n.value.replace(/[٠-٩۰-۹]/g, (d) => d.charCodeAt(0) & 15); document.querySelector('#p').textContent = v === '1' ? '1 قطعة' : v + ' قطع' })</script></body></html>`

let server: FixtureServer
const results = new Map<string, ProbeResult>()
const at = (page: string): string => `${server.url}/${page}.html`
const run = async (page: string): Promise<ProbeResult> => {
  let r = results.get(page)
  if (!r) results.set(page, (r = await probe(at(page), LIMIT)))
  return r
}

beforeAll(async () => {
  server = await startFixtures({ '/eager.html': EAGER, '/nouns.html': NOUNS })
})
afterAll(() => server.close())

describe('fixtures', () => {
  test.each(PLANTED.map((p, i) => [PLANTED_IDS[i]!, p] as const))('PRB-%i finds every planted defect of %s and claims nothing else', { timeout: SLOW }, async (_, page) => {
    const s: Score = score(page, (await run(page)).findings)
    expect(s.missed.map((d) => `${d.rule} ${d.at}`)).toEqual([])
    expect(s.extra.map((f) => `${f.status} ${f.id} ${f.locator}: ${f.observed.en}`)).toEqual([])
  })

  test('PRB-21 makes no proven and no likely claim about the shop done right, while trying its fields', { timeout: SLOW }, async () => {
    for (const page of CLEAN_PAGES) {
      const r = await run(page)
      expect(r.findings.filter((f) => f.status !== 'needs-a-person').map((f) => `${f.id} ${f.locator}: ${f.observed.en}`)).toEqual([])
      // Silence only counts when the probe did its work.
      const outcomes = Object.fromEntries(r.pages.flatMap((p) => p.fields).map((f) => [f.locator, f.outcome]))
      for (const id of PROBED[page]) expect(outcomes[id], id).toBe('probed')
      if (page === 'correct-shop') expect(outcomes['#secret']).toMatch(/^skipped: credentials/)
      // The shop has one collapsed panel, which safe mode leaves alone and says so.
      expect(r.skipped.map((s) => s.what)).toEqual(page === 'correct-shop' ? ['unopened'] : [])
    }
  })

  test('PRB-22 precision and recall over all fixture pages, as counts', { timeout: SLOW }, async () => {
    const all = await Promise.all([...PLANTED, ...CLEAN_PAGES].map(async (p) => score(p, (await run(p)).findings)))
    const sum = (f: (s: Score) => number): number => all.reduce((n, s) => n + f(s), 0)
    const line = `planted ${sum((s) => s.planted)}, found ${sum((s) => s.found)}; claims ${sum((s) => s.claims)}, unlisted ${sum((s) => s.extra.length)}`
    console.log(`probe fixtures: ${line}`)
    expect(line).toBe(`planted ${DEFECTS.length}, found ${DEFECTS.length}; claims ${DEFECTS.length}, unlisted 0`)
  })
})

describe('cashier', () => {
  const finding = async (id: string, at: string): Promise<Finding> => (await run('cashier')).findings.find((f) => f.id === id && f.locator.endsWith(at))!

  test('PRB-30 a phone typed and pasted with its country code is reported when digits are dropped without a word, with what was held', { timeout: SLOW }, async () => {
    const f = await finding('HZP-INP-010', '#mobile')
    const trials = f.measured['trials'] as { method: string; entered: string; afterLeaving: string }[]
    expect(trials.map((t) => [t.method, t.entered, t.afterLeaving])).toEqual([
      ['type', '+201012345678', '20101234567'],
      ['paste', '+20 101 234 5678', '20101234567'],
    ])
    expect(f.measured['controlHeld']).toBe('01012345678')
  })

  test('PRB-31 a grouping comma read as a decimal mark is named in the observation, the fix and the brief, instead of the advice about invisible marks', { timeout: SLOW }, async () => {
    const f = await finding('HZP-INP-002', '#cash')
    expect(f.observed.en).toContain('grouping comma read as a decimal mark')
    expect(f.observed.ar).toContain('فاصلة الآلاف قُرئت علامة عشرية')
    for (const fix of [f.fix.en, f.brief.fix]) {
      expect(fix).toContain('grouping mark, not a decimal point')
      expect(fix).not.toContain('U+200E')
    }
    // Where the cause is another one, the fix stays the general one.
    const other = (await run('broken-shop')).findings.find((x) => x.id === 'HZP-INP-002' && x.locator.endsWith('#tax'))!
    expect(other.fix.en).toContain('U+200E')
    expect(other.observed.en).not.toContain('grouping comma')
  })

  test('PRB-32 a caret jump says which digits cause it: Arabic only here, both in a field that regroups', { timeout: SLOW }, async () => {
    const f = await finding('HZP-INP-006', '#off')
    expect(f.measured).toMatchObject({ arabicDigits: { result: 'jumped', got: '12350.54' }, latinDigits: { result: 'right', got: '123450.5' } })
    expect(f.observed.en).toContain('Only Arabic digits do this')
    expect(f.fix.en).toContain('converting the Arabic digits')
    const both = (await run('broken-shop')).findings.find((x) => x.id === 'HZP-INP-006')!
    expect(both.measured).toMatchObject({ arabicDigits: { result: 'jumped' }, latinDigits: { result: 'jumped' } })
    expect(both.observed.en).not.toContain('Only')
  })

  test('PRB-33 a field in a closed dialog is not opened and not tried in safe mode, and the report lists the field, the dialog and its button', { timeout: SLOW }, async () => {
    const r = await run('cashier')
    expect(r.pages.flatMap((p) => p.fields).map((f) => f.locator)).not.toContain('#second')
    const why = Object.fromEntries(r.skipped.map((s) => [s.what, s.why.en]))
    expect(Object.keys(why).sort()).toEqual(['closed-dialogs', 'hidden-fields', 'unopened'])
    expect(why['hidden-fields']).toContain('هاتف العميل')
    expect(why['closed-dialogs']).toContain('بيانات العميل')
    expect(why['unopened']).toContain('تعديل العميل')
    // Opened with --explore the dialog was seen, but its field was still not typed in.
    const wide = await probe(at('cashier'), { ...LIMIT, explore: true, only: ['REN', 'INP-004'], viewports: [{ width: 1000, height: 700 }] })
    expect(wide.skipped.map((s) => s.what)).toEqual(['hidden-fields'])
  })
})

describe('safety', () => {
  test('PRB-23 no write leaves the browser: POST, PUT, beacon, submit, script navigation and WebSocket are held and counted', { timeout: SLOW }, async () => {
    const before = server.writes.length
    const r = await probe(at('eager'), { ...LIMIT, explore: true, viewports: [{ width: 1000, height: 700 }] })
    expect(server.writes.length).toBe(before)
    expect(server.gets.filter((g) => /leave|clicked|pay|socket/.test(g))).toEqual([])
    expect(new Set(r.safety.blockedRequests.map((b) => b.method))).toEqual(new Set(['PUT', 'POST']))
    expect(r.safety.blockedSubmits).toBeGreaterThan(0)
    expect(r.safety.blockedNavigations.length).toBeGreaterThan(0)
    expect(r.safety.heldWebSockets).toBeGreaterThan(0)
    expect(formatText(r, { lang: 'en' })).toContain('Write requests stopped before leaving the browser')
  })

  test('PRB-24 with allowWrites the same page does reach the server: the block is what held it', { timeout: SLOW }, async () => {
    const before = server.writes.length
    const r = await probe(at('eager'), { ...LIMIT, allowWrites: true, only: ['INP'], viewports: [{ width: 1000, height: 700 }] })
    expect(server.writes.length).toBeGreaterThan(before)
    expect(r.safety.writesAllowed).toBe(true)
  })

  test('PRB-25 a quantity is tried with 1, 2, 3, 11 and 100, the field gets its value back, and data-probe-ignore is respected and reported', { timeout: SLOW }, async () => {
    const r = await probe(at('nouns'), { ...LIMIT, only: ['NUM-001'], viewports: [{ width: 1000, height: 700 }] })
    expect(r.findings.filter((f) => f.status === 'proven').map((f) => f.observed.en).join()).toMatch(/11 قطع.*100 قطع|100 قطع.*11 قطع/s)
    expect(r.findings.some((f) => f.excerpt.includes('منتج'))).toBe(false)
    expect(r.skipped.map((s) => s.what)).toContain('data-probe-ignore')
  })
})

describe('reports', () => {
  test('PRB-26 every finding carries evidence, a locator that resolves, both languages and a usable fix brief', { timeout: SLOW }, async () => {
    const r = await run('broken-shop')
    const json = JSON.parse(formatJson(r)) as { fixBriefs: { rule: string; verify: string; reproduce: string[]; locator: string }[]; findings: unknown[] }
    expect(json.fixBriefs).toHaveLength(r.findings.length)
    for (const [i, f] of r.findings.entries()) {
      expect(f.crops.length, f.id).toBeGreaterThan(0)
      expect(f.crops[0]!.png.subarray(1, 4).toString('latin1')).toBe('PNG')
      expect(f.locator).not.toBe('')
      expect(f.observed.ar).toMatch(/\p{Script=Arabic}/u)
      const brief = json.fixBriefs[i]!
      expect(brief.verify).toContain(`--only ${f.id}`)
      expect(brief.reproduce.length).toBeGreaterThan(0)
    }
    expect(formatText(r)).toContain('مُثبت')
  })

  test('PRB-27 the HTML report asks for nothing, runs nothing, and passes its own probe', { timeout: SLOW }, async () => {
    const html = formatHtml(await run('broken-shop'))
    expect(html).not.toMatch(/<script|(?:src|href)=["'](?!data:)/i)
    const own = await startFixtures({ '/report.html': html })
    try {
      const r = await probe(`${own.url}/report.html`, { ...LIMIT, viewports: [{ width: 1000, height: 800 }, { width: 390, height: 844 }] })
      expect(r.findings.filter((f) => f.status === 'proven').map((f) => `${f.id} ${f.locator}: ${f.observed.en}`)).toEqual([])
    } finally {
      await own.close()
    }
  })

  test('PRB-28 the command runs as a program: exit 1 and files on a broken page, 0 on a clean rule, 2 and 3 on wrong use', { timeout: SLOW }, async () => {
    const bin = fileURLToPath(new URL('../bin/hayzo-probe.mjs', import.meta.url))
    const dir = mkdtempSync(path.join(tmpdir(), 'hayzo-probe-'))
    let out = ''
    let err = ''
    const io = { stdout: (s: string) => void (out += s), stderr: (s: string) => void (err += s), isTTY: false, env: {} }
    try {
      expect(await main([at('broken-ltr'), '--html', `${dir}/r.html`, '--json', `${dir}/r.json`], io)).toBe(1)
      expect(readFileSync(`${dir}/r.html`, 'utf8')).toContain('data:image/png;base64,')
      expect(JSON.parse(readFileSync(`${dir}/r.json`, 'utf8'))).toHaveProperty('summary.proven', 5)
      expect(out).toContain('HZP-DOC-001')
      expect(await main([at('broken-ltr'), '--only', 'KBD', '--lang', 'en'], io)).toBe(0)
      expect(await main(['ftp://x', '--lang', 'en'], io)).toBe(2)
      expect(await main([at('broken-ltr'), '--only', 'NOPE'], io)).toBe(2)
      expect(await main(['http://127.0.0.1:1/', '--lang', 'en'], io)).toBe(3)
      expect(err).toContain('HZP-E002')
      expect(err).toContain('HZP-E005')
      const child = spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' })
      expect(child.status).toBe(0)
      expect(child.stdout).toContain('hayzo-probe <url>')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
