import { describe, expect, test } from 'vitest'
import { parseAmount } from './amount'
import { isCommaGrouping } from './comma'
import { parseNumber } from './number'

/** mulberry32 */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('the comma that cannot be a decimal mark (ADR 0011)', () => {
  test('COMMA-01 a spreadsheet amount is read, in every digit system and with either comma', () => {
    for (const text of ['1,250.50', '1,250٫50', '١,٢٥٠٫٥٠', '۱،۲۵۰٫۵۰', ' 1,250.50 ']) {
      expect(parseNumber(text).canonical, text).toBe('1250.50')
      expect(parseAmount(text, { currency: 'EGP' }).minor, text).toBe(125050)
    }
    expect(parseNumber('1,234,567').canonical).toBe('1234567')
    expect(parseNumber('-1,234,567.8').canonical).toBe('-1234567.8')
    expect(parseAmount('1,234,567', { currency: 'SAR' }).minor).toBe(123456700)
  })

  test('COMMA-02 typing «1,250.50» one key at a time never reports a wrong amount on the way', () => {
    const read = (text: string) => parseAmount(text, { currency: 'EGP' }).canonical
    expect(['1', '1,', '1,2', '1,25', '1,250', '1,250.', '1,250.5', '1,250.50'].map(read)).toEqual(['1.00', null, null, null, null, '1250.00', '1250.50', '1250.50'])
  })

  test('COMMA-03 every other comma is still a question: one alone, groups that are not three digits, the European form', () => {
    for (const text of ['1,250', '1,25', '1234,50', '12,34,567', '1,2345.50', '1234,567.8', '1.250,50', '1.234.567,8', ',250.5', '1,,250.5', '1,250,', '1 250,500.5']) {
      expect(parseNumber(text).error?.code, text).toBe('ambiguous-comma')
      expect(parseNumber(text).value, text).toBeNull()
      expect(parseAmount(text, { currency: 'EGP' }).minor, text).toBeNull()
    }
  })

  test('COMMA-04 once the comma is settled the other limits speak for themselves', () => {
    expect(parseAmount('1,250.505', { currency: 'EGP' }).error).toEqual({ code: 'too-many-fraction-digits', minorDigits: 2 })
    expect(parseAmount('1,250.505', { currency: 'KWD' }).minor).toBe(1250505)
    expect(parseAmount('1,250.50', { currency: 'EGP', max: 100000 }).error?.code).toBe('above-max')
    expect(parseAmount('-1,250.50', { currency: 'EGP' }).error?.code).toBe('negative-not-allowed')
    expect(parseNumber('1,250.50', { decimalSeparator: ',' }).error?.code).toBe('invalid-grouping')
  })

  test('COMMA-05 seed 20261224: 1000 random values written with commas are read exactly when the comma has one reading', () => {
    const r = rng(20261224)
    for (let i = 0; i < 1000; i++) {
      const integer = String(Math.floor(r() * 10 ** (1 + Math.floor(r() * 9))))
      const fraction = r() < 0.5 ? '' : `.${Math.floor(r() * 90 + 10)}`
      let grouped = ''
      for (let k = 0; k < integer.length; k++) grouped += (k > 0 && (integer.length - k) % 3 === 0 ? ',' : '') + integer.charAt(k)
      const commas = grouped.split(',').length - 1
      const oneReading = commas > 1 || (commas === 1 && fraction !== '')
      expect(isCommaGrouping(grouped + fraction), grouped + fraction).toBe(oneReading)
      expect(parseNumber(grouped + fraction).canonical, grouped + fraction).toBe(oneReading || commas === 0 ? integer + fraction : null)
    }
  })
})
