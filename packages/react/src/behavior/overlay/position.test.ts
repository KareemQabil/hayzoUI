import { describe, expect, test } from 'vitest'
import { computePosition, parsePlacement, physicalSide, positionStyle, type Direction, type Placement, type PositionInput, type PositionResult, type Side } from './position'

/** mulberry32: small, fast, deterministic. Fixed seed so every run checks the same cases. */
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

const SIDES: Side[] = ['block-start', 'block-end', 'inline-start', 'inline-end']
const PLACEMENTS: Placement[] = SIDES.flatMap((s) => [s, `${s}-start`, `${s}-end`] as Placement[])
const OPPOSITE: Record<Side, Side> = { 'block-start': 'block-end', 'block-end': 'block-start', 'inline-start': 'inline-end', 'inline-end': 'inline-start' }
const CASES = 1000

/** Integer inputs; the anchor is inside the viewport padding box (an on-screen trigger) unless `offscreen`. */
function* cases(seed: number, dir: Direction, offscreen = false): Generator<PositionInput> {
  const r = rng(seed)
  const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1))
  for (let i = 0; i < CASES; i++) {
    const viewport = { x: int(0, 40), y: int(0, 40), width: int(200, 1200), height: int(200, 900) }
    const padding = int(0, 16)
    const width = int(0, 200)
    const height = int(0, 80)
    const anchor = offscreen
      ? { x: int(-400, viewport.width + 400), y: int(-400, viewport.height + 400), width, height }
      : { x: int(viewport.x + padding, Math.max(viewport.x + padding, viewport.x + viewport.width - padding - width)), y: int(viewport.y + padding, Math.max(viewport.y + padding, viewport.y + viewport.height - padding - height)), width, height }
    yield { anchor, floating: { width: int(0, 500), height: int(0, 1200) }, viewport, placement: PLACEMENTS[int(0, PLACEMENTS.length - 1)]!, dir, offset: int(0, 12), padding, arrowPadding: int(0, 12) }
  }
}

/** Naive model 1: the algorithm as it was before available space, maxHeight and matchAnchorWidth existed. */
function legacy(input: PositionInput): Pick<PositionResult, 'x' | 'y' | 'placement' | 'arrow'> {
  const { anchor: a, floating: f, viewport: v, dir } = input
  const offset = input.offset ?? 0
  const padding = input.padding ?? 0
  const { side: preferred, align } = parsePlacement(input.placement)
  const room = (side: Side) => {
    const p = physicalSide(side, dir)
    return p === 'top' ? a.y - v.y - padding - offset : p === 'bottom' ? v.y + v.height - padding - (a.y + a.height) - offset : p === 'left' ? a.x - v.x - padding - offset : v.x + v.width - padding - (a.x + a.width) - offset
  }
  const need = (side: Side) => (side.startsWith('block') ? f.height : f.width)
  let side = preferred
  if (room(preferred) < need(preferred) && (room(OPPOSITE[preferred]) >= need(preferred) || room(OPPOSITE[preferred]) > room(preferred))) side = OPPOSITE[preferred]
  const p = physicalSide(side, dir)
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
  let x = 0
  let y = 0
  if (p === 'top' || p === 'bottom') {
    y = p === 'top' ? a.y - offset - f.height : a.y + a.height + offset
    x = align === null ? a.x + a.width / 2 - f.width / 2 : (align === 'start') === (dir === 'ltr') ? a.x : a.x + a.width - f.width
    const min = v.x + padding
    const max = v.x + v.width - padding - f.width
    x = max < min ? (dir === 'rtl' ? max : min) : clamp(x, min, max)
  } else {
    x = p === 'left' ? a.x - offset - f.width : a.x + a.width + offset
    y = align === null ? a.y + a.height / 2 - f.height / 2 : align === 'start' ? a.y : a.y + a.height - f.height
    const min = v.y + padding
    const max = v.y + v.height - padding - f.height
    y = max < min ? min : clamp(y, min, max)
  }
  const ap = input.arrowPadding ?? 0
  const arrow = p === 'top' || p === 'bottom' ? { x: clamp(a.x + a.width / 2 - x, Math.min(ap, f.width / 2), Math.max(f.width - ap, f.width / 2)) } : { y: clamp(a.y + a.height / 2 - y, Math.min(ap, f.height / 2), Math.max(f.height - ap, f.height / 2)) }
  return { x, y, placement: (align ? `${side}-${align}` : side) as Placement, arrow }
}

