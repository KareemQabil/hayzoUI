import { describe, expect, test } from 'vitest'
import { RangeUsageError, createRange, type RangeOptions } from './index'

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

const errorCode = (run: () => unknown): string => {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(RangeUsageError)
    expect((error as RangeUsageError).fix.length).toBeGreaterThan(0)
    return (error as RangeUsageError).code
  }
  return 'no error'
}

describe('range — smallest usage', () => {
  test('RNG-01 the README snippet: zero options is a 0…100 slider in RTL, minimum on the right', () => {
    const range = createRange()

    expect(range.valueAt(0.25)).toBe(75) // a quarter of the way from the LEFT edge
    expect(range.positionOf(0)).toBe(1) // the minimum is at the right edge
    expect(range.key([50], 0, { key: 'ArrowLeft' }).values).toEqual([51]) // toward the maximum
  })
})

describe('range — value and position', () => {
  test('RNG-02 LTR horizontal: position 0 is the minimum and values snap to the nearest step', () => {
    const range = createRange({ dir: 'ltr', min: 0, max: 100, step: 5 })
    expect(range.valueAt(0)).toBe(0)
    expect(range.valueAt(1)).toBe(100)
    expect(range.valueAt(0.33)).toBe(35)
    expect(range.valueAt(0.32)).toBe(30)
    expect(range.positionOf(25)).toBe(0.25)
    expect(range.snap(12.4)).toBe(10)
    expect(range.snap(12.5)).toBe(15) // ties go up
  })

  test('RNG-03 RTL horizontal mirrors positions but not percentages: percent is always measured from the minimum', () => {
    const rtl = createRange({ dir: 'rtl' })
    const ltr = createRange({ dir: 'ltr' })
    for (const value of [0, 10, 50, 90, 100]) {
      expect(rtl.percentOf(value)).toBe(ltr.percentOf(value))
      expect(rtl.positionOf(value)).toBeCloseTo(1 - ltr.positionOf(value), 12)
      expect(rtl.valueAt(rtl.positionOf(value))).toBe(value)
    }
  })

  test('RNG-04 vertical: the minimum is at the bottom in both directions; inverted puts it at the top', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      const up = createRange({ dir, orientation: 'vertical' })
      expect(up.positionOf(0)).toBe(1) // position is measured from the top
      expect(up.valueAt(0)).toBe(100)
      const down = createRange({ dir, orientation: 'vertical', inverted: true })
      expect(down.positionOf(0)).toBe(0)
      expect(down.valueAt(0.2)).toBe(20)
    }
  })

  test('RNG-05 inverted horizontal flips the axis: RTL inverted has the minimum on the left again', () => {
    const range = createRange({ dir: 'rtl', inverted: true })
    expect(range.positionOf(0)).toBe(0)
    expect(range.valueAt(0.25)).toBe(25)
    expect(createRange({ dir: 'ltr', inverted: true }).valueAt(0.25)).toBe(75)
  })

  test('RNG-06 pointer positions outside the track and NaN are clamped, never thrown', () => {
    const range = createRange({ dir: 'ltr' })
    expect(range.valueAt(-3)).toBe(0)
    expect(range.valueAt(7)).toBe(100)
    expect(range.valueAt(Number.NaN)).toBe(0)
    expect(range.snap(Number.NaN)).toBe(0)
    expect(range.snap(Infinity)).toBe(100)
    expect(range.snap(-Infinity)).toBe(0)
    expect(range.snap(1e9)).toBe(100)
  })

  test('RNG-07 a maximum that is not on a step is not reachable: the last step below it is the top', () => {
    const range = createRange({ dir: 'ltr', min: 0, max: 10, step: 3 })
    expect(range.steps).toBe(3)
    expect(range.max).toBe(9)
    expect(range.valueAt(1)).toBe(9)
    expect(range.key([9], 0, { key: 'End' }).values).toEqual([9])
    expect(range.percentOf(9)).toBeCloseTo(0.9, 12) // the track still spans 0…10
  })
})

