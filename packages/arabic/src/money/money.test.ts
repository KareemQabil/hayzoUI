/**
 * @hayzo/arabic/money — the currency table and exact arithmetic.
 * Property tests use a fixed seed (mulberry32), stated in the title.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, expectTypeOf, test } from 'vitest'
import { CURRENCIES } from '../amount'
import {
  CURRENCY_CODES,
  CURRENCY_TABLE,
  MoneyError,
  ROUNDING_MODES,
  abs,
  add,
  allocate,
  applyDiscount,
  compare,
  equals,
  getCurrency,
  isKnownCurrency,
  isNegative,
  isZero,
  money,
  multiplyByRatio,
  negate,
  percent,
  percentOf,
  plainArabicSymbol,
  requireCurrency,
  splitTax,
  subtract,
  sum,
  type Money,
  type MoneyErrorCode,
  type RoundingMode,
} from './index'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, max: number) => Math.floor(r() * max)

/** Runs fn and returns the MoneyError it throws; fails when it does not throw one. */
function thrown(fn: () => unknown): MoneyError {
  try {
    fn()
  } catch (error) {
    if (error instanceof MoneyError) return error
    throw error
  }
  throw new Error('expected a MoneyError')
}
const code = (fn: () => unknown): MoneyErrorCode => thrown(fn).code

describe('currency table (generated from the corpus)', () => {
  test('MNY-10 the table has the 25 currencies of the corpus, keyed by their own code, with ISO minor digits 0, 2 or 3', () => {
    expect(CURRENCY_CODES).toHaveLength(25)
    expect([...CURRENCY_CODES].sort()).toEqual(Object.keys(CURRENCY_TABLE).sort())
    for (const c of CURRENCY_CODES) {
      const record = CURRENCY_TABLE[c]
      expect(record.code).toBe(c)
      expect([0, 2, 3]).toContain(record.minorDigits)
      expect(record.numeric).toMatch(/^\d{3}$/)
      expect(record.name.ar.length).toBeGreaterThan(0)
      expect(record.name.en.length).toBeGreaterThan(0)
      expect(record.symbol.ar.length).toBeGreaterThan(0)
      expect(['verified', 'needs-review']).toContain(record.confidence)
    }
    expect(CURRENCY_TABLE.EGP.minorDigits).toBe(2)
    expect(CURRENCY_TABLE.SAR.minorDigits).toBe(2)
    expect(CURRENCY_TABLE.KWD.minorDigits).toBe(3)
    expect(CURRENCY_TABLE.DJF.minorDigits).toBe(0)
  })

  test('MNY-11 corpus confidence is carried: every subunit is needs-review, and only DJF and KMF are verified records', () => {
    const verified = CURRENCY_CODES.filter((c) => CURRENCY_TABLE[c].confidence === 'verified')
    expect(verified).toEqual(['DJF', 'KMF'])
    for (const c of CURRENCY_CODES) {
      const { subunit } = CURRENCY_TABLE[c]
      if (subunit === null) continue
      expect(subunit.confidence, c).toBe('needs-review')
      expect(subunit.countFormsConfidence, c).toBe('needs-review')
    }
    expect(CURRENCY_TABLE.DJF.subunit).toBeNull()
    expect(CURRENCY_TABLE.MRU.subunit?.isMinorUnit).toBe(false)
    expect(CURRENCY_TABLE.EGP.subunit?.isMinorUnit).toBe(true)
  })

  test('MNY-12 Arabic count forms exist only where CLDR states all six categories (seven currencies; SAR is not one)', () => {
    const withForms = CURRENCY_CODES.filter((c) => CURRENCY_TABLE[c].countForms.ar !== null)
    expect(withForms).toEqual(['DZD', 'EGP', 'LBP', 'LYD', 'MAD', 'SDG', 'TND'])
    expect(CURRENCY_TABLE.SAR.countForms.ar).toBeNull()
    expect(CURRENCY_TABLE.EGP.countForms.ar).toEqual({
      zero: 'جنيه مصري', one: 'جنيه مصري', two: 'جنيهان مصريان', few: 'جنيهات مصرية', many: 'جنيهًا مصريًا', other: 'جنيه مصري',
    })
  })

  test('MNY-13 ISO minor digits differ from the digits CLDR displays for exactly IQD, LBP, SOS, SYP and YER', () => {
    const differ = CURRENCY_CODES.filter((c) => CURRENCY_TABLE[c].minorDigits !== CURRENCY_TABLE[c].cldrDigits)
    expect(differ).toEqual(['IQD', 'LBP', 'SOS', 'SYP', 'YER'])
  })

  test('MNY-14 the three hand-written currencies of the amount API agree with the table on minor digits and subunit name', () => {
    for (const c of ['EGP', 'SAR', 'KWD'] as const) {
      expect(CURRENCIES[c].minorDigits, c).toBe(CURRENCY_TABLE[c].minorDigits)
      expect(CURRENCIES[c].minorNameAr, c).toBe(CURRENCY_TABLE[c].subunit?.name.ar)
    }
  })

  test('MNY-15 their two known differences are exactly: symbol without the final dot and U+200F, and a definite name', () => {
    for (const c of ['EGP', 'SAR', 'KWD'] as const) {
      const record = CURRENCY_TABLE[c]
      expect(record.symbol.ar, c).toBe(`${CURRENCIES[c].symbolAr}.\u200f`)
      expect(plainArabicSymbol(record.symbol.ar), c).toBe(CURRENCIES[c].symbolAr)
      const definite = record.name.ar.split(' ').map((word) => `ال${word}`).join(' ')
      expect(CURRENCIES[c].nameAr, c).toBe(definite)
    }
    expect(plainArabicSymbol('US$')).toBe('US$')
    expect(plainArabicSymbol(CURRENCY_TABLE.MRU.symbol.ar)).toBe('أ.م')
  })

  test('MNY-16 the generated file contains no invisible or bidi control character and names its generator and corpus commit', () => {
    const source = readFileSync(new URL('../generated/currencies.ts', import.meta.url), 'utf8')
    expect(source).toContain('knowledge/compile/currencies.mjs')
    expect(source).toContain('hayzo-kb @ b833d48')
    expect(source).not.toMatch(/[\u00a0\u061c\u200b-\u200f\u202a-\u202f\u2066-\u2069]/)
  })

  test('MNY-17 an unknown code is reported, never guessed: getCurrency is null and requireCurrency throws unknown-currency', () => {
    expect(getCurrency('TRY')).toBeNull()
    expect(isKnownCurrency('TRY')).toBe(false)
    expect(isKnownCurrency('toString')).toBe(false)
    expect(getCurrency('EGP')?.name.en).toBe('Egyptian Pound')
    const error = thrown(() => requireCurrency('TRY'))
    expect(error.code).toBe('unknown-currency')
    expect(error.message).toContain('EGP')
    expect(error.ar.message).toMatch(/[\u0621-\u064a]/)
  })
})

