import { describe, it, expect } from 'vitest'
import {
  MAX_VIRTUAL_COUNT,
  VirtualError,
  computeWindow,
  createSizeCache,
  denormalizeScrollLeft,
  inspectSizeCache,
  normalizeScrollLeft,
  scrollToIndex,
  type Dir,
  type VirtualWindow,
} from './index'

type Cache = ReturnType<typeof createSizeCache>
type Align = 'start' | 'center' | 'end' | 'nearest'

/* ------------------------------------------------------------------ helpers */

/** Deterministic PRNG (mulberry32) — fixed seeds, no dependency. */
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const at = <T>(values: readonly T[], index: number): T => {
  const value = values[index]
  if (value === undefined) throw new Error('test helper: index ' + index + ' out of range')
  return value
}

/** Naive model: plain prefix-sum array rebuilt from scratch, O(n) everything. */
const prefixOf = (sizes: readonly number[]): number[] => {
  const prefix = [0]
  for (const size of sizes) prefix.push(at(prefix, prefix.length - 1) + size)
  return prefix
}

const naiveIndexAt = (prefix: readonly number[], offset: number): number => {
  const n = prefix.length - 1
  if (n === 0 || offset <= 0) return 0
  let found = 0
  for (let k = 0; k <= n; k++) if (at(prefix, k) <= offset) found = k
  return Math.min(found, n - 1)
}

const naiveWindow = (sizes: readonly number[], viewportIn: number, scrollIn: number, overscan: number): VirtualWindow => {
  const n = sizes.length
  if (n === 0) return { start: 0, end: 0, offsetStart: 0, totalSize: 0 }
  const prefix = prefixOf(sizes)
  const total = at(prefix, n)
  const viewport = Math.max(0, viewportIn)
  const scroll = Math.min(Math.max(scrollIn, 0), Math.max(0, total - viewport))
  const first = naiveIndexAt(prefix, scroll)
  let afterLast = first
  if (viewport > 0) {
    const edge = scroll + viewport
    let before = 0, onEdge = 0
    for (let k = 0; k < n; k++) {
      if (at(prefix, k) < edge) before++
      else if (at(prefix, k) === edge) onEdge++
    }
    // Everything starting before the far edge, plus zero-size items stacked on it except the last starter.
    afterLast = Math.max(first, before + Math.max(0, onEdge - 1))
  }
  const start = Math.max(0, first - overscan)
  const end = Math.min(n, afterLast + overscan)
  return { start, end, offsetStart: at(prefix, start), totalSize: total }
}

const naiveScrollTo = (sizes: readonly number[], index: number, align: Align, viewport: number, scrollIn: number): number => {
  const prefix = prefixOf(sizes)
  const n = sizes.length
  const total = at(prefix, n)
  if (total <= 0) return 0
  const max = Math.max(0, total - viewport)
  const scroll = Math.min(Math.max(scrollIn, 0), max)
  const i = Math.min(Math.max(index, 0), n - 1)
  const a = at(prefix, i), b = at(prefix, i + 1)
  let target = scroll
  if (align === 'start') target = a
  else if (align === 'end') target = b - viewport
  else if (align === 'center') target = (a + b) / 2 - viewport / 2
  else if (b - a > viewport) target = a
  else if (a < scroll) target = a
  else if (b > scroll + viewport) target = b - viewport
  return Math.min(Math.max(target, 0), max)
}

const cacheFrom = (sizes: readonly number[], estimate = 0): Cache => {
  const cache = createSizeCache(sizes.length, estimate)
  sizes.forEach((size, index) => cache.set(index, size))
  return cache
}

const codeOf = (run: () => unknown): string => {
  try { run() } catch (error) {
    if (error instanceof VirtualError) return error.code
    throw error
  }
  return 'NO_ERROR'
}

/** 100 rows of 10px: offsets 0, 10, … 1000. With a 35px viewport the last scroll offset is 965. */
const uniform = () => createSizeCache(100, 10)
const win = (cache: Cache, count: number, viewport: number, scroll: number, overscan = 0) =>
  computeWindow({ count, viewport, scroll, overscan, sizes: cache })
const go = (cache: Cache, index: number, align: Align, viewport: number, scroll: number) =>
  scrollToIndex({ index, align, viewport, scroll, sizes: cache })

/** offsets: 0, 10, 60, 60, 80, 85, 185, 200 — includes a zero-size item at index 2. */
const VARIABLE = [10, 50, 0, 20, 5, 100, 15] as const

/* -------------------------------------------------------------------- cache */