describe('range — exact decimal steps', () => {
  test('RNG-08 stepping 0.1 three times from 0 is exactly 0.3, not 0.30000000000000004', () => {
    const range = createRange({ dir: 'ltr', min: 0, max: 1, step: 0.1 })
    let values = [0]
    for (let i = 0; i < 3; i++) values = range.key(values, 0, { key: 'ArrowUp' }).values
    expect(values).toEqual([0.3])
    expect(0.1 + 0.1 + 0.1).not.toBe(0.3) // what plain float addition would have produced
    const all = Array.from({ length: 11 }, (_, k) => range.valueAt(k / 10))
    expect(all).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
  })

  test('RNG-09 a decimal minimum and step stay exact across the whole range and back', () => {
    const range = createRange({ dir: 'ltr', min: -1.25, max: 1.25, step: 0.05 })
    expect(range.steps).toBe(50)
    let values = [-1.25]
    for (let i = 0; i < 50; i++) values = range.key(values, 0, { key: 'ArrowRight' }).values
    expect(values).toEqual([1.25])
    for (let i = 0; i < 37; i++) values = range.key(values, 0, { key: 'ArrowLeft' }).values
    expect(values).toEqual([-0.6])
  })

  test('RNG-10 seed 0x5eed, 600 cases: every reachable value equals the decimal built from integers', () => {
    const random = mulberry32(0x5eed)
    for (let i = 0; i < 600; i++) {
      const digits = Math.floor(random() * 5) // 0…4 fraction digits
      const unit = 10 ** digits
      const minInt = Math.floor(random() * 2000) - 1000
      const stepInt = 1 + Math.floor(random() * 250)
      const count = 1 + Math.floor(random() * 400)
      const asNumber = (int: number): number => {
        const sign = int < 0 ? '-' : ''
        const text = String(Math.abs(int)).padStart(digits + 1, '0')
        return Number(digits === 0 ? `${sign}${text}` : `${sign}${text.slice(0, -digits)}.${text.slice(-digits)}`)
      }
      const min = asNumber(minInt)
      const max = asNumber(minInt + stepInt * count)
      const step = asNumber(stepInt)
      const range = createRange({ dir: 'ltr', min, max, step })
      const where = `min=${min} max=${max} step=${step} (1/${unit})`
      expect(range.steps, where).toBe(count)
      const k = Math.floor(random() * (count + 1))
      const expected = asNumber(minInt + stepInt * k)
      expect(range.snap(expected), where).toBe(expected)
      // Walk there with the keyboard from the minimum in large and small steps.
      let values = [min]
      for (let n = 0; n < Math.floor(k / 10); n++) values = range.key(values, 0, { key: 'PageUp' }).values
      for (let n = 0; n < k % 10; n++) values = range.key(values, 0, { key: 'ArrowUp' }).values
      expect(values[0], where).toBe(expected)
    }
  })
})

