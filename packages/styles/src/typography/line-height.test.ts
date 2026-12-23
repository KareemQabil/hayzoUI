/**
 * The generated metrics table and the line-height functions.
 *
 * Expected values are computed by hand from the table rows quoted in each test, so a change in the formula or in
 * the generator shows up as a wrong number, not as a moved snapshot. Property tests use a fixed seed (mulberry32),
 * stated in the title. Everything here is unit-level: no browser renders anything.
 */
import { readFileSync } from 'node:fs'
import { resolveTokens, type TokenLayer } from '@hayzo/tokens'
import { expect, test } from 'vitest'
import { contextErpLayer, contextPosLayer, contextSaasLayer, primitiveLayer, semanticLayer } from '../tokens'
import {
  FONT_METRICS,
  FONT_METRICS_CORPUS_COMMIT,
  LATIN_REFERENCE_FACES,
  TypographyError,
  blockEdgeOverflow,
  controlClipReport,
  controlClipping,
  controlHeightFor,
  findFont,
  fontFromStack,
  latinLeadingFor,
  leadingFor,
  lineHeightBounds,
  listFonts,
  safeLineHeight,
  type ControlPreset,
  type FontMetrics,
  type LineMetrics,
  type TashkeelLevel,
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
const LEVELS: readonly TashkeelLevel[] = ['none', 'sparse', 'single', 'full']
const font = (name: string): FontMetrics => {
  const found = findFont(name)
  if (found === null) throw new Error(`test setup: ${name} is not in the table`)
  return found
}
const thrown = (run: () => unknown): TypographyError => {
  try {
    run()
  } catch (error) {
    if (error instanceof TypographyError) return error
    throw error
  }
  throw new Error('expected a TypographyError')
}

// ------------------------------------------------------------------------------------------- generated table

test('TYP-02 the table holds the 63 measured families of corpus b833d48, sorted and unique, and the font with the nonstandard licence is not among them', () => {
  expect(FONT_METRICS_CORPUS_COMMIT).toBe('b833d48')
  expect(FONT_METRICS).toHaveLength(63)
  const ids = FONT_METRICS.map((f) => f.id)
  expect(ids).toEqual([...ids].sort())
  expect(new Set(ids).size).toBe(63)
  expect(new Set(FONT_METRICS.map((f) => f.family)).size).toBe(63)
  expect(findFont('Vazir Code')).toBeNull()
  expect(ids).not.toContain('vazir-code')
  expect(new Set(FONT_METRICS.map((f) => f.license))).toEqual(new Set(['OFL-1.1']))
  expect(new Set(FONT_METRICS.map((f) => f.confidence))).toEqual(new Set(['verified']))
  expect(listFonts({ interfaceText: true })).toHaveLength(37)
  expect(listFonts({ category: 'naskh' }).every((f) => f.category === 'naskh')).toBe(true)
})

test('TYP-03 every row is a usable measurement: positive metrics, extents that grow with mark stacking, weights sorted', () => {
  for (const f of FONT_METRICS) {
    expect(f.unitsPerEm, f.id).toBeGreaterThan(0)
    expect(f.ascent, f.id).toBeGreaterThan(0)
    expect(f.descent, f.id).toBeGreaterThanOrEqual(0)
    const { unvocalised, singleMark, fullStack } = f.extents
    expect(unvocalised[0] <= singleMark[0] && singleMark[0] <= fullStack[0], f.id).toBe(true)
    expect(unvocalised[1] <= singleMark[1] && singleMark[1] <= fullStack[1], f.id).toBe(true)
    expect(unvocalised[1], f.id).toBeGreaterThan(0)
    expect(f.weights, f.id).toEqual([...f.weights].sort((a, b) => a - b))
    expect(f.measuredWeights.length, f.id).toBeGreaterThan(0)
    for (const set of f.alternates) expect(set.source === 'typo' || set.source === 'win', f.id).toBe(true)
    if (f.xHeight !== null) expect(f.xHeight, f.id).toBeGreaterThan(0)
  }
})

test('TYP-04 the Latin reference faces are the six of the corpus report and are marked unrated, not verified', () => {
  expect(LATIN_REFERENCE_FACES.map((f) => f.family)).toEqual(['IBM Plex Sans', 'Inter', 'Lexend', 'Noto Sans', 'Open Sans', 'Roboto'])
  expect(LATIN_REFERENCE_FACES.every((f) => f.confidence === 'unrated' && f.xHeight < f.capHeight)).toBe(true)
})

test('TYP-05 limits are carried per family: six lack a measured heaviest weight, twelve use cursive attachment, three have instances with other metrics', () => {
  const having = (limit: FontMetrics['limits'][number]): string[] => FONT_METRICS.filter((f) => f.limits.includes(limit)).map((f) => f.id)
  expect(having('heaviest-weight-not-measured')).toEqual(['cairo', 'cairo-play', 'firjar', 'google-sans', 'noto-naskh-arabic-ui', 'noto-sans-arabic-ui'])
  expect(having('cursive-attachment-not-modelled')).toHaveLength(12)
  expect(having('cursive-attachment-not-modelled')).toContain('amiri')
  expect(having('instance-metrics-differ')).toEqual(['estedad', 'tajawal', 'thabit'])
  expect(having('file-excluded-from-bounds')).toEqual(['tajawal'])
  // The defective Tajawal ExtraBold (800) is not part of the envelope; Black (900) is.
  expect(font('Tajawal').measuredWeights).toEqual([275, 300, 400, 500, 700, 900])
})

test('TYP-06 names resolve whatever the case, quotes or separators, and a CSS font-family list yields its first measured family', () => {
  expect(findFont('IBM Plex Sans Arabic')?.id).toBe('ibm-plex-sans-arabic')
  expect(findFont('"ibm plex sans arabic"')?.id).toBe('ibm-plex-sans-arabic')
  expect(findFont('ibm-plex-sans-arabic')?.family).toBe('IBM Plex Sans Arabic')
  expect(findFont('Helvetica')).toBeNull()
  expect(fontFromStack("'Segoe UI', \"Noto Kufi Arabic\", Cairo, sans-serif")?.id).toBe('noto-kufi-arabic')
  expect(fontFromStack(['system-ui', 'sans-serif'])).toBeNull()
})

test('TYP-07 the generated file names its generator, the corpus commit, every source record with its hash, and the excluded record with the reason', () => {
  const text = readFileSync(new URL('../generated/font-metrics.ts', import.meta.url), 'utf8')
  expect(text).toMatch(/GENERATED FILE — do not edit by hand/)
  expect(text).toMatch(/Generator : knowledge\/compile\/fonts\.mjs/)
  expect(text).toMatch(/Corpus {4}: hayzo-kb @ b833d48/)
  expect(text.match(/data\/fonts\/[a-z0-9-]+\.json +sha256 [0-9a-f]{64}/g)).toHaveLength(63)
  expect(text).toMatch(/tools\/extract\/fonts\/generated\/latin-reference\.json {2}sha256 [0-9a-f]{64}/)
  expect(text).toMatch(/vazir-code — licence "Bitstream-Vera AND LicenseRef-public-domain", file confidence needs-review/)
  expect(text).not.toMatch(/id: 'vazir-code'/)
  expect(text).toMatch(/Nothing was rendered/)
})

// ------------------------------------------------------------------------------------- exact values by hand

test('TYP-10 Cairo, one clipping line: 1.7 without tashkeel and 2.34 with full tashkeel', () => {
  // Cairo: upm 1000, hhea 1303 / 571 so k = A − D = 732; typo equals hhea.
  // unvocalised [1060, 484] over the measured weights, own Latin [799, 235] lies inside it.
  //   max(2·1060 − 732, 2·484 + 732) = max(1388, 1700) = 1700  → 1.7
  // fullStack [1532, 732]: max(2·1532 − 732, 2·732 + 732) = max(2332, 2196) = 2332 → 2.332 → 2.34
  expect(safeLineHeight('Cairo')).toBe(1.7)
  expect(safeLineHeight('Cairo', { tashkeel: true })).toBe(2.34)
  expect(safeLineHeight('Cairo', { tashkeel: 'full' })).toBe(2.34)
  // singleMark [1303, 732]: max(1874, 2196) = 2196 → 2.196 → 2.2; in one line box 'sparse' is the same problem.
  expect(safeLineHeight('Cairo', { tashkeel: 'single' })).toBe(2.2)
  expect(safeLineHeight('Cairo', { tashkeel: 'sparse' })).toBe(2.2)
})

test('TYP-11 Cairo, between the lines of a paragraph: 1.55 bare, 1.8 with sparse marks, 2.04 single, 2.27 full', () => {
  // stacking = top + depth: 1060 + 484 = 1544 → 1.55
  // sparse = max(1303 + 484, 1060 + 732) = max(1787, 1792) = 1792 → 1.8
  // single = 1303 + 732 = 2035 → 2.04; full = 1532 + 732 = 2264 → 2.27
  expect(lineHeightBounds('Cairo').multi).toEqual({ none: 1.55, sparse: 1.8, single: 2.04, full: 2.27 })
  expect(safeLineHeight('Cairo', { lines: 'multi' })).toBe(1.55)
  expect(safeLineHeight('Cairo', { lines: 'multi', tashkeel: 'sparse' })).toBe(1.8)
})

test('TYP-12 IBM Plex Sans Arabic: 1.72 for a control line, 2.52 with tashkeel, and the four leading values', () => {
  // upm 1000, hhea 1085 / 415, k = 670. unvocalised [934, 521] (weight 700), Latin [816, 212].
  //   max(2·934 − 670, 2·521 + 670) = max(1198, 1712) = 1712 → 1.72
  // fullStack [1514, 923]: max(2358, 2516) = 2516 → 2.52
  expect(safeLineHeight('IBM Plex Sans Arabic')).toBe(1.72)
  expect(safeLineHeight('IBM Plex Sans Arabic', { tashkeel: true })).toBe(2.52)
  // heading 934 + 521 = 1455 → 1.46; body max(1297 + 521, 934 + 923) = 1857 → 1.86; vocalised 1514 + 923 = 2437 → 2.44
  expect(leadingFor('IBM Plex Sans Arabic')).toEqual({ control: 1.72, heading: 1.46, body: 1.86, vocalised: 2.44 })
  // own Latin [816, 212]: max(2·816 − 670, 2·212 + 670) = 1094 → 1.1; 816 + 212 = 1028 → 1.03
  expect(latinLeadingFor('IBM Plex Sans Arabic')).toEqual({ control: 1.1, body: 1.03 })
  expect(latinLeadingFor('Noto Sans Arabic UI')).toBeNull()
})

test('TYP-13 Tajawal: the bound is the maximum over hhea and the OS/2 win set a browser may use instead', () => {
  // upm 1000. hhea 643 / 357 → k = 286. USE_TYPO_METRICS is off, so the alternate is win 1016 / 375 → k = 641.
  // unvocalised [1106, 415] (weight 900):
  //   hhea: max(2·1106 − 286, 2·415 + 286) = max(1926, 1116) = 1926
  //   win:  max(2·1106 − 641, 2·415 + 641) = max(1571, 1471) = 1571
  // → 1.926 → 1.93
  const tajawal = font('Tajawal')
  expect(tajawal.alternates).toEqual([{ source: 'win', ascent: 1016, descent: 375, lineGap: 0 }])
  expect(safeLineHeight('Tajawal')).toBe(1.93)
  // With hhea alone the same extents need the same 1.93; with win alone only 1.58: the platform matters.
  expect(safeLineHeight({ ...tajawal, ascent: 1016, descent: 375, alternates: [], corpusBounds: undefined })).toBe(1.58)
})

test('TYP-14 where a static instance carries other metrics than the table, the higher corpus bound is used', () => {
  // Estedad: hhea 1025 / 500, k = 525, unvocalised [1036, 515] → max(1547, 1555) = 1555 → 1.56 from this table.
  // The corpus, which saw each file's own metrics, derived 1.58. The function must not return less.
  const estedad = font('Estedad')
  expect(estedad.corpusBounds.unvocalisedWithLatin[1]).toBe(1.58)
  expect(safeLineHeight('Estedad')).toBe(1.58)
  expect(safeLineHeight({ ...estedad, corpusBounds: undefined })).toBe(1.56)
  // Tajawal single mark [1279, 827]: hhea max(2272, 1940), win max(1917, 2295) → 2.295 → 2.3; corpus 2.31.
  expect(safeLineHeight('Tajawal', { tashkeel: 'single' })).toBe(2.31)
})

test('TYP-15 for all 63 families the control bound equals the corpus ui bound, and paragraph bounds are never below the corpus body and vocalised bounds', () => {
  let bodyEqual = 0
  for (const f of FONT_METRICS) {
    const bounds = lineHeightBounds(f)
    expect(bounds.single.none, f.id).toBe(f.corpusBounds.unvocalisedWithLatin[1])
    expect(bounds.multi.single, f.id).toBeGreaterThanOrEqual(f.corpusBounds.singleMark[0])
    expect(bounds.multi.full, f.id).toBeGreaterThanOrEqual(f.corpusBounds.fullStack[0])
    // The envelope over weights can exceed the per-file maximum by the weight spread, never by much.
    expect(bounds.multi.full - f.corpusBounds.fullStack[0], f.id).toBeLessThan(0.06)
    if (bounds.multi.single === f.corpusBounds.singleMark[0]) bodyEqual += 1
  }
  expect(bodyEqual).toBeGreaterThanOrEqual(55)
})

test('TYP-16 with a font size the result is snapped to whole pixels and leaves one pixel at each edge', () => {
  // Cairo 1.7 × 15px = 25.5px, + 2 × 1px = 27.5 → 28px → 28 / 15 = 1.8666… → 1.867
  expect(safeLineHeight('Cairo', { fontSizePx: 15 })).toBe(1.867)
  // without the allowance: 25.5 → 26px → 1.7333… → 1.734
  expect(safeLineHeight('Cairo', { fontSizePx: 15, pixelSlackPx: 0 })).toBe(1.734)
  // a size where the bound is already whole: 1.7 × 20 = 34 → 34px → 1.7 exactly
  expect(safeLineHeight('Cairo', { fontSizePx: 20, pixelSlackPx: 0 })).toBe(1.7)
  // paragraph, IBM Plex Sans Arabic at 16px: 1.455 × 16 = 23.28 + 2 = 25.28 → 26px → 1.625
  expect(safeLineHeight('IBM Plex Sans Arabic', { fontSizePx: 16, lines: 'multi' })).toBe(1.625)
})

test('TYP-17 controlHeightFor: IBM Plex Sans Arabic at 15px inside a 1px border needs 30px, 28px by metrics alone', () => {
  // 1.712 × 15 = 25.68px of ink box, + 2 × 1px border = 27.68 (metric), + 2 × 1px allowance = 29.68 → 30
  expect(controlHeightFor('IBM Plex Sans Arabic', 15, 1)).toBe(30)
  expect(controlHeightFor('IBM Plex Sans Arabic', 15, 1, { pixelSlackPx: 0 })).toBe(28)
  expect(controlHeightFor('IBM Plex Sans Arabic', 15)).toBe(28)
  // full tashkeel: 2.516 × 15 = 37.74 + 2 + 2 = 41.74 → 42
  expect(controlHeightFor('IBM Plex Sans Arabic', 15, 1, { tashkeel: true })).toBe(42)
})

test('TYP-18 controlClipping names the edge that loses ink and separates clips from tight from fits', () => {
  // IBM Plex Sans Arabic, 13px, 26px control, 1px border: half = 13 − 1 = 12px above and below the centre.
  //   fullStack [1514, 923], k = 670: top needs (1514 − 335) × 0.013 = 15.327px → 3.33 beyond
  //                                   bottom needs (923 + 335) × 0.013 = 16.354px → 4.35 beyond
  const clipped = controlClipping('IBM Plex Sans Arabic', { heightPx: 26, fontSizePx: 13, paddingBlockPx: 1, tashkeel: true })
  expect(clipped).toEqual({ verdict: 'clips', requiredHeightPx: 37, metricHeightPx: 34.71, clipBlockStartPx: 3.33, clipBlockEndPx: 4.35, marginPx: -4.35 })
  // Without tashkeel the same control covers the metric bound (24.26px) but not the two allowance pixels.
  const tight = controlClipping('IBM Plex Sans Arabic', { heightPx: 26, fontSizePx: 13, paddingBlockPx: 1 })
  expect(tight).toEqual({ verdict: 'tight', requiredHeightPx: 27, metricHeightPx: 24.26, clipBlockStartPx: 0, clipBlockEndPx: 0, marginPx: 0.87 })
  expect(controlClipping('IBM Plex Sans Arabic', { heightPx: 27, fontSizePx: 13, paddingBlockPx: 1 }).verdict).toBe('fits')
})

test('TYP-19 blockEdgeOverflow gives the padding a clipping multi-line container needs at its first and last line', () => {
  // IBM Plex Sans Arabic at line-height 1.86 (its body value), single marks [1297, 923], k = 670:
  //   above the first line box: 1.297 − (1.86 + 0.67) / 2 = 0.032 → 0.04em
  //   below the last:           0.923 − (1.86 − 0.67) / 2 = 0.328 → 0.33em
  expect(blockEdgeOverflow('IBM Plex Sans Arabic', { lineHeight: 1.86, tashkeel: 'single' })).toEqual({ blockStart: 0.04, blockEnd: 0.33, unit: 'em' })
  // Unvocalised text at the same line-height stays inside: 1.86 ≥ 1.72.
  expect(blockEdgeOverflow('IBM Plex Sans Arabic', { lineHeight: 1.86 })).toEqual({ blockStart: 0, blockEnd: 0, unit: 'em' })
  // In px at 16px: 0.032 × 16 = 0.512 + 1 → 2px; 0.328 × 16 = 5.248 + 1 → 7px.
  expect(blockEdgeOverflow('IBM Plex Sans Arabic', { lineHeight: 1.86, tashkeel: 'single', fontSizePx: 16 })).toEqual({ blockStart: 2, blockEnd: 7, unit: 'px' })
})

test('TYP-20 a font measured by the caller works without the table, and missing mark extents are an error, not a guess', () => {
  const mine: LineMetrics = { family: 'Mine', unitsPerEm: 2000, ascent: 1900, descent: 500, extents: { unvocalised: [1800, 900] } }
  // k = 1400: max(2·1800 − 1400, 2·900 + 1400) = max(2200, 3200) = 3200 / 2000 = 1.6
  expect(safeLineHeight(mine)).toBe(1.6)
  expect(safeLineHeight(mine, { lines: 'multi' })).toBe(1.35)
  const error = thrown(() => safeLineHeight(mine, { tashkeel: true }))
  expect(error.code).toBe('TYP_EXTENT_NOT_MEASURED')
  expect(error.fix.en).toContain('extents.singleMark')
  expect(error.fix.ar).toContain('extents.singleMark')
})

test('TYP-21 an unknown family is reported as unknown with nearby names; bad options carry a code and a fix in both languages', () => {
  const unknown = thrown(() => safeLineHeight('Noto Sans Arabik'))
  expect(unknown.code).toBe('TYP_UNKNOWN_FONT')
  expect(unknown.fix.en).toContain('Noto Sans Arabic')
  expect(unknown.problem.ar).toContain('Noto Sans Arabik')
  expect(unknown.message).toContain('[hayzo/typography:TYP_UNKNOWN_FONT]')
  expect(thrown(() => safeLineHeight('Dubai')).code).toBe('TYP_UNKNOWN_FONT')

  for (const run of [
    () => safeLineHeight('Cairo', { fontSizePx: 0 }),
    () => safeLineHeight('Cairo', { fontSizePx: Number.NaN }),
    () => safeLineHeight('Cairo', { lines: 'double' as never }),
    () => safeLineHeight('Cairo', { tashkeel: 'heavy' as never }),
    () => safeLineHeight('Cairo', { fontSizePx: 14, pixelSlackPx: -1 }),
    () => controlHeightFor('Cairo', 14, -2),
    () => controlClipping('Cairo', { heightPx: 0, fontSizePx: 14 }),
    () => blockEdgeOverflow('Cairo', { lineHeight: 0 }),
  ]) {
    const error = thrown(run)
    expect(error.code).toBe('TYP_INVALID_OPTION')
    expect(error.fix.ar.length).toBeGreaterThan(0)
    expect(error.fix.en.length).toBeGreaterThan(0)
  }
  for (const bad of [{ unitsPerEm: 0, ascent: 1, descent: 1, extents: { unvocalised: [1, 1] } }, { unitsPerEm: 1000, ascent: 900, descent: -200, extents: { unvocalised: [1, 1] } }, { unitsPerEm: 1000, ascent: 900, descent: 200, extents: {} }, null]) {
    expect(thrown(() => safeLineHeight(bad as never)).code).toBe('TYP_INVALID_METRICS')
  }
})

// ------------------------------------------------------------------------------------------------ properties

/** A random but well-formed font: extents grow with mark stacking, an optional second metric set, optional Latin. */
function randomFont(random: () => number): LineMetrics {
  const unitsPerEm = [750, 1000, 1024, 2048, 2727, 3000][int(random, 0, 5)] as number
  const unit = unitsPerEm / 1000
  const u = (min: number, max: number): number => Math.round(int(random, min, max) * unit)
  const top0 = u(600, 1300)
  const depth0 = u(150, 700)
  const top1 = top0 + u(0, 500)
  const depth1 = depth0 + u(0, 450)
  const top2 = top1 + u(0, 400)
  const depth2 = depth1 + u(0, 200)
  return {
    unitsPerEm,
    ascent: u(450, 1900),
    descent: u(150, 1200),
    alternates: random() < 0.5 ? [{ source: 'win', ascent: u(450, 1900), descent: u(150, 1200), lineGap: 0 }] : [],
    extents: { unvocalised: [top0, depth0], singleMark: [top1, depth1], fullStack: [top2, depth2], latinBasic: random() < 0.7 ? [u(600, 1000), u(150, 450)] : null },
  }
}

test('TYP-22 property (mulberry32 seed 20261223, 800 fonts + the 63 measured): line height never decreases as marks stack, in every mode', () => {
  const random = mulberry32(20261223)
  const fonts: LineMetrics[] = [...FONT_METRICS]
  for (let i = 0; i < 800; i += 1) fonts.push(randomFont(random))
  for (const f of fonts) {
    for (const lines of ['single', 'multi'] as const) {
      for (const fontSizePx of [undefined, 11, 13, 15, 17, 24]) {
        const values = LEVELS.map((tashkeel) => safeLineHeight(f, { lines, tashkeel, fontSizePx }))
        for (let i = 1; i < values.length; i += 1) expect(values[i], `${f.family ?? 'random'} ${lines} ${fontSizePx}`).toBeGreaterThanOrEqual(values[i - 1] as number)
      }
    }
    // One clipping line is never the easier case, and a single mark is the whole problem there.
    for (const tashkeel of LEVELS) expect(safeLineHeight(f, { tashkeel }), f.family ?? 'random').toBeGreaterThanOrEqual(safeLineHeight(f, { tashkeel, lines: 'multi' }))
    expect(safeLineHeight(f, { tashkeel: 'sparse' })).toBe(safeLineHeight(f, { tashkeel: 'single' }))
    // Controls: taller text never needs a shorter control.
    const heights = LEVELS.map((tashkeel) => controlHeightFor(f, 15, 1, { tashkeel }))
    expect(heights).toEqual([...heights].sort((a, b) => a - b))
  }
})

/**
 * The naive model: build the line box the way CSS 2.1 §10.8 describes it — content area A + D, half-leading on
 * both sides — and walk line heights upward in hundredths until all ink is inside for every metric set.
 */
function naiveContainment(f: LineMetrics, top: number, depth: number): number {
  const sets = [{ ascent: f.ascent, descent: f.descent }, ...(f.alternates ?? [])]
  for (let hundredths = 1; hundredths < 2000; hundredths += 1) {
    const lineHeight = (hundredths / 100) * f.unitsPerEm
    const inside = sets.every((set) => {
      const halfLeading = (lineHeight - (set.ascent + set.descent)) / 2
      const baselineFromTop = halfLeading + set.ascent
      return top <= baselineFromTop + 1e-6 && depth <= lineHeight - baselineFromTop + 1e-6
    })
    if (inside) return hundredths / 100
  }
  throw new Error('naive model did not converge')
}

test('TYP-23 property (mulberry32 seed 7741, 1000 fonts): the closed form equals a naive line-box search for containment and a naive sum for stacking', () => {
  const random = mulberry32(7741)
  for (let i = 0; i < 1000; i += 1) {
    const f = randomFont(random)
    const latin = f.extents.latinBasic ?? [0, 0]
    const plain = [Math.max(f.extents.unvocalised[0], latin[0]), Math.max(f.extents.unvocalised[1], latin[1])] as const
    const full = f.extents.fullStack as readonly [number, number]
    const fullInk = [Math.max(full[0], plain[0]), Math.max(full[1], plain[1])] as const
    expect(safeLineHeight(f), JSON.stringify(f)).toBe(naiveContainment(f, plain[0], plain[1]))
    expect(safeLineHeight(f, { tashkeel: true }), JSON.stringify(f)).toBe(naiveContainment(f, fullInk[0], fullInk[1]))
    expect(safeLineHeight(f, { lines: 'multi' })).toBe(Math.ceil(((plain[0] + plain[1]) / f.unitsPerEm) * 100 - 1e-9) / 100)
  }
})

test('TYP-24 property (mulberry32 seed 99, 600 fonts): results do not depend on unitsPerEm, and the pixel result always covers bound + allowance by less than one pixel', () => {
  const random = mulberry32(99)
  for (let i = 0; i < 600; i += 1) {
    const f = randomFont(random)
    const factor = [2, 3, 8][int(random, 0, 2)] as number
    const scale = (pair: readonly [number, number] | null | undefined): readonly [number, number] | null => (pair === null || pair === undefined ? null : [pair[0] * factor, pair[1] * factor])
    const scaled: LineMetrics = {
      unitsPerEm: f.unitsPerEm * factor,
      ascent: f.ascent * factor,
      descent: f.descent * factor,
      alternates: (f.alternates ?? []).map((set) => ({ ...set, ascent: set.ascent * factor, descent: set.descent * factor })),
      extents: { unvocalised: scale(f.extents.unvocalised) as readonly [number, number], singleMark: scale(f.extents.singleMark) ?? undefined, fullStack: scale(f.extents.fullStack) ?? undefined, latinBasic: scale(f.extents.latinBasic) },
    }
    const fontSizePx = int(random, 10, 40)
    for (const lines of ['single', 'multi'] as const) {
      for (const tashkeel of LEVELS) {
        expect(safeLineHeight(scaled, { lines, tashkeel })).toBe(safeLineHeight(f, { lines, tashkeel }))
        expect(safeLineHeight(scaled, { lines, tashkeel, fontSizePx })).toBe(safeLineHeight(f, { lines, tashkeel, fontSizePx }))
      }
    }
    expect(controlHeightFor(scaled, fontSizePx, 1)).toBe(controlHeightFor(f, fontSizePx, 1))
    // bound (unrounded) is within 0.01 below the rounded ratio; the pixel value covers bound·S + 2 and stays under one extra pixel (+ rounding to 0.001).
    const ratio = safeLineHeight(f)
    const px = safeLineHeight(f, { fontSizePx }) * fontSizePx
    expect(px).toBeGreaterThanOrEqual((ratio - 0.01) * fontSizePx + 2 - 1e-6)
    expect(px).toBeLessThan(ratio * fontSizePx + 2 + 1 + 0.001 * fontSizePx)
    // A control is 'fits' exactly from controlHeightFor upward.
    const need = controlHeightFor(f, fontSizePx, 1)
    expect(controlClipping(f, { heightPx: need, fontSizePx, paddingBlockPx: 1 }).verdict).toBe('fits')
    expect(controlClipping(f, { heightPx: need - 1, fontSizePx, paddingBlockPx: 1 }).verdict).not.toBe('fits')
  }
})

// ------------------------------------------------------------------------- component height tokens vs. fonts

/** The three context presets, read from the foundation's layers through the engine — nothing is copied here. */
function presetsFromTokens(): ControlPreset[] {
  const contexts: readonly (readonly [string, TokenLayer])[] = [['erp', contextErpLayer], ['saas', contextSaasLayer], ['pos', contextPosLayer]]
  return contexts.map(([id, layer]) => {
    const resolved = resolveTokens([primitiveLayer, semanticLayer, layer])
    expect(resolved.isValid, id).toBe(true)
    const px = (path: string): number => {
      const value = resolved.tokens[path]?.value as { value: number; unit: string } | undefined
      if (value === undefined || value.unit !== 'px') throw new Error(`test setup: ${path} is not a px dimension in ${id}`)
      return value.value
    }
    // overflow clips at the padding box, so the border is the part of the height ink cannot use.
    return { id, fontSizePx: px('control.font-size'), heightsPx: { sm: px('control.height.sm'), md: px('control.height.md'), lg: px('control.height.lg') }, paddingBlockPx: px('shape.border.width') }
  })
}

/** The first measured family of a primitive font stack of the foundation. */
function shippedFamily(path: string): FontMetrics {
  const token = primitiveLayer.tokens.find((t) => t.path === path)
  const found = token === undefined ? null : fontFromStack(token.value as readonly string[])
  if (found === null) throw new Error(`test setup: no measured family in ${path}`)
  return found
}

test('TYP-30 the default font stack is not cut in any control height of the three context presets (unvocalised text)', () => {
  const presets = presetsFromTokens()
  expect(presets.map((p) => p.id)).toEqual(['erp', 'saas', 'pos'])
  const family = shippedFamily('font.sans')
  const rows = controlClipReport([family], presets)
  expect(rows).toHaveLength(9)
  expect(rows.filter((r) => r.verdict === 'clips').map((r) => `${r.preset}.${r.size}`)).toEqual([])
  // Every height covers the metric requirement of the font it ships with.
  for (const row of rows) expect(row.heightPx, `${row.preset}.${row.size}`).toBeGreaterThanOrEqual(row.metricHeightPx)
})

test('TYP-31 the families of the editorial and soft visual systems are not cut either (unvocalised text)', () => {
  const presets = presetsFromTokens()
  for (const path of ['font.naskh', 'font.geometric']) {
    const rows = controlClipReport([shippedFamily(path)], presets)
    expect(rows.filter((r) => r.verdict === 'clips').map((r) => `${path} ${r.preset}.${r.size}`)).toEqual([])
  }
})

test('TYP-32 the clip report covers every interface family against every preset height and classifies each cell', () => {
  const presets = presetsFromTokens()
  const families = listFonts({ interfaceText: true })
  const started = performance.now()
  const rows = controlClipReport(families, presets)
  const vocalised = controlClipReport(families, presets, { tashkeel: true })
  const elapsed = performance.now() - started
  expect(rows).toHaveLength(families.length * 9)
  expect(rows.every((r) => r.verdict === 'fits' || r.verdict === 'tight' || r.verdict === 'clips')).toBe(true)
  for (const [i, row] of rows.entries()) {
    // Full tashkeel never needs less room than bare text.
    expect((vocalised[i] as (typeof rows)[number]).requiredHeightPx, row.family).toBeGreaterThanOrEqual(row.requiredHeightPx)
    // The verdict agrees with the two heights it is defined by.
    expect(row.verdict === 'clips', row.family).toBe(row.heightPx < row.metricHeightPx - 0.005)
    expect(row.verdict === 'fits', row.family).toBe(row.heightPx >= row.requiredHeightPx)
  }
  // Budget: 666 cells in well under a quarter of a second.
  expect(elapsed).toBeLessThan(250)
})
