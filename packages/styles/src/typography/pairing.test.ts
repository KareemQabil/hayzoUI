/**
 * pairFonts and fontFaceFallbackCss. Expected values are computed by hand from the table rows quoted in each
 * test. Nothing here renders a font: the tests pin the arithmetic, not the browser's reading of the descriptors.
 */
import { expect, test } from 'vitest'
import {
  FONT_METRICS,
  LATIN_FULL_RANGE,
  LATIN_LETTERS_RANGE,
  LATIN_REFERENCE_FACES,
  TypographyError,
  cssPercent,
  findFont,
  findLatinFace,
  fontFaceFallbackCss,
  pairFonts,
  usableXHeightEm,
  type FaceMetrics,
} from './index'

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (random: () => number, min: number, max: number): number => min + Math.floor(random() * (max - min + 1))
const thrown = (run: () => unknown): TypographyError => {
  try {
    run()
  } catch (error) {
    if (error instanceof TypographyError) return error
    throw error
  }
  throw new Error('expected a TypographyError')
}

/**
 * The naive model of a mixed line: each run centres its own ascent + descent in the line-height, so its inline box
 * reaches (L + A − D)/2 above the baseline and (L − A + D)/2 below. The line box spans the highest top and the
 * lowest bottom of the runs on the shared baseline.
 */
function mixedLineBoxHeight(lineHeight: number, runs: readonly { ascent: number; descent: number }[]): number {
  const above = Math.max(...runs.map((run) => (lineHeight + run.ascent - run.descent) / 2))
  const below = Math.max(...runs.map((run) => (lineHeight - run.ascent + run.descent) / 2))
  return above + below
}

test('TYP-40 IBM Plex Sans Arabic with Inter: the Latin is scaled to 94.52% and boxed to the Arabic face', () => {
  // IBM Plex Sans Arabic: upm 1000, hhea 1085 / 415, own Latin x-height 516 → 0.516em.
  // Inter: upm 2048, x-height 1118 → 0.5458984375em.
  //   size-adjust      = 0.516 / 0.5458984375          = 0.94523076…
  //   ascent-override  = 1.085 / 0.94523076…           = 1.14786783…
  //   descent-override = 0.415 / 0.94523076…           = 0.43904622…
  const pairing = pairFonts('IBM Plex Sans Arabic', 'Inter')
  expect(pairing.adjusted).toBe('latin')
  expect(pairing.sizeAdjust).toBeCloseTo((0.516 * 2048) / 1118, 12)
  expect(pairing.ascentOverride).toBeCloseTo((1.085 * 1118) / (0.516 * 2048), 12)
  expect(pairing.descentOverride).toBeCloseTo((0.415 * 1118) / (0.516 * 2048), 12)
  expect(pairing.lineGapOverride).toBe(0)
  expect(pairing.optical).toEqual({ basis: 'own-latin-x-height', targetEm: 0.516, latinEm: 1118 / 2048, reason: null })
  expect(pairing.effective).toEqual({ ascent: 1.085, descent: 0.415, lineGap: 0 })
  expect([cssPercent(pairing.sizeAdjust), cssPercent(pairing.ascentOverride), cssPercent(pairing.descentOverride), cssPercent(pairing.lineGapOverride)]).toEqual(['94.52%', '114.79%', '43.9%', '0%'])
})

test('TYP-41 Cairo with Inter: 91.59%, 142.26%, 62.34%', () => {
  // Cairo: upm 1000, hhea 1303 / 571, x-height 500. 0.5 / 0.5458984375 = 0.91592128…
  // 1.303 / 0.91592128 = 1.42261…; 0.571 / 0.91592128 = 0.62341…
  const pairing = pairFonts('Cairo', 'Inter')
  expect([cssPercent(pairing.sizeAdjust), cssPercent(pairing.ascentOverride), cssPercent(pairing.descentOverride)]).toEqual(['91.59%', '142.26%', '62.34%'])
})

test('TYP-42 Readex Pro with Lexend is a true pair: no scaling, and the overrides are Lexend\'s own metrics', () => {
  // Both: upm 1000, 1000 / 250, x-height 525.
  const pairing = pairFonts('Readex Pro', 'Lexend')
  expect(pairing.sizeAdjust).toBe(1)
  expect([pairing.ascentOverride, pairing.descentOverride, pairing.lineGapOverride]).toEqual([1, 0.25, 0])
  // IBM Plex Sans Arabic and IBM Plex Sans share the x-height but not the box: 1.085 / 0.415 against 1.025 / 0.275.
  const plex = pairFonts('IBM Plex Sans Arabic', 'IBM Plex Sans')
  expect(plex.sizeAdjust).toBe(1)
  expect([plex.ascentOverride, plex.descentOverride]).toEqual([1.085, 0.415])
})