describe('range — keyboard', () => {
  test('RNG-11 RTL at 50, step 1 (the corpus slider case): ArrowLeft 51, ArrowRight 49, ArrowUp 51, PageUp above 51, Home the minimum', () => {
    const range = createRange({ dir: 'rtl' })
    const press = (key: string) => range.key([50], 0, { key }).values[0]!
    expect(press('ArrowLeft')).toBe(51)
    expect(press('ArrowRight')).toBe(49)
    expect(press('ArrowUp')).toBe(51)
    expect(press('ArrowDown')).toBe(49)
    expect(press('PageUp')).toBeGreaterThan(51)
    expect(press('PageDown')).toBeLessThan(49)
    expect(press('Home')).toBe(0)
    expect(press('End')).toBe(100)
  })

  test('RNG-12 LTR mirrors only the horizontal arrows; the other six keys mean the same in both directions', () => {
    const ltr = createRange({ dir: 'ltr' })
    const rtl = createRange({ dir: 'rtl' })
    expect(ltr.key([50], 0, { key: 'ArrowRight' }).values).toEqual([51])
    expect(ltr.key([50], 0, { key: 'ArrowLeft' }).values).toEqual([49])
    for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']) {
      expect(ltr.key([50], 0, { key }).values, key).toEqual(rtl.key([50], 0, { key }).values)
    }
  })

  test('RNG-13 PageUp / PageDown and Shift+arrow use the large step (default 10 steps, or the option)', () => {
    const range = createRange({ dir: 'rtl', step: 2 })
    expect(range.key([50], 0, { key: 'PageUp' }).values).toEqual([70])
    expect(range.key([50], 0, { key: 'ArrowLeft', shift: true }).values).toEqual([70])
    const custom = createRange({ dir: 'rtl', step: 2, largeStep: 25 })
    expect(custom.key([50], 0, { key: 'PageDown' }).values).toEqual([24]) // 25 is 12.5 steps → 13 steps of 2
  })

  test('RNG-14 inverted flips the arrows of its own axis only; a vertical slider follows the text direction for horizontal arrows', () => {
    const inverted = createRange({ dir: 'rtl', inverted: true })
    expect(inverted.key([50], 0, { key: 'ArrowRight' }).values).toEqual([51]) // min is on the left again
    expect(inverted.key([50], 0, { key: 'ArrowUp' }).values).toEqual([51])
    const vertical = createRange({ dir: 'rtl', orientation: 'vertical', inverted: true })
    expect(vertical.key([50], 0, { key: 'ArrowUp' }).values).toEqual([49]) // the top is the minimum
    expect(vertical.key([50], 0, { key: 'ArrowLeft' }).values).toEqual([51])
    expect(createRange({ dir: 'ltr', orientation: 'vertical' }).key([50], 0, { key: 'ArrowLeft' }).values).toEqual([49])
  })

  test('RNG-15 keys stop at the ends, and keys that are not ours are reported as not handled', () => {
    const range = createRange({ dir: 'rtl' })
    expect(range.key([100], 0, { key: 'ArrowLeft' })).toEqual({ values: [100], index: 0, handled: true })
    expect(range.key([0], 0, { key: 'PageDown' })).toEqual({ values: [0], index: 0, handled: true })
    expect(range.key([50], 0, { key: 'a' }).handled).toBe(false)
    expect(range.key([50], 0, { key: 'ArrowLeft', alt: true }).handled).toBe(false)
    expect(range.key([50], 0, { key: 'ArrowLeft', ctrl: true }).handled).toBe(false)
    expect(range.key([50], 3, { key: 'ArrowLeft' }).handled).toBe(false) // no such thumb
    expect(range.keyIntent({ key: 'Tab' })).toBeNull()
  })
})

