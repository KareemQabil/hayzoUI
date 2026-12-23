/**
 * Adversarial tests added by the independent review of @hayzo/headless/range.
 * Same conventions as range.test.ts; IDs continue from RNG-28.
 */
import { describe, expect, test } from 'vitest'
import { createRange, type Dir, type RangeOptions, type RangeOrientation } from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const LAYOUTS: { dir: Dir; orientation: RangeOrientation; inverted: boolean }[] = []
for (const dir of ['rtl', 'ltr'] as const) {
  for (const orientation of ['horizontal', 'vertical'] as const) {
    for (const inverted of [false, true]) LAYOUTS.push({ dir, orientation, inverted })
  }
}

describe('range — review: direction symmetry', () => {
  test('RNG-29 seed 0x51de, 640 cases: the value under a thumb’s own position is that thumb’s value, in all eight layouts', () => {
    const random = mulberry32(0x51de)
    const steps = [1, 5, 0.5, 0.25, 0.1, 0.01, 0.001, 2.5]
    for (let i = 0; i < 640; i++) {
      const layout = LAYOUTS[i % LAYOUTS.length]!
      const step = steps[Math.floor(random() * steps.length)]!
      const min = Math.floor(random() * 200) - 100
      const count = 1 + Math.floor(random() * 400)
      // max is on a step in half the cases and between two steps in the other half.
      const max = min + count * step + (random() < 0.5 ? 0 : step / 2)
      const range = createRange({ ...layout, min, max, step })
      const k = Math.floor(random() * (range.steps + 1))
      const value = range.snap(min + k * step)
      expect(range.valueAt(range.positionOf(value)), JSON.stringify({ layout, min, max, step, value })).toBe(value)
      expect(range.positionOf(value)).toBeGreaterThanOrEqual(0)
      expect(range.positionOf(value)).toBeLessThanOrEqual(1)
    }
  })

  test('RNG-30 RTL is the exact mirror of LTR: mirrored positions, swapped horizontal arrows, identical everything else', () => {
    const base: RangeOptions = { min: -20, max: 60, step: 2.5 }
    const rtl = createRange({ ...base, dir: 'rtl' })
    const ltr = createRange({ ...base, dir: 'ltr' })
    for (const value of [-20, -17.5, 0, 12.5, 57.5, 60]) {
      expect(rtl.positionOf(value) + ltr.positionOf(value)).toBeCloseTo(1, 12)
      expect(rtl.percentOf(value)).toBe(ltr.percentOf(value))
    }
    for (const position of [0, 0.1, 0.33, 0.5, 0.875, 1]) expect(rtl.valueAt(position)).toBe(ltr.valueAt(1 - position))

    const values = [0, 30]
    const swap: Record<string, string> = { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']) {
      for (const shift of [false, true]) {
        for (const index of [0, 1]) {
          expect(rtl.key(values, index, { key, shift }), `${key} ${String(shift)} ${index}`).toEqual(ltr.key(values, index, { key: swap[key] ?? key, shift }))
        }
      }
    }
    // The fill is the same stretch of the track, seen from the other side.
    const a = rtl.fill(values)
    const b = ltr.fill(values)
    expect(a.from).toBeCloseTo(1 - b.to, 12)
    expect(a.to).toBeCloseTo(1 - b.from, 12)
  })

  test('RNG-31 in RTL the arrow that points at the maximum (ArrowLeft) increases, also at the edges of the scale', () => {
    const rtl = createRange({ min: 0, max: 3 })
    expect(rtl.key([3], 0, { key: 'ArrowLeft' }).values).toEqual([3]) // already at the left end = maximum
    expect(rtl.key([3], 0, { key: 'ArrowRight' }).values).toEqual([2])
    expect(rtl.key([0], 0, { key: 'ArrowRight' }).values).toEqual([0]) // already at the right end = minimum
    expect(rtl.key([0], 0, { key: 'ArrowLeft' }).values).toEqual([1])
    expect(rtl.positionOf(0)).toBe(1)
    expect(rtl.positionOf(3)).toBe(0)
  })
})