describe('Virtual window — size cache', () => {
  it('VW-01 uniform estimate gives index * estimate offsets', () => {
    const cache = createSizeCache(8, 25)
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => cache.offsetOf(i))).toEqual([0, 25, 50, 75, 100, 125, 150, 175, 200])
    expect(cache.total()).toBe(200)
  })

  it('VW-02 offsetOf(count) equals total for every small count', () => {
    for (let n = 0; n <= 70; n++) {
      const cache = createSizeCache(n, 7)
      expect(cache.offsetOf(n)).toBe(n * 7)
      expect(cache.total()).toBe(n * 7)
    }
  })

  it('VW-03 empty cache: total 0, offsetOf(0) 0, indexAt always 0', () => {
    const cache = createSizeCache(0, 40)
    expect(cache.total()).toBe(0)
    expect(cache.offsetOf(0)).toBe(0)
    expect([-1, 0, 1, 1e9, Infinity].map(offset => cache.indexAt(offset))).toEqual([0, 0, 0, 0, 0])
  })

  it('VW-04 set shifts only the offsets after the changed item', () => {
    const cache = createSizeCache(6, 10)
    cache.set(2, 35)
    expect([0, 1, 2, 3, 4, 5, 6].map(i => cache.offsetOf(i))).toEqual([0, 10, 20, 55, 65, 75, 85])
    expect(cache.total()).toBe(85)
  })

  it('VW-05 repeated set on one index replaces instead of accumulating', () => {
    const cache = createSizeCache(4, 10)
    cache.set(1, 100)
    cache.set(1, 3)
    cache.set(1, 42)
    expect(cache.offsetOf(2)).toBe(52)
    expect(cache.total()).toBe(72)
  })

  it('VW-06 set with the current size is a no-op and total stays readable after later sets', () => {
    const cache = createSizeCache(5, 10)
    expect(cache.total()).toBe(50)
    cache.set(3, 10)
    expect(cache.total()).toBe(50)
    cache.set(4, 0)
    expect(cache.total()).toBe(40)
    cache.set(0, 1)
    expect(cache.total()).toBe(31)
  })

  it('VW-07 zero sizes and a zero estimate are allowed', () => {
    const zero = createSizeCache(5, 0)
    expect(zero.total()).toBe(0)
    expect(zero.offsetOf(5)).toBe(0)
    expect(zero.indexAt(0)).toBe(0)
    zero.set(3, 12)
    expect([0, 1, 2, 3, 4, 5].map(i => zero.offsetOf(i))).toEqual([0, 0, 0, 0, 12, 12])
    zero.set(3, 0)
    expect(zero.total()).toBe(0)
  })

  it('VW-08 indexAt skips zero-size items because they contain no offset', () => {
    const cache = cacheFrom(VARIABLE)
    expect(cache.offsetOf(2)).toBe(60)
    expect(cache.offsetOf(3)).toBe(60)
    expect(cache.indexAt(60)).toBe(3)
    expect(cache.indexAt(59.99)).toBe(1)
  })

  it('VW-09 indexAt at the outer boundaries: negative, zero, total, beyond total', () => {
    const cache = cacheFrom(VARIABLE)
    expect(cache.indexAt(-5)).toBe(0)
    expect(cache.indexAt(0)).toBe(0)
    expect(cache.indexAt(199.999)).toBe(6)
    expect(cache.indexAt(200)).toBe(6)
    expect(cache.indexAt(1e12)).toBe(6)
  })

  it('VW-10 indexAt on, just before and just after every item boundary', () => {
    const sizes = [12, 7, 30, 1, 64, 9, 18, 5, 40, 22, 3]
    const cache = cacheFrom(sizes)
    const prefix = prefixOf(sizes)
    for (let i = 0; i < sizes.length; i++) {
      const start = at(prefix, i), end = at(prefix, i + 1)
      expect(cache.indexAt(start)).toBe(i)
      expect(cache.indexAt(start + 0.25)).toBe(i)
      expect(cache.indexAt(end - 0.25)).toBe(i)
      if (i > 0) expect(cache.indexAt(start - 0.25)).toBe(i - 1)
    }
  })

  it('VW-11 indexAt accepts infinities: -Infinity is the first item, +Infinity the last', () => {
    const cache = createSizeCache(9, 4)
    expect(cache.indexAt(-Infinity)).toBe(0)
    expect(cache.indexAt(Infinity)).toBe(8)
  })

  it('VW-12 counts around powers of two agree with the naive model', () => {
    for (const n of [1, 2, 3, 4, 5, 7, 8, 9, 15, 16, 17, 31, 32, 33, 127, 128, 129]) {
      const sizes = Array.from({ length: n }, (_, i) => ((i * 7) % 5) + (i % 3 === 0 ? 0 : 2))
      const cache = cacheFrom(sizes, 3)
      const prefix = prefixOf(sizes)
      for (let i = 0; i <= n; i++) expect(cache.offsetOf(i)).toBe(at(prefix, i))
      for (let offset = -1; offset <= at(prefix, n) + 1; offset += 0.5)
        expect(cache.indexAt(offset)).toBe(naiveIndexAt(prefix, offset))
    }
  })

  it('VW-13 a single-item cache behaves at every offset', () => {
    const cache = createSizeCache(1, 50)
    expect([cache.indexAt(-1), cache.indexAt(0), cache.indexAt(49), cache.indexAt(50), cache.indexAt(51)]).toEqual([0, 0, 0, 0, 0])
    expect(cache.offsetOf(1)).toBe(50)
    cache.set(0, 0)
    expect(cache.total()).toBe(0)
  })
})

/* ------------------------------------------------------------------- errors */