describe('range — several thumbs', () => {
  test('RNG-16 by default a thumb stops at its neighbour and cannot cross it', () => {
    const range = createRange({ dir: 'ltr' })
    expect(range.move([20, 60], 0, 90)).toEqual({ values: [60, 60], index: 0 })
    expect(range.move([20, 60], 1, 5)).toEqual({ values: [20, 20], index: 1 })
    expect(range.key([59, 60], 0, { key: 'PageUp' }).values).toEqual([60, 60])
  })

  test('RNG-17 minDistance keeps neighbours apart and narrows each thumb’s aria range', () => {
    const range = createRange({ dir: 'ltr', minDistance: 10 })
    expect(range.move([20, 60], 0, 90).values).toEqual([50, 60])
    expect(range.normalize([40, 42])).toEqual([40, 50])
    expect(range.normalize([95, 99])).toEqual([90, 100])
    expect(range.thumbs([20, 60]).map((t) => [t.min, t.max])).toEqual([[0, 50], [30, 100]])
  })

  test('RNG-18 crossing: swap lets a thumb pass and reports its new index', () => {
    const range = createRange({ dir: 'ltr', crossing: 'swap' })
    expect(range.move([20, 60], 0, 90)).toEqual({ values: [60, 90], index: 1 })
    expect(range.move([20, 60, 80], 2, 10)).toEqual({ values: [10, 20, 60], index: 0 })
    // Landing exactly on another thumb: the moving thumb is beyond it in its direction of travel.
    expect(range.move([20, 60], 0, 60)).toEqual({ values: [60, 60], index: 1 })
    expect(range.thumbs([20, 60]).map((t) => [t.min, t.max])).toEqual([[0, 100], [0, 100]])
  })

  test('RNG-19 RTL: the lower-bound thumb is the right-hand one, while thumb order (and tab order) stays lower bound first', () => {
    const range = createRange({ dir: 'rtl' })
    const [low, high] = range.thumbs([20, 60])
    expect([low!.value, high!.value]).toEqual([20, 60])
    expect(low!.position).toBeCloseTo(0.8, 12)
    expect(high!.position).toBeCloseTo(0.4, 12)
    expect(low!.position).toBeGreaterThan(high!.position)
    expect(range.fill([20, 60]).from).toBeCloseTo(0.4, 12)
    expect(range.fill([20, 60]).to).toBeCloseTo(0.8, 12)
    // One thumb: the fill runs from the minimum edge (the right) to the thumb.
    expect(range.fill([25])).toEqual({ from: 0.75, to: 1 })
  })

  test('RNG-20 a press grabs the nearest thumb; with stacked thumbs the side of the press decides', () => {
    const range = createRange({ dir: 'ltr' })
    expect(range.nearestThumb([20, 60], 35)).toBe(0)
    expect(range.nearestThumb([20, 60], 45)).toBe(1)
    expect(range.nearestThumb([50, 50], 70)).toBe(1)
    expect(range.nearestThumb([50, 50], 30)).toBe(0)
  })

  test('RNG-21 normalize snaps, clamps and sorts without touching the input', () => {
    const range = createRange({ dir: 'ltr', step: 5 })
    const input = Object.freeze([77, -20, 41.9, 500])
    expect(range.normalize(input)).toEqual([0, 40, 75, 100])
    expect(input).toEqual([77, -20, 41.9, 500])
  })

  test('RNG-22 seed 0xb10c, 700 moves: blocking thumbs match a naive clamp model and stay sorted', () => {
    const random = mulberry32(0xb10c)
    for (let round = 0; round < 70; round++) {
      const gap = Math.floor(random() * 4)
      const range = createRange({ dir: random() < 0.5 ? 'rtl' : 'ltr', min: 0, max: 60, step: 1, minDistance: gap })
      const count = 1 + Math.floor(random() * 4)
      let values = range.normalize(Array.from({ length: count }, () => Math.floor(random() * 61)))
      for (let step = 0; step < 10; step++) {
        const index = Math.floor(random() * count)
        const target = Math.floor(random() * 80) - 10
        const floor = index === 0 ? 0 : values[index - 1]! + gap
        const ceiling = index === count - 1 ? 60 : values[index + 1]! - gap
        const expected = [...values]
        expected[index] = floor > ceiling ? values[index]! : Math.max(floor, Math.min(ceiling, target))
        const moved = range.move(values, index, target)
        expect(moved.values, `gap=${gap} values=${values.join(',')} index=${index} target=${target}`).toEqual(expected)
        expect(moved.index).toBe(index)
        values = moved.values
        for (let i = 1; i < values.length; i++) expect(values[i]! - values[i - 1]!).toBeGreaterThanOrEqual(gap)
      }
    }
  })

  test('RNG-23 seed 0x5a9, 600 moves: swapping thumbs match "replace one value and sort"', () => {
    const random = mulberry32(0x5a9)
    const range = createRange({ dir: 'rtl', min: 0, max: 40, crossing: 'swap' })
    let values = [5, 20, 33]
    for (let step = 0; step < 600; step++) {
      const index = Math.floor(random() * values.length)
      const target = Math.floor(random() * 41)
      const naive = values.map((v, i) => (i === index ? target : v)).sort((a, b) => a - b)
      const moved = range.move(values, index, target)
      expect(moved.values).toEqual(naive)
      expect(moved.values[moved.index]).toBe(target)
      values = moved.values
    }
  })
})