test('TYP-43 without a usable x-height no optical size is invented: size-adjust stays 100% and the reason is stated', () => {
  // Noto Naskh Arabic declares x-height 0 in OS/2.
  const naskh = pairFonts('Noto Naskh Arabic', 'Inter')
  expect(naskh.sizeAdjust).toBe(1)
  expect(naskh.optical).toEqual({ basis: 'none', targetEm: null, latinEm: 1118 / 2048, reason: 'arabic-x-height-not-usable' })
  expect([naskh.ascentOverride, naskh.descentOverride]).toEqual([1.069, 0.634])
  // Declared values that cannot be a Latin x-height are rejected: Lalezar 186 under half of cap 570; Vibes cap 38 below x 500.
  expect(usableXHeightEm(findFont('Lalezar') as FaceMetrics)).toBeNull()
  expect(usableXHeightEm(findFont('Vibes') as FaceMetrics)).toBeNull()
  expect(FONT_METRICS.filter((f) => f.interfaceText && usableXHeightEm(f) === null).map((f) => f.family)).toEqual(['Kawkab Mono', 'Noto Naskh Arabic', 'Noto Naskh Arabic UI', 'Thabit'])
  const latin: FaceMetrics = { family: 'No X', unitsPerEm: 1000, ascent: 900, descent: 200, lineGap: 0, xHeight: null, capHeight: 700 }
  expect(pairFonts('Cairo', latin).optical.reason).toBe('latin-x-height-not-usable')
})

test('TYP-44 a caller who measured the Arabic face replaces the proxy with matchXHeightTo', () => {
  const pairing = pairFonts('Noto Naskh Arabic', 'Inter', { matchXHeightTo: 0.5 })
  expect(pairing.optical.basis).toBe('caller')
  expect(pairing.sizeAdjust).toBeCloseTo((0.5 * 2048) / 1118, 12)
  expect(pairing.ascentOverride * pairing.sizeAdjust).toBeCloseTo(1.069, 12)
})

test('TYP-45 adjust: "arabic" turns the pairing around: the Latin face is the reference and the Arabic face is scaled by the reciprocal', () => {
  const latinAdjusted = pairFonts('IBM Plex Sans Arabic', 'Inter')
  const arabicAdjusted = pairFonts('IBM Plex Sans Arabic', 'Inter', { adjust: 'arabic' })
  expect(arabicAdjusted.adjusted).toBe('arabic')
  expect(arabicAdjusted.sizeAdjust).toBeCloseTo(1 / latinAdjusted.sizeAdjust, 12)
  // Inter: 1984 / 494 over 2048.
  expect(arabicAdjusted.effective).toEqual({ ascent: 1984 / 2048, descent: 494 / 2048, lineGap: 0 })
  expect(arabicAdjusted.ascentOverride * arabicAdjusted.sizeAdjust).toBeCloseTo(1984 / 2048, 12)
})

test('TYP-46 the overrides remove the growth of a mixed line: before pairing the line box is taller than the line-height, after it is not', () => {
  const arabic = findFont('IBM Plex Sans Arabic') as FaceMetrics
  const inter = findLatinFace('Inter') as FaceMetrics
  const em = (face: FaceMetrics): { ascent: number; descent: number } => ({ ascent: face.ascent / face.unitsPerEm, descent: face.descent / face.unitsPerEm })
  const lineHeight = 1.86
  // Unpaired: A − D is 0.67 for the Arabic face and 0.7275 for Inter → the box grows by half the difference.
  expect(mixedLineBoxHeight(lineHeight, [em(arabic), em(inter)])).toBeCloseTo(lineHeight + (0.7275390625 - 0.67) / 2, 12)
  const pairing = pairFonts('IBM Plex Sans Arabic', 'Inter')
  const paired = { ascent: pairing.ascentOverride * pairing.sizeAdjust, descent: pairing.descentOverride * pairing.sizeAdjust }
  expect(mixedLineBoxHeight(lineHeight, [em(arabic), paired])).toBeCloseTo(lineHeight, 12)
})