describe('Money values', () => {
  test('MNY-20 money() keeps the kind of its minor units and rejects floats, NaN, unsafe integers and malformed codes', () => {
    expect(money(1050, 'EGP')).toEqual({ minor: 1050, currency: 'EGP' })
    expect(money(10n ** 20n, 'SAR')).toEqual({ minor: 10n ** 20n, currency: 'SAR' })
    expect(money(-5, 'TRY')).toEqual({ minor: -5, currency: 'TRY' })
    expect(code(() => money(10.5, 'EGP'))).toBe('invalid-minor')
    expect(code(() => money(Number.NaN, 'EGP'))).toBe('invalid-minor')
    expect(code(() => money(2 ** 53, 'EGP'))).toBe('invalid-minor')
    expect(code(() => money('10' as unknown as number, 'EGP'))).toBe('invalid-minor')
    expect(code(() => money(1, 'egp'))).toBe('invalid-currency')
    expect(code(() => money(1, 'ج.م'))).toBe('invalid-currency')
    expect(code(() => add(null as unknown as Money, money(1, 'EGP')))).toBe('invalid-money')
    expect(code(() => add({ minor: 1.5, currency: 'EGP' }, money(1, 'EGP')))).toBe('invalid-minor')
  })

  test('MNY-21 every error carries a code, what is wrong and the fix, in English and in Arabic', () => {
    const error = thrown(() => money(10.5, 'EGP'))
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('MoneyError')
    expect(error.message).toContain('invalid-minor')
    expect(error.message).toContain(error.fix)
    expect(error.fix).toContain('parseMoney')
    expect(error.en.message).toContain('10.5')
    expect(error.ar.message).toMatch(/[\u0621-\u064a]/)
    expect(error.ar.fix).toMatch(/[\u0621-\u064a]/)
  })

  test('MNY-22 add and subtract are exact and refuse two currencies', () => {
    expect(add(money(1050, 'EGP'), money(250, 'EGP'))).toEqual(money(1300, 'EGP'))
    expect(subtract(money(1050, 'EGP'), money(2050, 'EGP'))).toEqual(money(-1000, 'EGP'))
    // 0.1 + 0.2 in floats is 0.30000000000000004; in minor units it is 30.
    expect(add(money(10, 'EGP'), money(20, 'EGP')).minor).toBe(30)
    expect(code(() => add(money(1, 'EGP'), money(1, 'SAR')))).toBe('currency-mismatch')
    expect(code(() => subtract(money(1, 'EGP'), money(1, 'SAR')))).toBe('currency-mismatch')
    expect(thrown(() => add(money(1, 'EGP'), money(1, 'SAR'))).message).toContain('EGP')
  })

  test('MNY-23 number in, number out; a bigint operand makes the result a bigint (checked at run time and in the types)', () => {
    const n = add(money(1, 'EGP'), money(2, 'EGP'))
    const b = add(money(1n, 'EGP'), money(2, 'EGP'))
    const literal = add({ minor: 1, currency: 'EGP' }, { minor: 2, currency: 'EGP' })
    expect(typeof n.minor).toBe('number')
    expect(typeof b.minor).toBe('bigint')
    expect(b.minor).toBe(3n)
    expectTypeOf(n.minor).toEqualTypeOf<number>()
    expectTypeOf(b.minor).toEqualTypeOf<bigint>()
    expectTypeOf(literal.minor).toEqualTypeOf<number>()
    expectTypeOf(money(5, 'EGP').minor).toEqualTypeOf<number>()
    expectTypeOf(money(5n, 'EGP').minor).toEqualTypeOf<bigint>()
    expectTypeOf(allocate(money(5n, 'EGP'), [1, 1])).toEqualTypeOf<Money<bigint>[]>()
    expectTypeOf(sum([money(1, 'EGP'), money(2, 'EGP')]).minor).toEqualTypeOf<number>()
    expectTypeOf(sum([money(1n, 'EGP'), money(2n, 'EGP')]).minor).toEqualTypeOf<bigint>()
    expectTypeOf(sum([money(1n, 'EGP'), money(2, 'EGP')]).minor).toEqualTypeOf<number | bigint>()
    expectTypeOf(splitTax(money(5, 'EGP'), 14).tax.minor).toEqualTypeOf<number>()
  })

  test('MNY-24 beyond 2^53: bigint sums stay exact, and number operands throw unsafe-result instead of losing a unit', () => {
    const big = 2n ** 60n
    expect(add(money(big, 'EGP'), money(1n, 'EGP')).minor).toBe(big + 1n)
    expect(sum([money(big, 'EGP'), money(big, 'EGP'), money(1, 'EGP')]).minor).toBe(2n * big + 1n)
    expect(multiplyByRatio(money(big, 'EGP'), 3, 1, 'down').minor).toBe(3n * big)
    const max = Number.MAX_SAFE_INTEGER
    const error = thrown(() => add(money(max, 'EGP'), money(1, 'EGP')))
    expect(error.code).toBe('unsafe-result')
    expect(error.fix).toContain('BigInt')
    expect(code(() => sum([money(max, 'EGP'), money(max, 'EGP')]))).toBe('unsafe-result')
    expect(code(() => multiplyByRatio(money(max, 'EGP'), 2, 1, 'down'))).toBe('unsafe-result')
    // The intermediate product may exceed 2^53 as long as the result fits.
    expect(multiplyByRatio(money(max, 'EGP'), 1_000_000, 1_000_000, 'half-even').minor).toBe(max)
  })

  test('MNY-25 sum adds a list, needs a currency for an empty list, and refuses a mixed list', () => {
    expect(sum([money(100, 'EGP'), money(250, 'EGP'), money(-50, 'EGP')])).toEqual(money(300, 'EGP'))
    expect(sum([], 'SAR')).toEqual(money(0, 'SAR'))
    expect(code(() => sum([]))).toBe('empty-sum')
    expect(code(() => sum([money(1, 'EGP'), money(1, 'SAR')]))).toBe('currency-mismatch')
    expect(code(() => sum([money(1, 'EGP')], 'SAR'))).toBe('currency-mismatch')
  })

  test('MNY-26 compare, equals, isZero, isNegative, negate and abs', () => {
    expect(compare(money(1, 'EGP'), money(2, 'EGP'))).toBe(-1)
    expect(compare(money(2, 'EGP'), money(2n, 'EGP'))).toBe(0)
    expect(compare(money(3n, 'EGP'), money(2, 'EGP'))).toBe(1)
    expect(code(() => compare(money(1, 'EGP'), money(1, 'SAR')))).toBe('currency-mismatch')
    expect(equals(money(2, 'EGP'), money(2n, 'EGP'))).toBe(true)
    expect(equals(money(2, 'EGP'), money(2, 'SAR'))).toBe(false)
    expect(isZero(money(0, 'EGP'))).toBe(true)
    expect(isZero(money(0n, 'EGP'))).toBe(true)
    expect(isZero(money(1, 'EGP'))).toBe(false)
    expect(isNegative(money(-1, 'EGP'))).toBe(true)
    expect(isNegative(money(0, 'EGP'))).toBe(false)
    expect(negate(money(5, 'EGP'))).toEqual(money(-5, 'EGP'))
    expect(negate(money(0, 'EGP')).minor).toBe(0)
    expect(Object.is(negate(money(0, 'EGP')).minor, -0)).toBe(false)
    expect(abs(money(-5n, 'EGP'))).toEqual(money(5n, 'EGP'))
  })
})