describe('range — review: extremes and odd input', () => {
  test('RNG-32 a step larger than the span leaves one reachable value; nothing moves and nothing is emitted', () => {
    const range = createRange({ min: 0, max: 1, step: 5 })
    expect([range.steps, range.max]).toEqual([0, 0])
    expect(range.valueAt(0)).toBe(0)
    expect(range.valueAt(1)).toBe(0)
    const state = range.initial([0.7])
    expect(state.values).toEqual([0])
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'End', 'Home', 'PageDown']) {
      const result = range.reduce(state, { type: 'key', index: 0, key: { key } })
      expect(result.state.values).toEqual([0])
      expect(result.effects).toEqual([])
    }
  })

  test('RNG-33 values far outside the scale, the largest and smallest doubles, -0 and infinities clamp without throwing', () => {
    const range = createRange({ dir: 'ltr' })
    expect([1e21, Number.MAX_VALUE, Number.POSITIVE_INFINITY].map(range.snap)).toEqual([100, 100, 100])
    expect([-1e21, -Number.MAX_VALUE, Number.NEGATIVE_INFINITY, Number.NaN].map(range.snap)).toEqual([0, 0, 0, 0])
    expect([Number.MIN_VALUE, 1e-7, 0.49999999999999994].map(range.snap)).toEqual([0, 0, 0])
    expect(Object.is(range.snap(-0), 0)).toBe(true)
    expect(range.normalize([Number.NaN, 1e300, -1e300, 50.5])).toEqual([0, 0, 51, 100])
  })

  test('RNG-34 a 0.0000001 step is still exact: three presses from 0 give 3e-7, and ten million steps are counted', () => {
    const range = createRange({ min: 0, max: 1, step: 1e-7, dir: 'ltr' })
    expect(range.steps).toBe(10_000_000)
    let values = [0]
    for (let i = 0; i < 3; i++) values = range.key(values, 0, { key: 'ArrowRight' }).values
    expect(values).toEqual([3e-7])
    expect(range.key([1], 0, { key: 'ArrowLeft' }).values).toEqual([0.9999999])
    expect(range.snap(0.00000035)).toBe(4e-7) // ties go up, decided on integers
  })

  test('RNG-35 no thumbs at all is a valid state: every query answers and every action is a no-op', () => {
    const range = createRange()
    const state = range.initial([])
    expect(state.values).toEqual([])
    expect(range.thumbs([])).toEqual([])
    expect(range.fill([])).toEqual({ from: 0, to: 0 })
    expect(range.nearestThumb([], 40)).toBe(-1)
    expect(range.key([], 0, { key: 'End' })).toEqual({ values: [], index: 0, handled: false })
    for (const action of [
      { type: 'pointerDown', position: 0.5 } as const,
      { type: 'pointerMove', position: 0.5 } as const,
      { type: 'pointerUp' } as const,
      { type: 'key', index: 0, key: { key: 'ArrowUp' } } as const,
      { type: 'focus', index: 0 } as const,
      { type: 'blur' } as const,
    ]) {
      expect(range.reduce(state, action)).toEqual({ state, effects: [] })
    }
  })

  test('RNG-36 a thumb index that is not a whole number in range is ignored by focus and by keys', () => {
    const range = createRange()
    const state = range.initial([10, 20])
    for (const index of [0.5, -1, 2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(range.reduce(state, { type: 'focus', index }).state, String(index)).toBe(state)
      const key = range.reduce(state, { type: 'key', index, key: { key: 'End' } })
      expect(key.state).toBe(state)
      expect(key.effects).toEqual([])
    }
    expect(range.reduce(state, { type: 'focus', index: 1 }).state.active).toBe(1)
  })

  test('RNG-37 fewer thumbs pushed in during a drag: the drag of a thumb that no longer exists ends, without effects', () => {
    const range = createRange({ dir: 'ltr' })
    const dragging = range.reduce(range.initial([10, 90]), { type: 'pointerDown', position: 0.9 }).state
    expect(dragging).toMatchObject({ active: 1, dragging: true })

    const fewer = range.reduce(dragging, { type: 'setValues', values: [5] })
    expect(fewer.effects).toEqual([])
    expect(fewer.state).toEqual({ values: [5], active: null, dragging: false })
    expect(range.reduce(fewer.state, { type: 'pointerMove', position: 0.5 })).toEqual({ state: fewer.state, effects: [] })
    expect(range.reduce(fewer.state, { type: 'pointerUp' })).toEqual({ state: fewer.state, effects: [] })

    // The active thumb survives when it still exists.
    const first = range.reduce(range.initial([10, 90]), { type: 'pointerDown', position: 0.1 }).state
    expect(range.reduce(first, { type: 'setValues', values: [30] }).state).toEqual({ values: [30], active: 0, dragging: true })
  })

  test('RNG-38 repeating an operation changes nothing more: normalize is idempotent and a key at the end keeps the state object', () => {
    const random = mulberry32(0x1de0)
    const range = createRange({ min: -5, max: 5, step: 0.25, minDistance: 1, dir: 'ltr' })
    for (let i = 0; i < 200; i++) {
      const raw = Array.from({ length: 1 + Math.floor(random() * 4) }, () => random() * 14 - 7)
      const once = range.normalize(raw)
      expect(range.normalize(once)).toEqual(once)
      expect([...once].sort((a, b) => a - b)).toEqual(once)
    }
    const atEnd = range.initial([5])
    expect(range.reduce(atEnd, { type: 'key', index: 0, key: { key: 'End' } })).toEqual({ state: { ...atEnd, active: 0 }, effects: [] })
    const focused = range.reduce(atEnd, { type: 'focus', index: 0 }).state
    expect(range.reduce(focused, { type: 'key', index: 0, key: { key: 'ArrowRight' } }).state).toBe(focused)
    expect(range.reduce(focused, { type: 'setValues', values: [5] }).state).toBe(focused)
  })
})
