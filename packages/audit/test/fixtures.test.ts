import { describe, expect, test } from 'vitest'
import { audit, RULES } from '../src/index.ts'
import { auditFixture, auditMemory, expected, fixture, listing, locations } from './helpers.ts'

const PROJECTS = ['shadcn-tailwind', 'antd-admin', 'mui-form', 'plain-css-site', 'next-layout', 'vue-svelte'] as const

describe('fixture projects', () => {
  test('AUD-01 the README snippet audit(\'.\') runs with zero configuration and returns findings and a summary', () => {
    const cwd = process.cwd()
    process.chdir(fixture('plain-css-site'))
    try {
      // ── README snippet ──
      const { findings, summary } = audit('.')
      // ────────────────────
      expect(findings.length).toBeGreaterThan(0)
      expect(summary.total).toBe(findings.length)
      expect(findings[0]).toMatchObject({ file: 'css/site.css', ruleId: 'HZ-CSS-016', line: 3 })
    } finally {
      process.chdir(cwd)
    }
  })

  test('AUD-03 shadcn-style Tailwind app: findings equal the hand-reviewed list', () => {
    const r = auditFixture('shadcn-tailwind')
    expect(r.js.mode).toBe('typescript-ast')
    expect(r.tailwindMajor).toBe(3)
    expect(listing(r.findings)).toEqual(expected('shadcn-tailwind'))
  })

  test('AUD-04 Ant Design admin page: findings equal the hand-reviewed list', () => {
    expect(listing(auditFixture('antd-admin').findings)).toEqual(expected('antd-admin'))
  })

  test('AUD-05 MUI form with emotion styled template: findings equal the hand-reviewed list', () => {
    expect(listing(auditFixture('mui-form').findings)).toEqual(expected('mui-form'))
  })

  test('AUD-06 plain CSS site (HTML, CSS, DOM script): findings equal the hand-reviewed list', () => {
    expect(listing(auditFixture('plain-css-site').findings)).toEqual(expected('plain-css-site'))
  })

  test('AUD-07 Next.js layout: <html lang="ar"> without dir is an error and Tailwind 4 space-x is not reported', () => {
    const r = auditFixture('next-layout')
    expect(listing(r.findings)).toEqual(expected('next-layout'))
    expect(r.tailwindMajor).toBe(4)
    expect(r.findings.find((f) => f.ruleId === 'HZ-DIR-003')).toMatchObject({ severity: 'error', file: 'app/layout.tsx' })
    expect(r.findings.some((f) => f.ruleId === 'HZ-TW-008')).toBe(false)
  })

  test('AUD-08 Vue and Svelte single-file components: template, script and style blocks are all analysed', () => {
    expect(listing(auditFixture('vue-svelte').findings)).toEqual(expected('vue-svelte'))
  })

  test('AUD-09 already-logical code produces no findings in either JavaScript mode', () => {
    for (const jsMode of ['ast', 'regex'] as const) {
      const r = auditFixture('logical-clean', { jsMode })
      expect(listing(r.findings)).toEqual([])
      expect(r.summary.filesScanned).toBe(3)
      expect(r.summary.heuristicScore).toBe(100)
    }
  })

  test('AUD-10 the regex fallback reports the same rules at the same positions as the AST mode on every fixture', () => {
    for (const name of PROJECTS) {
      const ast = auditFixture(name, { jsMode: 'ast' })
      const regex = auditFixture(name, { jsMode: 'regex' })
      expect(regex.js).toEqual({ mode: 'regex-fallback', typescriptVersion: null, resolvedFrom: null })
      expect(locations(regex.findings), name).toEqual(locations(ast.findings))
    }
  })

  test('AUD-11 every rule in the catalogue is exercised by a fixture or a targeted case', () => {
    const seen = new Set<string>()
    for (const name of PROJECTS) for (const f of auditFixture(name).findings) seen.add(f.ruleId)
    // The two rules the fixture projects do not contain:
    const extra = auditMemory({
      'a.tsx': 'export const A = () => <img className="float-left clear-right" />\n',
      'b.ts': `export const label = 'user \u202E txt.exe'\n`,
    })
    for (const f of extra.findings) seen.add(f.ruleId)
    expect(extra.findings.map((f) => f.ruleId).sort()).toEqual(['HZ-SRC-001', 'HZ-TW-007', 'HZ-TW-007'])
    expect(RULES.map((r) => r.id).filter((id) => !seen.has(id))).toEqual([])
    expect(RULES.length).toBe(51)
  })
})