describe('rounding', () => {
  const half = (minor: number, mode: RoundingMode) => multiplyByRatio(money(minor, 'EGP'), 1, 2, mode).minor
  const third = (minor: number, mode: RoundingMode) => multiplyByRatio(money(minor, 'EGP'), 1, 3, mode).minor

  test('MNY-30 the four modes on ties, below and above the tie, for both signs', () => {
    // value          half-even  half-up  down  up
    const table: [() => (mode: RoundingMode) => number, number, number, number, number][] = [
      [() => (m) => half(5, m), 2, 3, 2, 3], //  2.5
      [() => (m) => half(7, m), 4, 4, 3, 4], //  3.5
      [() => (m) => half(-5, m), -2, -3, -2, -3], // −2.5
      [() => (m) => half(-7, m), -4, -4, -3, -4], // −3.5
      [() => (m) => third(1, m), 0, 0, 0, 1], //  0.33…
      [() => (m) => third(2, m), 1, 1, 0, 1], //  0.66…
      [() => (m) => third(-1, m), 0, 0, 0, -1], // −0.33…
      [() => (m) => third(-2, m), -1, -1, 0, -1], // −0.66…
      [() => (m) => half(6, m), 3, 3, 3, 3], //  3 exactly: no rounding in any mode
    ]
    for (const [make, halfEven, halfUp, down, up] of table) {
      const run = make()
      expect([run('half-even'), run('half-up'), run('down'), run('up')].map((v) => v + 0)).toEqual([halfEven, halfUp, down, up])
    }
    expect(ROUNDING_MODES).toEqual(['half-even', 'half-up', 'down', 'up'])
  })

  test('MNY-31 multiplyByRatio has no default mode, rejects a zero denominator and non-integers, and normalizes a negative denominator', () => {
    const m = money(1000, 'EGP')
    expect(code(() => (multiplyByRatio as (...args: unknown[]) => unknown)(m, 1, 3))).toBe('invalid-rounding')
    expect(code(() => multiplyByRatio(m, 1, 3, 'nearest' as RoundingMode))).toBe('invalid-rounding')
    expect(code(() => multiplyByRatio(m, 1, 0, 'down'))).toBe('invalid-ratio')
    expect(code(() => multiplyByRatio(m, 0.5, 1, 'down'))).toBe('invalid-ratio')
    expect(code(() => multiplyByRatio(m, 1, 1.5, 'down'))).toBe('invalid-ratio')
    expect(multiplyByRatio(m, 1, -3, 'down').minor).toBe(-333)
    expect(multiplyByRatio(m, -1, -3, 'up').minor).toBe(334)
    expect(multiplyByRatio(m, 3n, 4n, 'half-even')).toEqual(money(750, 'EGP'))
  })

  test('MNY-32 seed 20261224, 3000 cases: multiplyByRatio equals a naive integer model and stays within its mode bounds', () => {
    const r = rng(20261224)
    for (let i = 0; i < 3000; i++) {
      const a = int(r, 2_000_001) - 1_000_000
      const n = int(r, 2001) - 1000
      const d = (int(r, 1000) + 1) * (r() < 0.2 ? -1 : 1)
      for (const mode of ROUNDING_MODES) {
        const got = multiplyByRatio(money(a, 'EGP'), n, d, mode).minor
        // Naive model in plain numbers: the product is below 2^53, so it is exact.
        const product = a * n * Math.sign(d)
        const divisor = Math.abs(d)
        const magnitude = Math.abs(product)
        const floor = Math.floor(magnitude / divisor)
        const rest = magnitude - floor * divisor
        let expected = floor
        if (rest !== 0) {
          if (mode === 'up') expected = floor + 1
          else if (mode === 'half-up') expected = rest * 2 >= divisor ? floor + 1 : floor
          else if (mode === 'half-even') expected = rest * 2 > divisor || (rest * 2 === divisor && floor % 2 === 1) ? floor + 1 : floor
        }
        expected = product < 0 ? -expected : expected
        expect(got + 0, `${a}*${n}/${d} ${mode}`).toBe(expected + 0)
        // Bound: the result is never a whole unit or more away from the exact value.
        expect(Math.abs(got * divisor - product)).toBeLessThan(divisor)
      }
    }
  })
})

