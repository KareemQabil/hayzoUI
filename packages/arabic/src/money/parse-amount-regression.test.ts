/**
 * Regression tests for the stack overflow in parseAmount (packages/arabic/src/amount.ts) on input that has both a
 * decimal mark and an ambiguous comma. Corpus fixture AM-044 (`data/fixtures/amounts.json`): "1.234,56" must be
 * `invalid / ambiguous-comma` with no suggestions.
 *
 * They live here, not in ../arabic.test.ts, because that file is shared by several modules being edited at the
 * same time; the function under test is the existing flat export.
 */
import { describe, expect, test } from 'vitest'
import { parseAmount } from '../amount'

// Small deterministic PRNG (mulberry32) — seed recorded in the test name.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('parseAmount: decimal mark together with a comma (AM-044)', () => {
  test('MNY-01 "1.234,56" is invalid / ambiguous-comma with no suggestions and does not throw (corpus AM-044)', () => {
    const r = parseAmount('1.234,56', { currency: 'EGP' })
    expect(r.status).toBe('invalid')
    expect(r.error).toEqual({ code: 'ambiguous-comma', char: ',' })
    expect(r.suggestions).toEqual([])
    expect(r.minor).toBeNull()
    expect(r.canonical).toBeNull()
  })

  test('MNY-02 every input the audit listed as overflowing returns ambiguous-comma without a suggestion', () => {
    for (const text of ['1.2,3', '0.5,5', '12.5,', '١٫٢٣٤،٥٦', '۱٫۲۳۴،۵۶', '-1.234,56', '1.234,567,8']) {
      const r = parseAmount(text, { currency: 'EGP', allowNegative: true })
      expect(r.status, text).toBe('invalid')
      expect(r.error?.code, text).toBe('ambiguous-comma')
      expect(r.suggestions, text).toEqual([])
    }
  })

  test('MNY-03 a comma on the integer side of a decimal mark can only group, so the amount is read', () => {
    for (const text of ['1,234.56', '١،٢٣٤٫٥٦', '۱,۲۳۴٫۵۶']) {
      const r = parseAmount(text, { currency: 'EGP' })
      expect(r, text).toMatchObject({ status: 'valid', minor: 123456, canonical: '1234.56', error: null, suggestions: [] })
      expect(r.steps, text).toContainEqual({ kind: 'grouping', count: 1 })
    }
  })

  test('MNY-04 one comma on its own is still a question with its readings on offer (corpus AM-041, AM-042, AM-045)', () => {
    expect(parseAmount('1,234,567', { currency: 'EGP' })).toMatchObject({ status: 'valid', canonical: '1234567.00' }) // ADR 0011
    expect(parseAmount('12,5', { currency: 'EGP' }).suggestions).toEqual([{ kind: 'comma-as-decimal', minor: 1250, canonical: '12.50' }])
    // EGP has two minor digits, so "1.234" is not a reading of "1,234"; only the grouping reading is left.
    expect(parseAmount('1,234', { currency: 'EGP' }).suggestions).toEqual([{ kind: 'comma-as-grouping', minor: 123400, canonical: '1234.00' }])
    expect(parseAmount('1,234', { currency: 'KWD' }).suggestions).toEqual([
      { kind: 'comma-as-decimal', minor: 1234, canonical: '1.234' },
      { kind: 'comma-as-grouping', minor: 1234000, canonical: '1234.000' },
    ])
  })

  test('MNY-05 seed 20261223, 2000 strings of digits, marks and commas: parseAmount never throws and accepts a comma only when it cannot be the decimal mark', () => {
    const r = rng(20261223)
    let accepted = 0
    const alphabet = ['0', '1', '2', '5', '9', '.', ',', '\u066b', '\u060c', '\u066c', ' ', '-', '٣', '۴']
    for (let i = 0; i < 2000; i++) {
      const length = 1 + Math.floor(r() * 9)
      let text = ''
      for (let k = 0; k < length; k++) text += alphabet[Math.floor(r() * alphabet.length)]
      const result = parseAmount(text, { currency: i % 2 ? 'EGP' : 'KWD', allowNegative: true })
      if (/[,\u060c]/.test(text) && result.status !== 'empty') {
        // Written without the parser's own rule: split at the decimal mark, then count and measure the groups.
        const [integer = '', ...fraction] = text.trim().replace(/^-/, '').trim().split(/[.\u066b]/)
        const groups = integer.split(/[,\u060c]/)
        const onlyGroups = groups.length > 1 && groups.every((g, k) => /^[0-9٣۴]+$/.test(g) && (k === 0 ? g.length <= 3 : g.length === 3))
        const canOnlyGroup = onlyGroups && fraction.length <= 1 && (fraction.length === 1 || groups.length > 2)
        if (!canOnlyGroup) expect(result.status, JSON.stringify(text)).toBe('invalid')
        if (result.status === 'valid') accepted++
      }
      for (const s of result.suggestions) {
        expect(Number.isSafeInteger(s.minor), JSON.stringify(text)).toBe(true)
        expect(s.canonical, JSON.stringify(text)).toMatch(/^-?\d+(\.\d+)?$/)
      }
    }
    expect(accepted).toBeGreaterThan(0)
  })
})