/** Naive model 2: room on the final side by interval arithmetic — from the anchor edge (plus offset) to the padded viewport edge. */
function available(input: PositionInput, finalPlacement: Placement): { height: number; width: number } {
  const { anchor: a, viewport: v, dir } = input
  const offset = input.offset ?? 0
  const padding = input.padding ?? 0
  const top = v.y + padding
  const bottom = v.y + v.height - padding
  const left = v.x + padding
  const right = v.x + v.width - padding
  const p = physicalSide(parsePlacement(finalPlacement).side, dir)
  const main = p === 'top' ? a.y - offset - top : p === 'bottom' ? bottom - (a.y + a.height + offset) : p === 'left' ? a.x - offset - left : right - (a.x + a.width + offset)
  const vertical = p === 'top' || p === 'bottom'
  return { height: Math.max(0, vertical ? main : bottom - top), width: Math.max(0, vertical ? right - left : main) }
}

const mirror = (input: PositionInput): PositionInput => ({ ...input, dir: input.dir === 'ltr' ? 'rtl' : 'ltr', anchor: { ...input.anchor, x: 2 * input.viewport.x + input.viewport.width - input.anchor.x - input.anchor.width } })

const VIEW = { x: 0, y: 0, width: 1000, height: 800 }
const base: Omit<PositionInput, 'placement' | 'dir'> = { anchor: { x: 400, y: 500, width: 200, height: 40 }, floating: { width: 260, height: 600 }, viewport: VIEW, offset: 4, padding: 8 }