describe('allocate (largest remainder)', () => {
  const minors = (parts: Money[]) => parts.map((p) => p.minor)

  test('MNY-35 worked examples: the leftover unit goes to the largest remainder, ties to the earlier part', () => {
    expect(minors(allocate(money(100, 'EGP'), [1, 1, 1]))).toEqual([34, 33, 33])
    expect(minors(allocate(money(10, 'EGP'), [70, 30]))).toEqual([7, 3])
    expect(minors(allocate(money(5, 'EGP'), [3, 7]))).toEqual([2, 3]) // exact shares 1.5 and 3.5: equal remainders, first wins
    expect(minors(allocate(money(100, 'EGP'), [1, 2]))).toEqual([33, 67]) // 33.33 and 66.67
    expect(minors(allocate(money(1, 'EGP'), [1, 1, 1, 1]))).toEqual([1, 0, 0, 0])
    expect(minors(allocate(money(0, 'EGP'), [1, 2]))).toEqual([0, 0])
    expect(minors(allocate(money(100, 'EGP'), [0, 1, 0]))).toEqual([0, 100, 0])
    expect(minors(allocate(money(-100, 'EGP'), [1, 1, 1]))).toEqual([-34, -33, -33])
    expect(minors(allocate(money(100n, 'EGP'), [1n, 1, 1]))).toEqual([34n, 33n, 33n])
    expect(allocate(money(100, 'SAR'), [1])[0]).toEqual(money(100, 'SAR'))
  })

  test('MNY-36 ratios must be non-negative integers with a positive total', () => {
    const m = money(100, 'EGP')
    expect(code(() => allocate(m, []))).toBe('invalid-ratio')
    expect(code(() => allocate(m, [0, 0]))).toBe('invalid-ratio')
    expect(code(() => allocate(m, [1, -1, 3]))).toBe('invalid-ratio')
    expect(code(() => allocate(m, [0.5, 0.5]))).toBe('invalid-ratio')
    expect(thrown(() => allocate(m, [0.5, 0.5])).fix).toContain('15 / 25')
  })

  test('MNY-37 seed 20261225, 2000 cases: parts sum exactly to the amount, each within one unit of its exact share, equal to a naive model', () => {
    const r = rng(20261225)
    for (let i = 0; i < 2000; i++) {
      const total = int(r, 2_000_001) - 1_000_000
      const count = 1 + int(r, 7)
      const ratios = Array.from({ length: count }, () => (r() < 0.15 ? 0 : int(r, 1000)))
      if (ratios.reduce((a, b) => a + b, 0) === 0) ratios[0] = 1
      const parts = minors(allocate(money(total, 'EGP'), ratios)) as number[]
      const weight = ratios.reduce((a, b) => a + b, 0)

      expect(parts.reduce((a, b) => a + b, 0)).toBe(total)
      // Naive model: floors in plain numbers, then one unit at a time to the largest remainder (first on ties).
      const magnitude = Math.abs(total)
      const model = ratios.map((x) => Math.floor((magnitude * x) / weight))
      const rest = ratios.map((x) => (magnitude * x) % weight)
      let left = magnitude - model.reduce((a, b) => a + b, 0)
      while (left > 0) {
        let best = 0
        for (let k = 1; k < count; k++) if ((rest[k] ?? 0) > (rest[best] ?? 0)) best = k
        model[best] = (model[best] ?? 0) + 1
        rest[best] = -1
        left--
      }
      expect(parts.map((p) => Math.abs(p))).toEqual(model)
      for (let k = 0; k < count; k++) {
        const part = parts[k] ?? 0
        const ratio = ratios[k] ?? 0
        expect(Math.abs(part * weight - total * ratio)).toBeLessThan(weight) // within one unit of the exact share
        if (ratio === 0) expect(part + 0).toBe(0)
        if (total !== 0 && part !== 0) expect(Math.sign(part)).toBe(Math.sign(total))
      }
    }
  })
})