function randomFace(random: () => number, family: string): FaceMetrics {
  const unitsPerEm = [1000, 1024, 2048, 2727][int(random, 0, 3)] as number
  const unit = unitsPerEm / 1000
  const capHeight = Math.round(int(random, 560, 780) * unit)
  return { family, unitsPerEm, ascent: Math.round(int(random, 500, 1900) * unit), descent: Math.round(int(random, 150, 1200) * unit), lineGap: Math.round(int(random, 0, 200) * unit), xHeight: Math.round(capHeight * (0.55 + random() * 0.35)), capHeight }
}
const scaleFace = (face: FaceMetrics, factor: number): FaceMetrics => ({ family: face.family, unitsPerEm: face.unitsPerEm * factor, ascent: face.ascent * factor, descent: face.descent * factor, lineGap: face.lineGap * factor, xHeight: face.xHeight === null ? null : face.xHeight * factor, capHeight: face.capHeight === null ? null : face.capHeight * factor })

test('TYP-47 property (mulberry32 seed 4242, 1000 pairs): pairing is scale-invariant, the paired face gets exactly the reference box and the target x-height', () => {
  const random = mulberry32(4242)
  for (let i = 0; i < 1000; i += 1) {
    const arabic = randomFace(random, 'A')
    const latin = randomFace(random, 'L')
    const adjust = random() < 0.5 ? 'latin' : 'arabic'
    const base = pairFonts(arabic, latin, { adjust })
    const scaled = pairFonts(scaleFace(arabic, [2, 0.5, 3, 2.048][int(random, 0, 3)] as number), scaleFace(latin, [2, 0.5, 3, 2.048][int(random, 0, 3)] as number), { adjust })
    for (const key of ['sizeAdjust', 'ascentOverride', 'descentOverride', 'lineGapOverride'] as const) expect(scaled[key], `${key} ${i}`).toBeCloseTo(base[key], 10)

    // Naive model of what the descriptors do: every metric of the adjusted face is the override times size-adjust.
    const reference = adjust === 'latin' ? arabic : latin
    expect(base.ascentOverride * base.sizeAdjust).toBeCloseTo(reference.ascent / reference.unitsPerEm, 10)
    expect(base.descentOverride * base.sizeAdjust).toBeCloseTo(reference.descent / reference.unitsPerEm, 10)
    expect(base.lineGapOverride * base.sizeAdjust).toBeCloseTo(reference.lineGap / reference.unitsPerEm, 10)
    // Optical size: at one font size the Latin x-height equals the Arabic family's own Latin x-height.
    const arabicX = (arabic.xHeight as number) / arabic.unitsPerEm
    const latinX = (latin.xHeight as number) / latin.unitsPerEm
    if (adjust === 'latin') expect(latinX * base.sizeAdjust).toBeCloseTo(arabicX, 10)
    else expect(arabicX * base.sizeAdjust).toBeCloseTo(latinX, 10)
    // A mixed line is exactly one line-height tall.
    const paired = { ascent: base.ascentOverride * base.sizeAdjust, descent: base.descentOverride * base.sizeAdjust }
    expect(mixedLineBoxHeight(1.7, [{ ascent: reference.ascent / reference.unitsPerEm, descent: reference.descent / reference.unitsPerEm }, paired])).toBeCloseTo(1.7, 10)
  }
})

test('TYP-48 every measured interface family pairs with every Latin reference face, with finite positive values', () => {
  let pairs = 0
  for (const arabic of FONT_METRICS.filter((f) => f.interfaceText)) {
    for (const latin of LATIN_REFERENCE_FACES) {
      const pairing = pairFonts(arabic.family, latin.family)
      for (const value of [pairing.sizeAdjust, pairing.ascentOverride, pairing.descentOverride]) expect(Number.isFinite(value) && value > 0, `${arabic.id} + ${latin.id}`).toBe(true)
      // The proxy never asks for an extreme scale: between 60% and 125% across the table.
      expect(pairing.sizeAdjust, `${arabic.id} + ${latin.id}`).toBeGreaterThan(0.6)
      expect(pairing.sizeAdjust, `${arabic.id} + ${latin.id}`).toBeLessThan(1.25)
      pairs += 1
    }
  }
  expect(pairs).toBe(37 * 6)
})

