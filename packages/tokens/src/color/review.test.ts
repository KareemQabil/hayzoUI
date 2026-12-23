/**
 * Review regressions for the colour helpers and the structured shadow: adversarial input and boundaries that the
 * first tests did not pin. Nothing here was wrong before the review; these keep it that way.
 */
import { describe, expect, test } from 'vitest'
import { generateCssVariables, resolveTokens, validateTokenLayers, type TokenLayer } from '../engine/index'
import { ColorError, adjustToContrast, compositeOver, contrastRatio, meetsContrast, mixColors, parseColor, pickOnColor, relativeLuminance, toHex } from './index'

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
const code = (run: () => unknown): string => {
  try {
    run()
  } catch (error) {
    return error instanceof ColorError ? error.code : `threw ${String(error)}`
  }
  return '(no error)'
}

describe('colour helpers — review regressions', () => {
  test('CNR-01 hex digits are ASCII only: Arabic-Indic, Extended and fullwidth digits, bidi controls, tashkeel, tatweel, emoji and oversized input are null, never converted', () => {
    const rejected: unknown[] = [
      '#١٢٣', '#١٢٣٤٥٦', '#۱۲۳۴۵۶', '#２４５７Ａ６', '#12٣456', '#ABCDEF\u200F', '\u200E#ABCDEF', '\u2066#ABCDEF\u2069', '#AB\u0640CDEF', '#ABCDE\u064E', 'أبيض', 'أسود',
      '#😀😀😀', '#\uD83D\uDE00', '\uD83D', '', ' ', '\n', '#', '##FFFFFF', '#FFFFF', '#FFFFFFF', '#FFFFFFFFF', '#GGGGGG', '0xFFFFFF', 'FFFFFF', '#FF FF FF',
      'rgb(0,0,0)', 'Canvas', 'currentColor', 'inherit', `#${'F'.repeat(1_000_000)}`, null, undefined, 0, 0xffffff, {}, [], ['#FFFFFF'], true,
    ]
    for (const input of rejected) expect(parseColor(input), String(input).slice(0, 30)).toBeNull()
    // Each of them is INVALID_COLOR to the computing functions, with the offending value attached.
    expect(code(() => contrastRatio('#١٢٣', '#FFFFFF'))).toBe('INVALID_COLOR')
    expect(code(() => contrastRatio('#000000', 'أبيض'))).toBe('INVALID_COLOR')
    expect(code(() => toHex('#12٣456'))).toBe('INVALID_COLOR')
    expect(code(() => mixColors('#000', '#ABCDEF\u200F', 0.5))).toBe('INVALID_COLOR')
    expect(code(() => adjustToContrast('', '#FFFFFF'))).toBe('INVALID_COLOR')
    expect(code(() => adjustToContrast('#777777', ['#FFFFFF', ' ']))).toBe('INVALID_COLOR')
    expect(code(() => pickOnColor(['#FFFFFF'], { candidates: ['#000000', 'ink'] }))).toBe('INVALID_COLOR')
    // What is accepted: surrounding ASCII whitespace and any letter case, and nothing else.
    expect(parseColor('  #abcdef\t')).toEqual({ r: 171, g: 205, b: 239, a: 1 })
    expect(parseColor('WHITE')).toEqual({ r: 255, g: 255, b: 255, a: 1 })
    expect(parseColor('#FfF0')).toEqual({ r: 255, g: 255, b: 255, a: 0 })
  })

  test('CNR-02 the WCAG boundary is exact: #767676 on white passes 4.5:1 and #777777 does not; 3:1 and 7:1 the same way; a ratio argument is honoured', () => {
    expect(contrastRatio('#767676', '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio('#777777', '#FFFFFF')).toBeLessThan(4.5)
    expect([meetsContrast('#767676', '#FFFFFF'), meetsContrast('#777777', '#FFFFFF')]).toEqual([true, false])
    expect([meetsContrast('#949494', '#FFFFFF', 'ui'), meetsContrast('#959595', '#FFFFFF', 'ui')]).toEqual([true, false])
    expect([meetsContrast('#949494', '#FFFFFF', 'large'), meetsContrast('#959595', '#FFFFFF', 'large')]).toEqual([true, false])
    expect([meetsContrast('#595959', '#FFFFFF', 7), meetsContrast('#5A5A5A', '#FFFFFF', 7)]).toEqual([true, false])
    expect(meetsContrast('#000000', '#FFFFFF', 21)).toBe(true)
    expect(meetsContrast('#000000', '#FFFFFF', 21.0001)).toBe(false)
    expect(meetsContrast('#123456', '#123456', 1)).toBe(true)
    expect([relativeLuminance('#000000'), relativeLuminance('#FFFFFF')]).toEqual([0, 1])
    // Alpha at its two ends: fully transparent text has the contrast of the background with itself; opaque alpha changes nothing.
    expect(contrastRatio('#00000000', '#FFFFFF')).toBe(1)
    expect(contrastRatio('transparent', '#2457A6')).toBe(1)
    expect(contrastRatio('#000000FF', '#FFFFFF')).toBe(21)
    expect(toHex(compositeOver('#00000080', '#FFFFFF'))).toBe('#7F7F7F')
  })

  test('CNR-03 seed 60606: over 800 random colours adjustToContrast is idempotent, never moves a passing colour, and its reported ratio is the real one', () => {
    const random = mulberry32(60606)
    let moved = 0
    for (let index = 0; index < 800; index += 1) {
      const color = randomHex(random)
      const backgrounds = [randomHex(random), ...(random() < 0.5 ? [randomHex(random)] : [])]
      const minimum = [3, 4.5, 7][Math.floor(random() * 3)]!
      const first = adjustToContrast(color, backgrounds, minimum)
      const worst = Math.min(...backgrounds.map((background) => contrastRatio(first.color, background)))
      expect(first.ratio).toBeCloseTo(worst, 10)
      expect(first.meets).toBe(worst >= minimum)
      expect(first.color).toMatch(/^#[0-9A-F]{6}$/)
      const before = Math.min(...backgrounds.map((background) => contrastRatio(color, background)))
      expect(first.adjusted).toBe(before < minimum)
      if (!first.adjusted) expect(first.color).toBe(toHex(color))
      else moved += 1
      // Doing it again changes nothing when the first answer passed.
      if (first.meets) expect(adjustToContrast(first.color, backgrounds, minimum)).toEqual({ ...first, adjusted: false })
    }
    expect(moved).toBeGreaterThan(200)
  })

  test('CNR-04 adjustToContrast at its limits: ratios 1 and 21, an unreachable target, a translucent colour, and invalid ratios or backgrounds as coded errors', () => {
    expect(adjustToContrast('#123456', '#123456', 1)).toMatchObject({ color: '#123456', adjusted: false, meets: true })
    expect(adjustToContrast('#808080', '#FFFFFF', 21)).toMatchObject({ color: '#000000', adjusted: true, meets: true, ratio: 21 })
    expect(adjustToContrast('#808080', '#000000', 21)).toMatchObject({ color: '#FFFFFF', adjusted: true, meets: true, ratio: 21 })
    // Nothing reaches 7:1 on both black and white: the result says so and is the better end, not a colour that pretends.
    const impossible = adjustToContrast('#808080', ['#000000', '#FFFFFF'], 7)
    expect(impossible.meets).toBe(false)
    expect(impossible.ratio).toBe(1)
    // A translucent colour is adjusted as if opaque; the result is always opaque.
    expect(adjustToContrast('#FFFFFF10', '#FFFFFF', 4.5).color).toMatch(/^#[0-9A-F]{6}$/)
    expect(adjustToContrast('#FFFFFF10', '#FFFFFF', 4.5).meets).toBe(true)
    for (const ratio of [0, 0.99, 21.01, -4.5, Number.NaN, Number.POSITIVE_INFINITY, '4.5' as never, null as never]) {
      expect(code(() => adjustToContrast('#808080', '#FFFFFF', ratio)), String(ratio)).toBe('INVALID_RATIO')
    }
    expect(code(() => adjustToContrast('#808080', []))).toBe('NO_CANDIDATES')
    expect(code(() => adjustToContrast('#808080', '#FFFFFF80'))).toBe('TRANSLUCENT_BACKGROUND')
    expect(code(() => pickOnColor([]))).toBe('NO_CANDIDATES')
    expect(code(() => pickOnColor('#FFFFFF', { candidates: [] }))).toBe('NO_CANDIDATES')
    expect(code(() => contrastRatio('#000000', 'transparent'))).toBe('TRANSLUCENT_BACKGROUND')
    expect(code(() => compositeOver('#000000', '#FFFFFF00'))).toBe('TRANSLUCENT_BACKGROUND')
  })

  test('CNR-05 mixing and hex output hold at the edges: weights outside 0–1 or not finite are clamped, channels never leave 00–FF, round trips are stable', () => {
    expect(toHex(mixColors('#102030', '#F0E0D0', -3))).toBe('#102030')
    expect(toHex(mixColors('#102030', '#F0E0D0', 9))).toBe('#F0E0D0')
    expect(toHex(mixColors('#102030', '#F0E0D0', Number.NaN))).toBe('#102030')
    expect(toHex(mixColors('#102030', '#F0E0D0', Number.POSITIVE_INFINITY))).toBe('#102030')
    expect(toHex({ r: -20, g: 300, b: 127.5, a: 1 })).toBe('#00FF80')
    expect(toHex({ r: 0, g: 0, b: 0, a: 0 })).toBe('#00000000')
    expect(toHex('#abc')).toBe('#AABBCC')
    expect(toHex('#abcd')).toBe('#AABBCCDD')
    expect(toHex('#AABBCCFF')).toBe('#AABBCC')
    const random = mulberry32(77)
    for (let index = 0; index < 500; index += 1) {
      const hex = toHex(randomHex(random))
      expect(toHex(hex)).toBe(hex)
      expect(toHex(parseColor(hex)!)).toBe(hex)
      expect(toHex(mixColors(hex, hex, random()))).toBe(hex)
    }
  })

  test('CNR-06 structured shadows at their edges: negative and fractional offsets, zero blur, inset, rem and em serialise; non-finite, percentage, Arabic-digit and string lengths are rejected', () => {
    const layer = (value: unknown): TokenLayer[] => [
      { id: 'semantic', type: 'semantic', tokens: [{ path: 'color.shadow.key', type: 'color', value: '#00000080', overridableBy: [] }, { path: 'elevation.test', type: 'shadow', value, overridableBy: [] } as never] },
    ]
    const shadow = (value: unknown) => {
      const result = generateCssVariables(resolveTokens(layer(value)))
      return result.isValid ? result.variables['--hz-elevation-test'] : result.issues.map((issue) => issue.code).join(',')
    }
    const length = (value: number, unit = 'px') => ({ value, unit })
    const key = { $ref: 'color.shadow.key' }
    expect(shadow([{ x: length(-2), y: length(0.5), blur: length(0), color: key }])).toBe('-2px 0.5px 0px #00000080')
    expect(shadow([{ inset: true, x: length(0), y: length(1, 'rem'), blur: length(2, 'em'), spread: length(-1), color: 'CanvasText' }])).toBe('inset 0px 1rem 2em -1px CanvasText')
    expect(shadow([{ inset: false, x: length(0), y: length(0), color: 'transparent' }])).toBe('0px 0px transparent')
    expect(shadow([{ x: length(0), y: length(1), color: key }, { x: length(0), y: length(2), color: key }])).toBe('0px 1px #00000080, 0px 2px #00000080')
    const invalid: unknown[] = [
      [{ x: length(Number.NaN), y: length(0), color: key }],
      [{ x: length(Number.POSITIVE_INFINITY), y: length(0), color: key }],
      [{ x: length(0, '%'), y: length(0), color: key }],
      [{ x: length(0, 'vw'), y: length(0), color: key }],
      [{ x: { value: '٤', unit: 'px' }, y: length(0), color: key }],
      [{ x: '4px', y: length(0), color: key }],
      [{ x: length(0), y: length(0), blur: length(-1), color: key }],
      [{ x: length(0), y: length(0), spread: length(1), color: key }],
      [{ x: length(0), y: length(0), color: 'red; background: url(x)' }],
      [{ x: length(0), y: length(0), color: '#١٢٣' }],
      [{ x: length(0), y: length(0), color: { $ref: 'color.shadow.key', expectedType: 'dimension' } }],
      [{ x: length(0), y: length(0), color: key, extra: 1 }],
      [{ x: length(0), y: length(0), inset: 'true', color: key }],
      [{ x: length(0), color: key }],
      [null],
      [],
    ]
    for (const value of invalid) {
      const issues = validateTokenLayers(layer(value))
      expect(issues.map((issue) => issue.code), JSON.stringify(value)).toContain('INVALID_TOKEN_VALUE')
      expect(resolveTokens(layer(value)).isValid, JSON.stringify(value)).toBe(false)
    }
  })
})