describe('Virtual window — typed failures', () => {
  it('VW-14 set rejects a negative size with VirtualError INVALID_SIZE', () => {
    const cache = createSizeCache(3, 10)
    expect(() => cache.set(1, -1)).toThrow(VirtualError)
    expect(codeOf(() => cache.set(1, -0.001))).toBe('INVALID_SIZE')
  })

  it('VW-15 set rejects NaN and infinite sizes', () => {
    const cache = createSizeCache(3, 10)
    expect(codeOf(() => cache.set(0, NaN))).toBe('INVALID_SIZE')
    expect(codeOf(() => cache.set(0, Infinity))).toBe('INVALID_SIZE')
    expect(codeOf(() => cache.set(0, -Infinity))).toBe('INVALID_SIZE')
    expect(codeOf(() => cache.set(0, '12' as unknown as number))).toBe('INVALID_SIZE')
  })

  it('VW-16 set rejects out-of-range and non-integer indexes', () => {
    const cache = createSizeCache(3, 10)
    for (const index of [-1, 3, 99, 1.5, NaN, Infinity])
      expect(codeOf(() => cache.set(index, 5))).toBe('INDEX_OUT_OF_RANGE')
    expect(codeOf(() => createSizeCache(0, 10).set(0, 5))).toBe('INDEX_OUT_OF_RANGE')
  })

  it('VW-17 a rejected set leaves the cache untouched', () => {
    const cache = createSizeCache(4, 10)
    cache.set(2, 30)
    expect(() => cache.set(2, -5)).toThrow(VirtualError)
    expect(() => cache.set(7, 5)).toThrow(VirtualError)
    expect([0, 1, 2, 3, 4].map(i => cache.offsetOf(i))).toEqual([0, 10, 20, 50, 60])
  })

  it('VW-18 createSizeCache rejects invalid counts', () => {
    for (const count of [-1, 1.5, NaN, Infinity, MAX_VIRTUAL_COUNT + 1])
      expect(codeOf(() => createSizeCache(count, 10))).toBe('INVALID_COUNT')
  })

  it('VW-19 createSizeCache rejects invalid estimates', () => {
    for (const estimate of [-1, NaN, Infinity, -Infinity])
      expect(codeOf(() => createSizeCache(3, estimate))).toBe('INVALID_SIZE')
  })

  it('VW-20 offsetOf rejects indexes outside 0..count', () => {
    const cache = createSizeCache(3, 10)
    expect(cache.offsetOf(3)).toBe(30)
    for (const index of [-1, 4, 0.5, NaN]) expect(codeOf(() => cache.offsetOf(index))).toBe('INDEX_OUT_OF_RANGE')
  })

  it('VW-21 indexAt rejects NaN', () => {
    expect(codeOf(() => createSizeCache(3, 10).indexAt(NaN))).toBe('INVALID_ARGUMENT')
  })

  it('VW-22 VirtualError is a real Error subclass with name, code and message', () => {
    let caught: unknown
    try { createSizeCache(2, 10).set(5, 1) } catch (error) { caught = error }
    expect(caught).toBeInstanceOf(Error)
    expect(caught).toBeInstanceOf(VirtualError)
    const error = caught as VirtualError
    expect(error.name).toBe('VirtualError')
    expect(error.code).toBe('INDEX_OUT_OF_RANGE')
    expect(error.message).toContain('5')
  })
})

/* ------------------------------------------------------------------- window */

