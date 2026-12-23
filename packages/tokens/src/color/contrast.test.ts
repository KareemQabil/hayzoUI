import { describe, expect, test } from 'vitest'
import {
  ColorError,
  CONTRAST_ENHANCED,
  CONTRAST_MINIMUM,
  adjustToContrast,
  compositeOver,
  contrastRatio,
  meetsContrast,
  mixColors,
  parseColor,
  pickOnColor,
  relativeLuminance,
  toHex,
} from './index'

/** Deterministic PRNG (mulberry32). */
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

const randomHex = (random: () => number) => `#${[0, 0, 0].map(() => Math.floor(random() * 256).toString(16).padStart(2, '0')).join('')}`

/** Naive model written straight from the WCAG 2.2 definition, sharing no code with the implementation. */
function naiveContrast(foreground: string, background: string): number {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const a = luminance(foreground)
  const b = luminance(background)
  return a > b ? (a + 0.05) / (b + 0.05) : (b + 0.05) / (a + 0.05)
}

describe('@hayzo/tokens/color', () => {
  test('CON-01 README snippet: one import, one call — white on the brand blue is 7:1 and passes body text', () => {
    expect(contrastRatio('#FFFFFF', '#2457A6')).toBeGreaterThan(7)
    expect(meetsContrast('#FFFFFF', '#2457A6')).toBe(true)
  })

  test('CON-02 the fixed points of WCAG contrast: 21 for black on white, 1 for a colour on itself, symmetric', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 10)
    expect(contrastRatio('black', 'white')).toBeCloseTo(21, 10)
    expect(contrastRatio('#777777', '#777777')).toBe(1)
    expect(contrastRatio('#123456', '#FEDCBA')).toBeCloseTo(contrastRatio('#FEDCBA', '#123456'), 12)
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 12)
    expect(relativeLuminance('#000')).toBe(0)
  })

  test('CON-03 parses every hex form of the engine subset and the three computable keywords; rejects the rest as null', () => {
    expect(parseColor('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 })
    expect(parseColor('#ABCD')).toEqual({ r: 170, g: 187, b: 204, a: 221 / 255 })
    expect(parseColor(' #161C2A ')).toEqual({ r: 22, g: 28, b: 42, a: 1 })
    expect(parseColor('#161C2A73')?.a).toBeCloseTo(0x73 / 255, 12)
    expect(parseColor('Transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 })
    for (const bad of ['', '#12', '#12345', 'rgb(0,0,0)', 'currentColor', 'CanvasText', 'red', null, 7, undefined]) expect(parseColor(bad)).toBeNull()
  })

  test('CON-04 seed 20261223: 1000 random opaque pairs agree with a naive WCAG model, stay within 1–21 and are symmetric', () => {
    const random = mulberry32(20261223)
    for (let index = 0; index < 1000; index += 1) {
      const foreground = randomHex(random)
      const background = randomHex(random)
      const ratio = contrastRatio(foreground, background)
      expect(ratio).toBeCloseTo(naiveContrast(foreground, background), 10)
      expect(ratio).toBeGreaterThanOrEqual(1)
      expect(ratio).toBeLessThanOrEqual(21)
      expect(contrastRatio(background, foreground)).toBeCloseTo(ratio, 10)
    }
  })

  test('CON-05 a translucent foreground is composited first; a translucent background is a coded error with a fix', () => {
    expect(toHex(compositeOver('#00000080', '#FFFFFF'))).toBe('#7F7F7F')
    expect(contrastRatio('#00000080', '#FFFFFF')).toBeCloseTo(contrastRatio('#7F7F7F', '#FFFFFF'), 1)
    expect(contrastRatio('transparent', '#123456')).toBe(1)
    let error: unknown
    try { contrastRatio('#000000', '#FFFFFF80') } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(ColorError)
    expect((error as ColorError).code).toBe('TRANSLUCENT_BACKGROUND')
    expect((error as ColorError).message).toMatch(/compositeOver/)
  })

  test('CON-06 an uncomputable colour is INVALID_COLOR and the message names the accepted forms', () => {
    for (const bad of ['CanvasText', 'currentColor', 'rgb(1 2 3)', '#GGGGGG']) {
      let error: unknown
      try { contrastRatio(bad, '#FFFFFF') } catch (caught) { error = caught }
      expect((error as ColorError).code).toBe('INVALID_COLOR')
      expect((error as ColorError).message).toMatch(/hex colour/)
      expect((error as ColorError).received).toBe(bad)
    }
  })

  test('CON-07 thresholds: 4.5 text, 3 large text and UI boundaries; enhanced 7 / 4.5 / 4.5', () => {
    expect(CONTRAST_MINIMUM).toEqual({ text: 4.5, large: 3, ui: 3 })
    expect(CONTRAST_ENHANCED).toEqual({ text: 7, large: 4.5, ui: 4.5 })
    // #767676 on white is the well-known 4.54:1 boundary grey; #777777 is 4.48:1.
    expect(meetsContrast('#767676', '#FFFFFF', 'text')).toBe(true)
    expect(meetsContrast('#777777', '#FFFFFF', 'text')).toBe(false)
    expect(meetsContrast('#777777', '#FFFFFF', 'large')).toBe(true)
    expect(meetsContrast('#777777', '#FFFFFF', 'ui')).toBe(true)
    expect(meetsContrast('#777777', '#FFFFFF', 7)).toBe(false)
  })

  test('CON-08 seed 4242: for 1000 random backgrounds white or black always reaches 4.5:1 and the better one is chosen', () => {
    const random = mulberry32(4242)
    for (let index = 0; index < 1000; index += 1) {
      const background = randomHex(random)
      const choice = pickOnColor(background)
      const expected = Math.max(naiveContrast('#ffffff', background), naiveContrast('#000000', background))
      expect(choice.ratio).toBeCloseTo(expected, 10)
      expect(choice.meets).toBe(true)
      expect(['#FFFFFF', '#000000']).toContain(choice.color)
    }
  })

  test('CON-09 pickOnColor takes the worst case across several backgrounds and reports when nothing reaches the minimum', () => {
    const both = pickOnColor(['#2457A6', '#1D4787'], { candidates: ['#FFFFFF', '#161C2A'] })
    expect(both).toMatchObject({ color: '#FFFFFF', meets: true })
    const impossible = pickOnColor(['#000000', '#FFFFFF'])
    expect(impossible.meets).toBe(false)
    expect(impossible.ratio).toBe(1)
    expect(() => pickOnColor([])).toThrowError(ColorError)
  })

  test('CON-10 seed 9001: 600 random colours are moved to at least the asked ratio on a light and on a dark surface, and unchanged when already there', () => {
    const random = mulberry32(9001)
    for (let index = 0; index < 600; index += 1) {
      const color = randomHex(random)
      for (const [surfaces, minimum] of [[['#FFFFFF', '#EDEFF3'], 4.5], [['#0F131C', '#232A3A'], 4.5], [['#FFFFFF'], 7], [['#171C28'], 3]] as const) {
        const result = adjustToContrast(color, surfaces, minimum)
        expect(result.meets, `${color} on ${surfaces.join('/')}`).toBe(true)
        expect(Math.min(...surfaces.map((surface) => naiveContrast(result.color.toLowerCase(), surface.toLowerCase())))).toBeGreaterThanOrEqual(minimum)
        expect(result.ratio).toBeGreaterThanOrEqual(minimum)
        if (!result.adjusted) expect(result.color).toBe(color.toUpperCase())
        // Idempotent: the adjusted colour needs no further adjustment.
        expect(adjustToContrast(result.color, surfaces, minimum)).toMatchObject({ color: result.color, adjusted: false })
      }
    }
  })

  test('CON-11 adjustToContrast reports the impossible case instead of pretending, and validates the ratio', () => {
    const impossible = adjustToContrast('#808080', ['#000000', '#FFFFFF'], 4.5)
    expect(impossible.meets).toBe(false)
    expect(() => adjustToContrast('#808080', '#FFFFFF', 22)).toThrowError(ColorError)
    expect(() => adjustToContrast('#808080', '#FFFFFF', Number.NaN)).toThrowError(ColorError)
  })

  test('CON-12 mixing is a clamped straight line between the two colours and hex output is canonical upper case', () => {
    expect(toHex(mixColors('#000000', '#FFFFFF', 0.5))).toBe('#808080')
    expect(toHex(mixColors('#2457A6', '#FFFFFF', 0))).toBe('#2457A6')
    expect(toHex(mixColors('#2457A6', '#FFFFFF', 2))).toBe('#FFFFFF')
    expect(toHex(mixColors('#2457A6', '#FFFFFF', Number.NaN))).toBe('#2457A6')
    expect(toHex('#abcdef80')).toBe('#ABCDEF80')
    expect(toHex('white')).toBe('#FFFFFF')
  })

  test('CON-13 budget: 20,000 contrast computations finish well inside 500 ms', () => {
    const random = mulberry32(7)
    const pairs = Array.from({ length: 20000 }, () => [randomHex(random), randomHex(random)] as const)
    const started = performance.now()
    let total = 0
    for (const [foreground, background] of pairs) total += contrastRatio(foreground, background)
    expect(total).toBeGreaterThan(0)
    expect(performance.now() - started).toBeLessThan(500)
  })
})