describe('range — reducer, effects and errors', () => {
  test('RNG-24 a drag: press grabs the nearest thumb, moves report change, release commits once', () => {
    const range = createRange({ dir: 'rtl' })
    let state = range.initial([20, 60])
    const down = range.reduce(state, { type: 'pointerDown', position: 0.3 }) // 30 % from the left = value 70
    expect(down.state).toEqual({ values: [20, 70], active: 1, dragging: true })
    expect(down.effects).toEqual([{ type: 'focusThumb', index: 1 }, { type: 'change', values: [20, 70] }])
    state = down.state
    const move = range.reduce(state, { type: 'pointerMove', position: 0.1 })
    expect(move.state.values).toEqual([20, 90])
    const still = range.reduce(move.state, { type: 'pointerMove', position: 0.1 })
    expect(still.state).toBe(move.state)
    expect(still.effects).toEqual([])
    const up = range.reduce(move.state, { type: 'pointerUp' })
    expect(up.state.dragging).toBe(false)
    expect(up.effects).toEqual([{ type: 'commit', values: [20, 90] }])
    expect(range.reduce(up.state, { type: 'pointerMove', position: 0.9 }).state).toBe(up.state)
  })

  test('RNG-25 a key press changes and commits at once; a key that changes nothing emits nothing', () => {
    const range = createRange({ dir: 'rtl' })
    const state = range.initial([50])
    const pressed = range.reduce(state, { type: 'key', index: 0, key: { key: 'ArrowLeft' } })
    expect(pressed.state).toEqual({ values: [51], active: 0, dragging: false })
    expect(pressed.effects).toEqual([{ type: 'change', values: [51] }, { type: 'commit', values: [51] }])
    const top = range.initial([100])
    const focused = range.reduce(top, { type: 'focus', index: 0 }).state
    const atEnd = range.reduce(focused, { type: 'key', index: 0, key: { key: 'End' } })
    expect(atEnd.state).toBe(focused)
    expect(atEnd.effects).toEqual([])
    expect(range.reduce(state, { type: 'key', index: 0, key: { key: 'x' } }).state).toBe(state)
  })

  test('RNG-26 setValues from outside normalises and emits no effect; dragging a swapping thumb moves focus with it', () => {
    const range = createRange({ dir: 'ltr', crossing: 'swap' })
    const state = range.initial([20, 60])
    const set = range.reduce(state, { type: 'setValues', values: [90, 13.2] })
    expect(set.state.values).toEqual([13, 90])
    expect(set.effects).toEqual([])
    expect(range.reduce(set.state, { type: 'setValues', values: [13, 90] }).state).toBe(set.state)
    const down = range.reduce(state, { type: 'pointerDown', position: 0.22 }).state
    const crossed = range.reduce(down, { type: 'pointerMove', position: 0.8 })
    expect(crossed.state).toMatchObject({ values: [60, 80], active: 1 })
    expect(crossed.effects).toContainEqual({ type: 'focusThumb', index: 1 })
  })

  test('RNG-27 options that cannot describe a slider throw a typed error with a code and a fix', () => {
    expect(errorCode(() => createRange({ min: 10, max: 10 }))).toBe('INVALID_BOUNDS')
    expect(errorCode(() => createRange({ min: 0, max: Infinity }))).toBe('INVALID_BOUNDS')
    expect(errorCode(() => createRange({ step: 0 }))).toBe('INVALID_STEP')
    expect(errorCode(() => createRange({ step: -1 }))).toBe('INVALID_STEP')
    expect(errorCode(() => createRange({ step: Number.NaN }))).toBe('INVALID_STEP')
    expect(errorCode(() => createRange({ min: 0, max: 1e30, step: 1e-5 }))).toBe('TOO_MANY_STEPS')
  })

  test('RNG-28 budget: 20,000 pointer positions on a 0.01-step slider in well under two seconds', () => {
    const options: RangeOptions = { dir: 'rtl', min: 0, max: 1000, step: 0.01 }
    const range = createRange(options)
    const started = performance.now()
    let state = range.reduce(range.initial([250, 750]), { type: 'pointerDown', position: 0.5 }).state
    for (let i = 0; i < 20000; i++) state = range.reduce(state, { type: 'pointerMove', position: (i % 1000) / 1000 }).state
    expect(state.values).toHaveLength(2)
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