describe('Virtual window — computeWindow', () => {
  it('VW-23 top of the list, no overscan', () => {
    expect(win(uniform(), 100, 35, 0)).toEqual({ start: 0, end: 4, offsetStart: 0, totalSize: 1000 })
  })

  it('VW-24 top of the list, overscan cannot go below 0', () => {
    expect(win(uniform(), 100, 35, 0, 2)).toEqual({ start: 0, end: 6, offsetStart: 0, totalSize: 1000 })
  })

  it('VW-25 middle, no overscan, partially visible items on both edges are included', () => {
    expect(win(uniform(), 100, 35, 95)).toEqual({ start: 9, end: 13, offsetStart: 90, totalSize: 1000 })
  })

  it('VW-26 middle with overscan widens both sides by whole items', () => {
    expect(win(uniform(), 100, 35, 95, 3)).toEqual({ start: 6, end: 16, offsetStart: 60, totalSize: 1000 })
  })

  it('VW-27 bottom of the list, no overscan', () => {
    expect(win(uniform(), 100, 35, 965)).toEqual({ start: 96, end: 100, offsetStart: 960, totalSize: 1000 })
  })

  it('VW-28 bottom of the list, overscan cannot exceed count', () => {
    expect(win(uniform(), 100, 35, 965, 5)).toEqual({ start: 91, end: 100, offsetStart: 910, totalSize: 1000 })
  })

  it('VW-29 half-open range: an item starting exactly on the far edge is excluded', () => {
    expect(win(uniform(), 100, 30, 100)).toEqual({ start: 10, end: 13, offsetStart: 100, totalSize: 1000 })
    expect(win(uniform(), 100, 30.5, 100).end).toBe(14)
  })

  it('VW-30 negative scroll (rubber-band) clamps to the top', () => {
    expect(win(uniform(), 100, 35, -250, 1)).toEqual(win(uniform(), 100, 35, 0, 1))
    expect(win(uniform(), 100, 35, -Infinity)).toEqual(win(uniform(), 100, 35, 0))
  })

  it('VW-31 scroll beyond the end clamps to the bottom', () => {
    expect(win(uniform(), 100, 35, 5000)).toEqual({ start: 96, end: 100, offsetStart: 960, totalSize: 1000 })
    expect(win(uniform(), 100, 35, Infinity, 2)).toEqual(win(uniform(), 100, 35, 965, 2))
  })

  it('VW-32 viewport larger than the content shows everything regardless of scroll', () => {
    const cache = createSizeCache(3, 10)
    for (const scroll of [0, 50, -50, 1e6])
      expect(win(cache, 3, 100, scroll)).toEqual({ start: 0, end: 3, offsetStart: 0, totalSize: 30 })
    expect(win(cache, 3, Infinity, 0, 4)).toEqual({ start: 0, end: 3, offsetStart: 0, totalSize: 30 })
  })

  it('VW-33 count 0 yields the all-zero window', () => {
    expect(win(createSizeCache(0, 10), 0, 400, 120, 5)).toEqual({ start: 0, end: 0, offsetStart: 0, totalSize: 0 })
  })

  it('VW-34 viewport 0 yields the empty range at the scroll position, plus overscan', () => {
    expect(win(uniform(), 100, 0, 95)).toEqual({ start: 9, end: 9, offsetStart: 90, totalSize: 1000 })
    expect(win(uniform(), 100, 0, 95, 2)).toEqual({ start: 7, end: 11, offsetStart: 70, totalSize: 1000 })
    expect(win(uniform(), 100, -40, 95, 2)).toEqual({ start: 7, end: 11, offsetStart: 70, totalSize: 1000 })
  })

  it('VW-35 variable sizes: window follows measured offsets, zero-size item inside is kept', () => {
    const cache = cacheFrom(VARIABLE)
    expect(win(cache, 7, 30, 55)).toEqual({ start: 1, end: 5, offsetStart: 10, totalSize: 200 })
    expect(win(cache, 7, 30, 55, 1)).toEqual({ start: 0, end: 6, offsetStart: 0, totalSize: 200 })
    expect(win(cache, 7, 30, 170)).toEqual({ start: 5, end: 7, offsetStart: 85, totalSize: 200 })
  })

  it('VW-36 window reacts to a size update between two calls', () => {
    const cache = createSizeCache(20, 10)
    expect(win(cache, 20, 40, 0)).toEqual({ start: 0, end: 4, offsetStart: 0, totalSize: 200 })
    cache.set(0, 100)
    expect(win(cache, 20, 40, 0)).toEqual({ start: 0, end: 1, offsetStart: 0, totalSize: 290 })
    expect(win(cache, 20, 40, 100)).toEqual({ start: 1, end: 5, offsetStart: 100, totalSize: 290 })
  })

  it('VW-37 overscan: negative is 0, fractions are floored, huge values cover the whole list', () => {
    expect(win(uniform(), 100, 35, 95, -3)).toEqual(win(uniform(), 100, 35, 95, 0))
    expect(win(uniform(), 100, 35, 95, 2.9)).toEqual(win(uniform(), 100, 35, 95, 2))
    expect(win(uniform(), 100, 35, 95, 1e9)).toEqual({ start: 0, end: 100, offsetStart: 0, totalSize: 1000 })
    expect(win(uniform(), 100, 35, 95, Infinity)).toEqual({ start: 0, end: 100, offsetStart: 0, totalSize: 1000 })
  })

  it('VW-38 never mutates its argument and returns a fresh object per call', () => {
    const cache = uniform()
    const options = Object.freeze({ count: 100, viewport: 35, scroll: 95, overscan: 1, sizes: cache })
    const first = computeWindow(options)
    const second = computeWindow(options)
    expect(first).toEqual(second)
    expect(first).not.toBe(second)
    expect(options).toEqual({ count: 100, viewport: 35, scroll: 95, overscan: 1, sizes: cache })
    expect(cache.total()).toBe(1000)
  })

  it('VW-39 rejects NaN arguments, bad counts and a count that disagrees with the cache', () => {
    const cache = uniform()
    expect(codeOf(() => win(cache, 100, NaN, 0))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => win(cache, 100, 35, NaN))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => win(cache, 100, 35, 0, NaN))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => win(cache, -1, 35, 0))).toBe('INVALID_COUNT')
    expect(codeOf(() => win(cache, 99.5, 35, 0))).toBe('INVALID_COUNT')
    expect(codeOf(() => win(cache, 99, 35, 0))).toBe('COUNT_MISMATCH')
    expect(codeOf(() => win(cache, 101, 35, 0))).toBe('COUNT_MISMATCH')
    expect(codeOf(() => win(cache, 0, 35, 0))).toBe('COUNT_MISMATCH')
  })

  it('VW-40 works with any structurally compatible cache, not only the Fenwick one', () => {
    const sizes = [...VARIABLE]
    const prefix = prefixOf(sizes)
    const foreign: Cache = {
      set: () => { throw new Error('read-only') },
      offsetOf: index => at(prefix, index),
      indexAt: offset => naiveIndexAt(prefix, offset),
      total: () => at(prefix, sizes.length),
    }
    expect(inspectSizeCache(foreign)).toBeNull()
    expect(computeWindow({ count: 7, viewport: 30, scroll: 55, overscan: 0, sizes: foreign }))
      .toEqual(win(cacheFrom(VARIABLE), 7, 30, 55))
    expect(scrollToIndex({ index: 5, align: 'center', viewport: 30, scroll: 0, sizes: foreign }))
      .toBe(go(cacheFrom(VARIABLE), 5, 'center', 30, 0))
  })
})

