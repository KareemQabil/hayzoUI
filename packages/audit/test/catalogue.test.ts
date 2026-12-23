import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import { expandRuleSelector, renderRulesMarkdown, RULES } from '../src/index.ts'
import { auditMemory, PACKAGE_DIR } from './helpers.ts'

describe('rule catalogue and documentation', () => {
  test('AUD-63 every rule has a stable id, both languages, a two-sentence reason, a fix and an example', () => {
    const seen = new Set<string>()
    for (const r of RULES) {
      expect(r.id).toMatch(/^HZ-(CSS|TW|STY|NUM|FMT|DATE|TXT|DIR|ICO|SRC)-\d{3}$/)
      expect(seen.has(r.id), r.id).toBe(false)
      seen.add(r.id)
      expect(r.area).toBe(r.id.split('-')[1])
      for (const lang of ['ar', 'en'] as const) {
        expect(r.title[lang].length, r.id).toBeGreaterThan(8)
        expect(r.title[lang]).not.toContain('\n')
        expect(r.fix[lang].length, r.id).toBeGreaterThan(8)
        // Two sentences: split on a full stop followed by a space (dots inside code such as p.x do not count).
        const sentences = r.reason[lang].split(/[.؟?]\s+(?=[^\s])/).filter((s) => s.trim() !== '')
        expect(sentences.length, `${r.id} ${lang}: ${r.reason[lang]}`).toBe(2)
      }
      expect(/[\u0621-\u064A]/.test(r.title.ar), r.id).toBe(true)
      expect(/[\u0621-\u064A]/.test(r.title.en), r.id).toBe(false)
      expect(r.example.bad).not.toBe(r.example.good)
      // No literal bidi controls in the catalogue itself.
      expect(JSON.stringify(r)).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/)
    }
    expect(RULES.filter((r) => r.fixable).map((r) => r.id)).toEqual(['HZ-CSS-001', 'HZ-CSS-002', 'HZ-CSS-004', 'HZ-CSS-005', 'HZ-CSS-006', 'HZ-CSS-007'])
    // Honest confidence: most rules cannot be proven statically.
    const byConfidence = { certain: 0, likely: 0, review: 0 }
    for (const r of RULES) byConfidence[r.confidence]++
    expect(byConfidence).toEqual({ certain: 15, likely: 14, review: 22 })
    expect(expandRuleSelector('css')).toHaveLength(17)
    expect(expandRuleSelector('HZ-TW')).toHaveLength(11)
    expect(expandRuleSelector('hz-src-001')).toEqual(['HZ-SRC-001'])
    expect(expandRuleSelector('nothing')).toEqual([])
  })

  test('AUD-64 the "bad" example of each rule triggers that rule, and the "good" example does not', () => {
    const fileFor = (id: string, code: string): string => {
      if (id.startsWith('HZ-CSS')) return 'example.css'
      if (/^<html/.test(code)) return 'example.html'
      return 'example.tsx'
    }
    // Rules whose example cannot stand alone as a file: the reason is stated per rule.
    const skipBad = new Set([
      'HZ-SRC-001', // the example shows the control as visible text on purpose
    ])
    const skipGood = new Set<string>()
    // An icon is only known through its import.
    const preamble: Record<string, string> = { 'HZ-ICO-001': "import { ChevronRight } from 'lucide-react'\n" }
    for (const r of RULES) {
      if (!skipBad.has(r.id)) {
        const bad = auditMemory({ [fileFor(r.id, r.example.bad)]: (preamble[r.id] ?? '') + r.example.bad + '\n' })
        expect(bad.findings.map((f) => f.ruleId), `${r.id} bad example`).toContain(r.id)
      }
      if (!skipGood.has(r.id)) {
        const good = auditMemory({ [fileFor(r.id, r.example.good)]: (preamble[r.id] ?? '') + r.example.good + '\n' })
        expect(good.findings.map((f) => f.ruleId), `${r.id} good example: ${r.example.good}`).not.toContain(r.id)
      }
    }
  })

  test('AUD-65 the README rule reference is generated from the catalogue and names every rule; no promise of correctness', () => {
    const readme = fs.readFileSync(path.join(PACKAGE_DIR, 'README.md'), 'utf8')
    const start = readme.indexOf('<!-- rules:start')
    const end = readme.indexOf('<!-- rules:end -->')
    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    const body = readme.slice(readme.indexOf('-->', start) + 3, end).trim()
    expect(body).toBe(renderRulesMarkdown('ar').trim())
    for (const r of RULES) expect(readme, r.id).toContain('`' + r.id + '`')
    expect(readme).toContain('تقرير نظيف لا يعني تجربة عربية صحيحة')
    expect(readme).toContain('unit-verified only')
    // The first code blocks are the smallest usage: the command, then the library call that AUD-01 runs.
    expect(readme.indexOf('npx @hayzo/audit')).toBeLessThan(readme.indexOf("const { findings, summary } = audit('.')"))
    expect(readme).toContain("const { findings, summary } = audit('.')")
    // No hidden direction characters in the document.
    expect(readme).not.toMatch(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/)
  })
})