describe('anchored position — available space, maxHeight, matchAnchorWidth', () => {
  test('APOS-01 without the new options, x / y / placement / arrow are exactly what they were (seed 20261223, 1000 cases × ltr/rtl, on- and off-screen anchors)', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      for (const offscreen of [false, true]) {
        for (const input of cases(20261223, dir, offscreen)) {
          const { x, y, placement, arrow } = computePosition(input)
          expect({ x, y, placement, arrow }, JSON.stringify(input)).toEqual(legacy(input))
        }
      }
    }
  })

  test('APOS-02 availableHeight / availableWidth are the room on the final side, from the anchor edge to the padded viewport edge', () => {
    // Below the anchor: 800 − 8 − (500 + 40) − 4 = 248; the cross axis is the padded viewport width.
    const below = computePosition({ ...base, floating: { width: 260, height: 100 }, placement: 'block-end-start', dir: 'rtl' })
    expect([below.placement, below.availableHeight, below.availableWidth]).toEqual(['block-end-start', 248, 984])
    // Above: 500 − 8 − 4 = 488.
    const above = computePosition({ ...base, floating: { width: 260, height: 100 }, placement: 'block-start', dir: 'rtl' })
    expect([above.placement, above.availableHeight, above.availableWidth]).toEqual(['block-start', 488, 984])
    // inline-start is the RIGHT side in RTL: 1000 − 8 − 600 − 4 = 388; in LTR it is the left side: 400 − 8 − 4 = 388.
    const startRtl = computePosition({ ...base, anchor: { ...base.anchor, x: 300 }, floating: { width: 100, height: 100 }, placement: 'inline-start', dir: 'rtl' })
    expect([startRtl.placement, startRtl.availableWidth, startRtl.availableHeight]).toEqual(['inline-start', 488, 784])
    const startLtr = computePosition({ ...base, anchor: { ...base.anchor, x: 300 }, floating: { width: 100, height: 100 }, placement: 'inline-start', dir: 'ltr' })
    expect([startLtr.placement, startLtr.availableWidth, startLtr.availableHeight]).toEqual(['inline-start', 288, 784])
  })

  test('APOS-03 after a flip the available space is the room of the side it flipped to', () => {
    // 600 tall does not fit below (248) and not above (488); above has more room, so it flips and reports 488.
    const flipped = computePosition({ ...base, placement: 'block-end-start', dir: 'rtl' })
    expect([flipped.placement, flipped.availableHeight]).toEqual(['block-start-start', 488])
  })

  test('APOS-04 maxHeight: the cap decides the fit, the result is min(cap, room), and a list placed above hangs from the anchor at its capped height', () => {
    // A 600px list capped at 240 fits below (248): no flip, max-height 240.
    const capped = computePosition({ ...base, placement: 'block-end-start', dir: 'rtl', maxHeight: 240 })
    expect([capped.placement, capped.maxHeight, capped.y]).toEqual(['block-end-start', 240, 544])
    // Capped at 400 it does not fit below (248) but fits above (488): flips; its bottom edge sits 4px above the anchor.
    const above = computePosition({ ...base, placement: 'block-end-start', dir: 'rtl', maxHeight: 400 })
    expect([above.placement, above.maxHeight, above.y]).toEqual(['block-start-start', 400, 500 - 4 - 400])
    // Infinity = as tall as the room allows: neither side fits 600, the roomier one wins and limits it to 488.
    const free = computePosition({ ...base, placement: 'block-end-start', dir: 'rtl', maxHeight: Infinity })
    expect([free.placement, free.maxHeight, free.y]).toEqual(['block-start-start', 488, 8])
    // A short list is not stretched: the cap is a maximum, the position uses its own height.
    const short = computePosition({ ...base, floating: { width: 260, height: 90 }, placement: 'block-start', dir: 'ltr', maxHeight: 320 })
    expect([short.maxHeight, short.y]).toEqual([320, 500 - 4 - 90])
    // Without the option nothing is reported.
    expect('maxHeight' in computePosition({ ...base, placement: 'block-end', dir: 'ltr' })).toBe(false)
  })

  test('APOS-05 matchAnchorWidth: true gives the anchor width and aligns both edges in LTR and RTL; "min" only sets a minimum', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      for (const placement of ['block-end', 'block-end-start', 'block-end-end', 'block-start-start'] as const) {
        const r = computePosition({ ...base, floating: { width: 90, height: 100 }, placement, dir, matchAnchorWidth: true })
        expect([r.width, r.x, r.minWidth], `${dir} ${placement}`).toEqual([200, 400, undefined])
      }
    }
    // A wide list in "min" mode keeps its own width and still aligns to the reading-start edge: right edges meet in RTL.
    const wide = computePosition({ ...base, floating: { width: 320, height: 100 }, placement: 'block-end-start', dir: 'rtl', matchAnchorWidth: 'min' })
    expect([wide.minWidth, wide.width, wide.x]).toEqual([200, undefined, 400 + 200 - 320])
    // A narrow list in "min" mode is positioned as if it already had the anchor width.
    const narrow = computePosition({ ...base, floating: { width: 90, height: 100 }, placement: 'block-end-end', dir: 'rtl', matchAnchorWidth: 'min' })
    expect([narrow.minWidth, narrow.x]).toEqual([200, 400])
    const none = computePosition({ ...base, placement: 'block-end', dir: 'ltr' })
    expect(['width' in none, 'minWidth' in none]).toEqual([false, false])
  })

  test('APOS-06 property (seed 4242, 1000 cases × ltr/rtl): the room matches the interval model, the cap is honoured, and a capped list stays inside the padded viewport on its main axis', () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      let i = 0
      for (const input of cases(4242, dir)) {
        const cap = [Infinity, 320, 120, 0][i % 4]!
        const match = ([undefined, true, 'min'] as const)[i++ % 3]
        const withOptions: PositionInput = { ...input, maxHeight: cap, matchAnchorWidth: match }
        const r = computePosition(withOptions)
        const label = JSON.stringify(withOptions)
        const model = available(withOptions, r.placement)
        expect([r.availableHeight, r.availableWidth], label).toEqual([model.height, model.width])
        expect(r.maxHeight, label).toBe(Math.min(cap, model.height))
        const { side } = parsePlacement(r.placement)
        if (side.startsWith('block')) {
          const height = Math.min(input.floating.height, r.maxHeight!)
          const top = input.viewport.y + input.padding!
          const bottom = input.viewport.y + input.viewport.height - input.padding!
          expect(r.y, label).toBeGreaterThanOrEqual(top)
          expect(r.y + height, label).toBeLessThanOrEqual(bottom)
        }
        if (match === true) expect(r.width, label).toBe(input.anchor.width)
        if (match === 'min') expect(r.minWidth, label).toBe(input.anchor.width)
      }
    }
  })

  test('APOS-07 property (seed 77, 1000 cases): RTL is the mirror image of LTR for the new outputs too', () => {
    let i = 0
    for (const input of cases(77, 'ltr')) {
      const options = { maxHeight: [Infinity, 200][i % 2]!, matchAnchorWidth: ([undefined, true, 'min'] as const)[i++ % 3] }
      const ltr = computePosition({ ...input, ...options })
      const rtl = computePosition({ ...mirror(input), ...options })
      const label = JSON.stringify(input)
      expect([rtl.placement, rtl.y, rtl.availableHeight, rtl.availableWidth, rtl.maxHeight, rtl.width, rtl.minWidth], label).toEqual([ltr.placement, ltr.y, ltr.availableHeight, ltr.availableWidth, ltr.maxHeight, ltr.width, ltr.minWidth])
      const width = options.matchAnchorWidth === true ? input.anchor.width : options.matchAnchorWidth === 'min' ? Math.max(input.floating.width, input.anchor.width) : input.floating.width
      expect(rtl.x, label).toBe(2 * input.viewport.x + input.viewport.width - ltr.x - width)
    }
  })

  test('APOS-08 failure cases: an anchor outside the viewport reports zero room, never a negative size; a negative cap is zero', () => {
    const away = computePosition({ anchor: { x: 100, y: 2000, width: 50, height: 20 }, floating: { width: 80, height: 60 }, viewport: { x: 0, y: 0, width: 300, height: 300 }, placement: 'block-end', dir: 'ltr', padding: 8, maxHeight: Infinity })
    expect(away.placement).toBe('block-start') // the only side with room
    expect(away.availableHeight).toBeGreaterThan(0)
    const none = computePosition({ anchor: { x: 100, y: 2000, width: 50, height: 20 }, floating: { width: 80, height: 60 }, viewport: { x: 0, y: 0, width: 300, height: 300 }, placement: 'inline-end', dir: 'ltr', padding: 200, maxHeight: Infinity })
    expect([none.availableHeight, none.availableWidth, none.maxHeight].every((n) => n! >= 0)).toBe(true)
    expect(none.availableHeight).toBe(0)
    expect(computePosition({ ...base, placement: 'block-end', dir: 'ltr', maxHeight: -5 }).maxHeight).toBe(0)
    for (const input of cases(9, 'rtl', true)) {
      const r = computePosition({ ...input, maxHeight: Infinity })
      expect(Math.min(r.availableHeight, r.availableWidth, r.maxHeight!), JSON.stringify(input)).toBeGreaterThanOrEqual(0)
    }
  })

  test('APOS-09 positionStyle writes left/top always, and width / min-width / max-height only when the result carries them', () => {
    // 600 tall fits neither side; it flips above (more room) and, with no cap, overflows the top: 500 − 4 − 600.
    expect(positionStyle(computePosition({ ...base, placement: 'block-end-start', dir: 'ltr' }))).toEqual({ left: 400, top: -104 })
    expect(positionStyle(computePosition({ ...base, placement: 'block-end-start', dir: 'ltr', maxHeight: 240, matchAnchorWidth: true }))).toEqual({ left: 400, top: 544, width: 200, maxHeight: 240 })
    expect(positionStyle(computePosition({ ...base, floating: { width: 90, height: 50 }, placement: 'block-end-start', dir: 'ltr', matchAnchorWidth: 'min' }))).toEqual({ left: 400, top: 544, minWidth: 200 })
  })
})