/* ------------------------------------------------------------ scrollToIndex */

describe('Virtual window — scrollToIndex', () => {
  it('VW-41 start puts the item on the leading edge', () => {
    expect(go(uniform(), 50, 'start', 35, 0)).toBe(500)
    expect(go(uniform(), 0, 'start', 35, 700)).toBe(0)
  })

  it('VW-42 end puts the item on the trailing edge', () => {
    expect(go(uniform(), 50, 'end', 35, 0)).toBe(475)
    expect(go(uniform(), 99, 'end', 35, 0)).toBe(965)
  })

  it('VW-43 center puts the item midpoint on the viewport midpoint', () => {
    expect(go(uniform(), 50, 'center', 35, 0)).toBe(487.5)
    expect(go(uniform(), 50, 'center', 10, 0)).toBe(500)
  })

  it('VW-44 nearest keeps the current scroll when the item is fully visible', () => {
    expect(go(uniform(), 50, 'nearest', 35, 480)).toBe(480)
    expect(go(uniform(), 50, 'nearest', 35, 475)).toBe(475)
    expect(go(uniform(), 50, 'nearest', 35, 500)).toBe(500)
  })

  it('VW-45 nearest moves the minimum distance for items above or cut off at the top', () => {
    expect(go(uniform(), 50, 'nearest', 35, 600)).toBe(500)
    expect(go(uniform(), 50, 'nearest', 35, 505)).toBe(500)
  })

  it('VW-46 nearest moves the minimum distance for items below or cut off at the bottom', () => {
    expect(go(uniform(), 50, 'nearest', 35, 300)).toBe(475)
    expect(go(uniform(), 50, 'nearest', 35, 470)).toBe(475)
  })

  it('VW-47 an item larger than the viewport: every alignment is defined', () => {
    const cache = createSizeCache(5, 10)
    cache.set(2, 200) // offsets 0, 10, 20, 220, 230 — total 240, viewport 50, max scroll 190
    expect(go(cache, 2, 'start', 50, 0)).toBe(20)
    expect(go(cache, 2, 'end', 50, 0)).toBe(170)
    expect(go(cache, 2, 'center', 50, 0)).toBe(95)
    expect(go(cache, 2, 'nearest', 50, 0)).toBe(20)
    expect(go(cache, 2, 'nearest', 50, 100)).toBe(20)
    expect(go(cache, 2, 'nearest', 50, 190)).toBe(20)
  })

  it('VW-48 results are clamped to the scrollable range at both ends', () => {
    expect(go(uniform(), 99, 'start', 35, 0)).toBe(965)
    expect(go(uniform(), 99, 'center', 35, 0)).toBe(965)
    expect(go(uniform(), 0, 'end', 35, 400)).toBe(0)
    expect(go(uniform(), 0, 'center', 35, 400)).toBe(0)
    expect(go(createSizeCache(3, 10), 2, 'start', 100, 0)).toBe(0)
  })

  it('VW-49 index is clamped into range; fractions are floored', () => {
    expect(go(uniform(), -5, 'start', 35, 300)).toBe(0)
    expect(go(uniform(), 999, 'end', 35, 0)).toBe(965)
    expect(go(uniform(), Infinity, 'end', 35, 0)).toBe(965)
    expect(go(uniform(), -Infinity, 'start', 35, 300)).toBe(0)
    expect(go(uniform(), 50.9, 'start', 35, 0)).toBe(500)
  })

  it('VW-50 nearest clamps an out-of-range current scroll before deciding', () => {
    expect(go(uniform(), 99, 'nearest', 35, 5000)).toBe(965)
    expect(go(uniform(), 0, 'nearest', 35, -400)).toBe(0)
    expect(go(uniform(), 50, 'nearest', 35, 5000)).toBe(500)
  })

  it('VW-51 empty and zero-total caches return 0 for every alignment', () => {
    for (const align of ['start', 'center', 'end', 'nearest'] as const) {
      expect(go(createSizeCache(0, 10), 3, align, 100, 50)).toBe(0)
      expect(go(createSizeCache(4, 0), 3, align, 100, 50)).toBe(0)
    }
  })

  it('VW-52 zero-size target items resolve to their position', () => {
    const cache = cacheFrom(VARIABLE)
    expect(go(cache, 2, 'start', 30, 0)).toBe(60)
    expect(go(cache, 2, 'end', 30, 0)).toBe(30)
    expect(go(cache, 2, 'nearest', 30, 40)).toBe(40)
    expect(go(cache, 2, 'nearest', 30, 100)).toBe(60)
  })

  it('VW-53 rejects NaN arguments and unknown alignments, never mutates its argument', () => {
    const cache = uniform()
    expect(codeOf(() => go(cache, NaN, 'start', 35, 0))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => go(cache, 5, 'start', NaN, 0))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => go(cache, 5, 'start', 35, NaN))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => go(cache, 5, 'middle' as Align, 35, 0))).toBe('INVALID_ARGUMENT')
    const options = Object.freeze({ index: 50, align: 'center' as const, viewport: 35, scroll: 0, sizes: cache })
    expect(scrollToIndex(options)).toBe(487.5)
    expect(options).toEqual({ index: 50, align: 'center', viewport: 35, scroll: 0, sizes: cache })
  })
})