describe('percentages, discounts and tax', () => {
  test('MNY-40 percent() reads a decimal percentage as an exact reduced ratio, in any digits', () => {
    expect(percent(14)).toEqual([7n, 50n])
    expect(percent('2.5')).toEqual([1n, 40n])
    expect(percent(0.1)).toEqual([1n, 1000n]) // one tenth of a percent, not the float next to 0.1
    expect(percent('١٤')).toEqual([7n, 50n])
    expect(percent('۲٫۵')).toEqual([1n, 40n])
    expect(percent('15%')).toEqual([3n, 20n])
    expect(percent('١٥٪')).toEqual([3n, 20n])
    expect(percent(0)).toEqual([0n, 1n])
    expect(percent('-5')).toEqual([-1n, 20n])
    expect(percent(100)).toEqual([1n, 1n])
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 1e-7, 1e21, 'abc', '', '1,5', '1.2.3']) {
      expect(code(() => percent(bad)), String(bad)).toBe('invalid-rate')
    }
  })

  test('MNY-41 percentOf rounds half-up by default and in the named mode otherwise; a ratio is not a percentage', () => {
    expect(percentOf(money(10000, 'EGP'), 14)).toEqual(money(1400, 'EGP'))
    expect(percentOf(money(999, 'EGP'), '2.5').minor).toBe(25) // 24.975
    expect(percentOf(money(999, 'EGP'), '2.5', { rounding: 'down' }).minor).toBe(24)
    expect(percentOf(money(1000, 'EGP'), '2.25').minor).toBe(23) // 22.5, a tie
    expect(percentOf(money(1000, 'EGP'), '2.25', { rounding: 'half-even' }).minor).toBe(22)
    expect(percentOf(money(-1000, 'EGP'), '2.25').minor).toBe(-23)
    expect(percentOf(money(1000, 'EGP'), [1, 3]).minor).toBe(333)
    expect(percentOf(money(10n ** 30n, 'EGP'), 14).minor).toBe(14n * 10n ** 28n)
    expect(code(() => percentOf(money(1000, 'EGP'), [1, 0]))).toBe('invalid-ratio')
    expect(code(() => percentOf(money(1000, 'EGP'), [1, 2, 3] as unknown as [number, number]))).toBe('invalid-rate')
    expect(code(() => percentOf(money(1000, 'EGP'), 14, { rounding: 'floor' as RoundingMode }))).toBe('invalid-rounding')
  })

  test('MNY-42 applyDiscount returns both lines and they always add up to the original amount', () => {
    expect(applyDiscount(money(9999, 'EGP'), 10)).toEqual({ discount: money(1000, 'EGP'), total: money(8999, 'EGP') }) // 999.9 → 1000
    expect(applyDiscount(money(9999, 'EGP'), 10, { rounding: 'down' })).toEqual({ discount: money(999, 'EGP'), total: money(9000, 'EGP') })
    expect(applyDiscount(money(9999, 'EGP'), money(500, 'EGP'))).toEqual({ discount: money(500, 'EGP'), total: money(9499, 'EGP') })
    expect(applyDiscount(money(9999, 'EGP'), 0).total).toEqual(money(9999, 'EGP'))
    expect(applyDiscount(money(9999, 'EGP'), 100).total).toEqual(money(0, 'EGP'))
    expect(code(() => applyDiscount(money(9999, 'EGP'), 101))).toBe('invalid-rate')
    expect(code(() => applyDiscount(money(9999, 'EGP'), -1))).toBe('invalid-rate')
    expect(code(() => applyDiscount(money(9999, 'EGP'), money(500, 'SAR')))).toBe('currency-mismatch')
  })

  test('MNY-43 splitTax adds a tax to a net amount and extracts it from a gross one; net + tax is always gross', () => {
    expect(splitTax(money(10000, 'EGP'), 14)).toEqual({ net: money(10000, 'EGP'), tax: money(1400, 'EGP'), gross: money(11400, 'EGP') })
    expect(splitTax(money(11400, 'EGP'), 14, { amountIs: 'gross' })).toEqual({ net: money(10000, 'EGP'), tax: money(1400, 'EGP'), gross: money(11400, 'EGP') })
    expect(splitTax(money(11500, 'SAR'), [15, 100], { amountIs: 'gross' })).toEqual({ net: money(10000, 'SAR'), tax: money(1500, 'SAR'), gross: money(11500, 'SAR') })
    // 1.00 gross at 15%: the tax is 13.04… halalas → 13, the net is what is left.
    expect(splitTax(money(100, 'SAR'), 15, { amountIs: 'gross' })).toEqual({ net: money(87, 'SAR'), tax: money(13, 'SAR'), gross: money(100, 'SAR') })
    // 0.50 net at 15% is 7.5 halalas: half-up 8, half-even 8, down 7.
    expect(splitTax(money(50, 'SAR'), 15).tax.minor).toBe(8)
    expect(splitTax(money(50, 'SAR'), 15, { rounding: 'down' }).tax.minor).toBe(7)
    expect(splitTax(money(30, 'SAR'), 15, { rounding: 'half-even' }).tax.minor).toBe(4) // 4.5 → 4
    expect(splitTax(money(30, 'SAR'), 15).tax.minor).toBe(5) // 4.5 → 5
    expect(splitTax(money(10000, 'EGP'), 0).tax.minor).toBe(0)
    expect(splitTax(money(10n ** 20n, 'EGP'), 14).gross.minor).toBe(114n * 10n ** 18n)
    expect(code(() => splitTax(money(100, 'EGP'), -14))).toBe('invalid-rate')
    expect(code(() => splitTax(money(100, 'EGP'), 14, { amountIs: 'total' as 'net' }))).toBe('invalid-option')
  })

  test('MNY-44 seed 20261226, 2000 cases: discount and tax splits sum exactly, in every rounding mode', () => {
    const r = rng(20261226)
    const rates = [0, 5, 14, 15, '2.5', '0.5', '14.5', [1, 3], [15, 100], [3, 7]] as const
    for (let i = 0; i < 2000; i++) {
      const amount = money(int(r, 20_000_001) - 10_000_000, r() < 0.5 ? 'EGP' : 'SAR')
      const rate = rates[int(r, rates.length)] ?? 14
      const rounding = ROUNDING_MODES[int(r, ROUNDING_MODES.length)] ?? 'half-up'
      const fromNet = splitTax(amount, rate, { rounding })
      expect(fromNet.net.minor + fromNet.tax.minor).toBe(fromNet.gross.minor)
      expect(fromNet.net).toEqual(amount)
      const fromGross = splitTax(amount, rate, { amountIs: 'gross', rounding })
      expect(fromGross.net.minor + fromGross.tax.minor).toBe(amount.minor)
      expect(fromGross.gross).toEqual(amount)
      // Extracting the tax from the gross that adding produced gives the net back to within one minor unit.
      const back = splitTax(fromNet.gross, rate, { amountIs: 'gross', rounding })
      expect(Math.abs(back.net.minor - amount.minor)).toBeLessThanOrEqual(1)
      const discounted = applyDiscount(amount, 15, { rounding })
      expect(discounted.discount.minor + discounted.total.minor).toBe(amount.minor)
    }
  })
})