test('TYP-49 fontFaceFallbackCss emits one @font-face rule with Latin letters only in its unicode-range', () => {
  expect(fontFaceFallbackCss('IBM Plex Sans Arabic', 'Inter')).toBe(
    [
      '@font-face {',
      '  font-family: "Inter for IBM Plex Sans Arabic";',
      '  src: local("Inter");',
      '  unicode-range: U+0041-005A, U+0061-007A, U+00AA, U+00B5, U+00BA, U+00C0-00D6, U+00D8-00F6, U+00F8-024F;',
      '  size-adjust: 94.52%;',
      '  ascent-override: 114.79%;',
      '  descent-override: 43.9%;',
      '  line-gap-override: 0%;',
      '}',
      '',
    ].join('\n'),
  )
  // U+0020 (space) and the digits U+0030–0039 are outside the default range, so they stay in the Arabic face.
  expect(LATIN_LETTERS_RANGE.startsWith('U+0041')).toBe(true)
  expect(LATIN_FULL_RANGE).toBe('U+0000-024F')
})

test('TYP-50 options: a family name, a src, a full range, and a second rule that pins the reference face to its hhea metrics', () => {
  const css = fontFaceFallbackCss('Tajawal', 'Roboto', { family: 'Roboto Paired', src: 'url("/fonts/roboto.woff2") format("woff2")', unicodeRange: LATIN_FULL_RANGE, referenceSrc: 'url("/fonts/tajawal.woff2") format("woff2")' })
  const rules = css.trim().split('\n\n')
  expect(rules).toHaveLength(2)
  expect(rules[0]).toContain('font-family: "Roboto Paired";')
  expect(rules[0]).toContain('src: url("/fonts/roboto.woff2") format("woff2");')
  expect(rules[0]).toContain('unicode-range: U+0000-024F;')
  // Tajawal: hhea 643 / 357 / gap 200 over 1000, while Windows would read win 1016 / 375. The pin states hhea.
  expect(rules[1]).toBe(['@font-face {', '  font-family: "Tajawal";', '  src: url("/fonts/tajawal.woff2") format("woff2");', '  size-adjust: 100%;', '  ascent-override: 64.3%;', '  descent-override: 35.7%;', '  line-gap-override: 20%;', '}'].join('\n'))
  expect(fontFaceFallbackCss('Cairo', 'Inter', { unicodeRange: null })).not.toContain('unicode-range')
  expect(fontFaceFallbackCss('Cairo', 'Inter', { adjust: 'arabic' })).toContain('font-family: "Cairo for Inter";')
  expect(fontFaceFallbackCss('Cairo', 'Inter', { adjust: 'arabic' })).not.toContain('unicode-range')
})

test('TYP-51 failures: unknown faces, bad options and text that would break out of the rule are refused with a code and a fix', () => {
  expect(thrown(() => pairFonts('Cairo', 'Helvetica Neue')).code).toBe('TYP_UNKNOWN_FONT')
  expect(thrown(() => pairFonts('Cairo', 'Helvetica Neue')).fix.en).toContain('Inter')
  expect(thrown(() => pairFonts('SST Arabic', 'Inter')).code).toBe('TYP_UNKNOWN_FONT')
  expect(thrown(() => pairFonts('Cairo', 'Inter', { adjust: 'both' as never })).code).toBe('TYP_INVALID_OPTION')
  expect(thrown(() => pairFonts('Cairo', 'Inter', { matchXHeightTo: 0 })).code).toBe('TYP_INVALID_OPTION')
  expect(thrown(() => pairFonts('Cairo', 'Inter', { matchXHeightTo: 516 })).fix.ar).toContain('em')
  expect(thrown(() => pairFonts('Cairo', { family: 'X', unitsPerEm: 0, ascent: 1, descent: 1, lineGap: 0, xHeight: 1, capHeight: 2 })).code).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => fontFaceFallbackCss('Cairo', 'Inter', { family: 'a"; } body { display: none' })).code).toBe('TYP_UNSAFE_CSS_TEXT')
  expect(thrown(() => fontFaceFallbackCss('Cairo', 'Inter', { src: 'local("Inter"); } * { color: red' })).code).toBe('TYP_UNSAFE_CSS_TEXT')
  expect(thrown(() => fontFaceFallbackCss('Cairo', 'Inter', { unicodeRange: 'U+0041;\n}' })).code).toBe('TYP_UNSAFE_CSS_TEXT')
})