/* ------------------------------------------------------- scrollLeft / RTL */

describe('Virtual window — scrollLeft normalization', () => {
  it('VW-54 ltr: scrollLeft is already the inline-start distance, only clamped', () => {
    expect(normalizeScrollLeft(0, { dir: 'ltr', max: 600 })).toBe(0)
    expect(normalizeScrollLeft(250.5, { dir: 'ltr', max: 600 })).toBe(250.5)
    expect(normalizeScrollLeft(600, { dir: 'ltr', max: 600 })).toBe(600)
    expect(normalizeScrollLeft(640, { dir: 'ltr', max: 600 })).toBe(600)
    expect(normalizeScrollLeft(-12, { dir: 'ltr', max: 600 })).toBe(0)
  })

  it('VW-55 rtl: negative scrollLeft becomes a positive inline-start distance', () => {
    expect(normalizeScrollLeft(0, { dir: 'rtl', max: 600 })).toBe(0)
    expect(normalizeScrollLeft(-250.5, { dir: 'rtl', max: 600 })).toBe(250.5)
    expect(normalizeScrollLeft(-600, { dir: 'rtl', max: 600 })).toBe(600)
    expect(normalizeScrollLeft(-640, { dir: 'rtl', max: 600 })).toBe(600)
  })

  it('VW-56 rtl: positive (legacy-mode or overscroll) values clamp to 0 — documented limit', () => {
    expect(normalizeScrollLeft(12, { dir: 'rtl', max: 600 })).toBe(0)
    expect(normalizeScrollLeft(600, { dir: 'rtl', max: 600 })).toBe(0)
  })

  it('VW-57 never returns negative zero and treats a negative max as 0', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      expect(Object.is(normalizeScrollLeft(0, { dir, max: 600 }), 0)).toBe(true)
      expect(Object.is(normalizeScrollLeft(-0, { dir, max: 600 }), 0)).toBe(true)
      expect(Object.is(denormalizeScrollLeft(0, { dir, max: 600 }), 0)).toBe(true)
      expect(Object.is(denormalizeScrollLeft(-5, { dir, max: 600 }), 0)).toBe(true)
      expect(Object.is(normalizeScrollLeft(-300, { dir, max: -50 }), 0)).toBe(true)
      expect(Object.is(denormalizeScrollLeft(300, { dir, max: -50 }), 0)).toBe(true)
    }
  })

  it('VW-58 denormalize: ltr keeps the value, rtl negates it, both clamp', () => {
    expect(denormalizeScrollLeft(250, { dir: 'ltr', max: 600 })).toBe(250)
    expect(denormalizeScrollLeft(250, { dir: 'rtl', max: 600 })).toBe(-250)
    expect(denormalizeScrollLeft(900, { dir: 'ltr', max: 600 })).toBe(600)
    expect(denormalizeScrollLeft(900, { dir: 'rtl', max: 600 })).toBe(-600)
    expect(denormalizeScrollLeft(-40, { dir: 'rtl', max: 600 })).toBe(0)
  })

  it('VW-59 round trip in both directions, including fractional device-pixel values', () => {
    const random = mulberry32(0x5eed)
    for (const dir of ['ltr', 'rtl'] as const) {
      for (let i = 0; i < 500; i++) {
        const max = Math.floor(random() * 4000)
        const distance = Math.floor(random() * (max + 1) * 8) / 8
        const o = { dir, max }
        const raw = denormalizeScrollLeft(distance, o)
        expect(dir === 'rtl' ? raw <= 0 : raw >= 0).toBe(true)
        expect(normalizeScrollLeft(raw, o)).toBe(Math.min(distance, max))
        expect(denormalizeScrollLeft(normalizeScrollLeft(raw, o), o)).toBe(raw)
      }
    }
  })

  it('VW-60 rejects an unknown direction and NaN, and never mutates the options', () => {
    const bad = { dir: 'auto' as unknown as Dir, max: 600 }
    expect(codeOf(() => normalizeScrollLeft(10, bad))).toBe('INVALID_DIRECTION')
    expect(codeOf(() => denormalizeScrollLeft(10, bad))).toBe('INVALID_DIRECTION')
    expect(codeOf(() => normalizeScrollLeft(NaN, { dir: 'rtl', max: 600 }))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => normalizeScrollLeft(10, { dir: 'rtl', max: NaN }))).toBe('INVALID_ARGUMENT')
    expect(codeOf(() => denormalizeScrollLeft(NaN, { dir: 'ltr', max: 600 }))).toBe('INVALID_ARGUMENT')
    const options = Object.freeze({ dir: 'rtl' as const, max: 600 })
    expect(normalizeScrollLeft(-100, options)).toBe(100)
    expect(options).toEqual({ dir: 'rtl', max: 600 })
  })

  it('VW-61 Arabic RTL tab strip: negative scrollLeft selects the right tabs end to end', () => {
    const tabs = ['الرئيسية', 'المنتجات', 'الطلبات', 'العملاء', 'التقارير', 'الإعدادات', 'المساعدة']
    const widths = [128, 128, 116, 116, 128, 140, 128] // offsets 0,128,256,372,488,616,756 — total 884
    const cache = cacheFrom(widths)
    const viewport = 300
    const rtl = { dir: 'rtl' as const, max: cache.total() - viewport }
    expect(rtl.max).toBe(584)

    // At rest an RTL scroller reports scrollLeft 0 and shows the first (right-most) tabs.
    const rest = computeWindow({ count: 7, viewport, scroll: normalizeScrollLeft(0, rtl), overscan: 0, sizes: cache })
    expect(tabs.slice(rest.start, rest.end)).toEqual(['الرئيسية', 'المنتجات', 'الطلبات'])

    // The user drags left: the browser reports a negative scrollLeft.
    const scroll = normalizeScrollLeft(-150, rtl)
    expect(scroll).toBe(150)
    const dragged = computeWindow({ count: 7, viewport, scroll, overscan: 0, sizes: cache })
    expect(dragged).toEqual({ start: 1, end: 4, offsetStart: 128, totalSize: 884 })
    expect(tabs.slice(dragged.start, dragged.end)).toEqual(['المنتجات', 'الطلبات', 'العملاء'])

    // Reveal the last tab and convert back to what must be assigned to element.scrollLeft.
    const target = scrollToIndex({ index: 6, align: 'nearest', viewport, scroll, sizes: cache })
    expect(target).toBe(584)
    expect(denormalizeScrollLeft(target, rtl)).toBe(-584)
    const end = computeWindow({ count: 7, viewport, scroll: normalizeScrollLeft(-584, rtl), overscan: 0, sizes: cache })
    expect(tabs.slice(end.start, end.end)).toEqual(['التقارير', 'الإعدادات', 'المساعدة'])

    // The same physical number in LTR means the opposite end — direction is never inferred.
    expect(normalizeScrollLeft(-150, { dir: 'ltr', max: 584 })).toBe(0)
  })
})

/* ----------------------------------------------------------------- property */

describe('Virtual window — seeded properties', () => {
  it('VW-62 seeded 800 scenarios: Fenwick cache, computeWindow and scrollToIndex equal the naive model', () => {
    const random = mulberry32(20261107)
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
    // Quarter-unit sizes are exact in binary floating point, so the comparison can be strict.
    const size = () => (random() < 0.15 ? 0 : int(1, 320) / 4)
    const estimates = [0, 1, 7.25, 20, 35.5]
    const aligns: readonly Align[] = ['start', 'center', 'end', 'nearest']
    const SCENARIOS = 800
    let checks = 0

    for (let scenario = 0; scenario < SCENARIOS; scenario++) {
      const n = random() < 0.1 ? int(0, 3) : random() < 0.85 ? int(1, 64) : int(65, 300)
      const estimate = at(estimates, int(0, estimates.length - 1))
      const model: number[] = Array.from({ length: n }, () => estimate)
      const cache = createSizeCache(n, estimate)

      for (let phase = 0; phase < 2; phase++) {
        const updates = n === 0 ? 0 : int(0, 2 * n)
        for (let u = 0; u < updates; u++) {
          const index = int(0, n - 1), next = size()
          model[index] = next
          cache.set(index, next)
        }
        const prefix = prefixOf(model)
        const total = at(prefix, n)

        expect(cache.total()).toBe(total)
        for (let i = 0; i <= n; i++) expect(cache.offsetOf(i)).toBe(at(prefix, i))

        const probes = [-1, 0, total, total + 1]
        for (let p = 0; p < 12; p++) probes.push(int(0, Math.ceil(total) * 4) / 4)
        for (let p = 0; p < 6 && n > 0; p++) probes.push(at(prefix, int(0, n)))
        for (const offset of probes) {
          const index = cache.indexAt(offset)
          expect(index).toBe(naiveIndexAt(prefix, offset))
          checks++
        }

        for (let w = 0; w < 6; w++) {
          const viewport = random() < 0.08 ? 0 : int(1, 1600) / 4
          const scroll = random() < 0.1 ? int(-200, -1) : int(0, Math.ceil(total + 100) * 4) / 4
          const overscan = random() < 0.5 ? 0 : int(1, 6)
          const actual = computeWindow({ count: n, viewport, scroll, overscan, sizes: cache })
          expect(actual).toEqual(naiveWindow(model, viewport, scroll, overscan))
          checks++

          // Structural invariants, independent of the naive window formula.
          expect(actual.start).toBeGreaterThanOrEqual(0)
          expect(actual.end).toBeLessThanOrEqual(n)
          expect(actual.start).toBeLessThanOrEqual(actual.end)
          expect(actual.offsetStart).toBe(at(prefix, actual.start))
          if (overscan === 0 && viewport > 0) {
            const top = Math.min(Math.max(scroll, 0), Math.max(0, total - viewport))
            const bottom = top + viewport
            for (let k = 0; k < n; k++) {
              const positive = at(model, k) > 0
              const intersects = positive && at(prefix, k) < bottom && at(prefix, k + 1) > top
              const inside = k >= actual.start && k < actual.end
              // Coverage: nothing visible is left out. Tightness: nothing sized inside is invisible.
              if (intersects) expect(inside).toBe(true)
              if (inside && positive) expect(intersects).toBe(true)
            }
          }

          if (n > 0) {
            const index = int(-2, n + 1), align = at(aligns, int(0, 3))
            const target = scrollToIndex({ index, align, viewport, scroll, sizes: cache })
            expect(target).toBe(naiveScrollTo(model, index, align, viewport, scroll))
            expect(target).toBeGreaterThanOrEqual(0)
            expect(target).toBeLessThanOrEqual(Math.max(0, total - viewport))
            const i = Math.min(Math.max(index, 0), n - 1)
            if (total > 0 && at(model, i) <= viewport) {
              // Any alignment leaves an item that fits fully visible; nearest is then a fixed point.
              expect(at(prefix, i)).toBeGreaterThanOrEqual(target)
              expect(at(prefix, i + 1)).toBeLessThanOrEqual(target + viewport)
              expect(scrollToIndex({ index, align: 'nearest', viewport, scroll: target, sizes: cache })).toBe(target)
            }
            checks++
          }
        }
      }
    }
    expect(SCENARIOS).toBeGreaterThanOrEqual(700)
    expect(checks).toBeGreaterThan(40000)
  })

  it('VW-63 seeded fractional sizes stay within float tolerance of the naive model', () => {
    const random = mulberry32(0xa11ce)
    for (let scenario = 0; scenario < 60; scenario++) {
      const n = 1 + Math.floor(random() * 400)
      const model: number[] = Array.from({ length: n }, () => 33.3)
      const cache = createSizeCache(n, 33.3)
      for (let u = 0; u < 3 * n; u++) {
        const index = Math.floor(random() * n)
        const next = random() < 0.1 ? 0 : 0.1 + random() * 97.7
        model[index] = next
        cache.set(index, next)
      }
      const prefix = prefixOf(model)
      for (let i = 0; i <= n; i++) {
        expect(cache.offsetOf(i)).toBeGreaterThanOrEqual(0)
        expect(Math.abs(cache.offsetOf(i) - at(prefix, i))).toBeLessThan(1e-6)
      }
      expect(cache.offsetOf(n)).toBe(cache.total())
      for (let i = 0; i < n; i++) {
        if (at(model, i) < 0.01) continue
        expect(cache.indexAt((at(prefix, i) + at(prefix, i + 1)) / 2)).toBe(i)
      }
    }
  })
})

/* ------------------------------------------------------------------ budgets */

describe('Virtual window — budgets', () => {
  it('VW-64 budget: 100,000-item cache, 10,000 updates and 20,000 indexAt lookups under 5000 ms', () => {
    const random = mulberry32(100000)
    const started = performance.now()
    const cache = createSizeCache(100_000, 32)
    for (let u = 0; u < 10_000; u++) cache.set(Math.floor(random() * 100_000), Math.floor(random() * 200))
    const total = cache.total()
    let checksum = 0
    for (let q = 0; q < 20_000; q++) checksum += cache.indexAt(random() * total)
    const elapsed = performance.now() - started
    expect(total).toBeGreaterThan(0)
    expect(checksum).toBeGreaterThan(0)
    expect(cache.indexAt(total)).toBe(99_999)
    expect(elapsed).toBeLessThan(5000)
  })

  it('VW-65 structure: set / offsetOf / indexAt cost at most floor(log2 n) + 1 tree steps each', () => {
    const perOperation = (n: number): number => {
      const random = mulberry32(n)
      const cache = createSizeCache(n, 10)
      const before = inspectSizeCache(cache)
      expect(before).toEqual({ count: n, steps: 0 }) // construction is not a tree walk
      const OPS = 1000
      for (let i = 0; i < OPS; i++) {
        cache.set(Math.floor(random() * n), 1 + Math.floor(random() * 50))
        cache.offsetOf(Math.floor(random() * (n + 1)))
        cache.indexAt(random() * n * 10)
      }
      const after = inspectSizeCache(cache)
      if (!after) throw new Error('missing diagnostics')
      const bound = Math.floor(Math.log2(n)) + 1
      expect(after.steps).toBeLessThanOrEqual(3 * OPS * bound)
      return after.steps / (3 * OPS)
    }
    const small = perOperation(1_000)
    const large = perOperation(1_000_000)
    expect(small).toBeLessThanOrEqual(10)
    expect(large).toBeLessThanOrEqual(20)
    // 1000x more items costs about 2x the steps; a linear scan would cost about 1000x.
    expect(large / small).toBeLessThan(4)
  })

  it('VW-66 a full computeWindow + scrollToIndex pass on 1,000,000 items stays logarithmic', () => {
    const cache = createSizeCache(1_000_000, 24)
    cache.set(500_000, 480)
    const before = inspectSizeCache(cache)?.steps ?? 0
    const window = computeWindow({ count: 1_000_000, viewport: 720, scroll: 12_000_000, overscan: 5, sizes: cache })
    const target = scrollToIndex({ index: 999_999, align: 'end', viewport: 720, scroll: 0, sizes: cache })
    const spent = (inspectSizeCache(cache)?.steps ?? 0) - before
    expect(window).toEqual({ start: 499_995, end: 500_016, offsetStart: 11_999_880, totalSize: 24_000_456 })
    expect(target).toBe(24_000_456 - 720)
    expect(spent).toBeLessThanOrEqual(10 * 20)
  })
})
