/**
 * Adversarial cases added by the independent review of the typography module: inputs a caller is likely to get
 * wrong, boundaries of each branch, and the corners where the first version answered silently instead of with a
 * coded error. Expected numbers are computed by hand in the comments. Unit-level only: nothing is rendered.
 */
import { expect, test } from 'vitest'
import {
  FONT_METRICS,
  LATIN_FULL_RANGE,
  LATIN_REFERENCE_FACES,
  TypographyError,
  blockEdgeOverflow,
  controlClipping,
  controlHeightFor,
  cssPercent,
  detectScript,
  detectTashkeel,
  findFont,
  findLatinFace,
  fontFaceFallbackCss,
  fontFromStack,
  fontKey,
  headingScale,
  leadingFor,
  lineHeightBounds,
  pairFonts,
  requireFont,
  safeLineHeight,
  typographyChecks,
  typographyContextOverrides,
  type FaceMetrics,
  type LineMetrics,
  type TashkeelLevel,
  type TypographyFinding,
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
const thrown = (run: () => unknown): TypographyError => {
  try {
    run()
  } catch (error) {
    if (error instanceof TypographyError) return error
    throw error
  }
  throw new Error('expected a TypographyError')
}
const codes = (findings: readonly TypographyFinding[]): string[] => findings.map((f) => `${f.code}:${f.severity}`)

/** k = 800 − 200 = 600. Bare: max(2·900 − 600, 2·300 + 600) = 1200 → 1.2 for one line; 900 + 300 → 1.2 between lines. */
const PLAIN: LineMetrics = { family: 'Probe', unitsPerEm: 1000, ascent: 800, descent: 200, extents: { unvocalised: [900, 300] } }

// ---------------------------------------------------------------------------------------------------- lookup

test('TYP-90 every table row is found by its id and by its family, a quoted name keeps its comma, and names with no ASCII letters are unknown, not guessed', () => {
  for (const font of FONT_METRICS) {
    expect(findFont(font.id), font.id).toBe(font)
    expect(findFont(font.family), font.family).toBe(font)
    expect(findFont(`  "${font.family.toUpperCase()}"  `), font.family).toBe(font)
    // Every generated row passes the validation a caller's own metrics object goes through.
    expect(requireFont(font)).toBe(font)
  }
  for (const face of LATIN_REFERENCE_FACES) expect(findLatinFace(face.family)).toBe(face)

  // The first family is "Foo, Cairo" (unknown); the comma inside the quotes is not a separator.
  expect(fontFromStack('"Foo, Cairo", Tajawal, sans-serif')?.family).toBe('Tajawal')
  expect(fontFromStack("'Foo, Cairo', sans-serif")).toBeNull()
  expect(fontFromStack('"Helvetica Neue", \'Cairo\' , sans-serif')?.family).toBe('Cairo')
  expect(fontFromStack('')).toBeNull()
  expect(fontFromStack(' , ,, ')).toBeNull()
  expect(fontFromStack([])).toBeNull()
  expect(fontFromStack('system-ui, -apple-system, sans-serif')).toBeNull()

  // An Arabic-script name, an empty name, whitespace, bidi controls: no key, so no match and no accidental hit.
  for (const name of ['القاهرة', '', '   ', '\u200f\u2067\u2069', '١٢٣', '😀']) {
    expect(fontKey(name).replace(/[0-9]/g, ''), JSON.stringify(name)).toBe('')
    expect(findFont(name), JSON.stringify(name)).toBeNull()
    expect(thrown(() => safeLineHeight(name)).code).toBe('TYP_UNKNOWN_FONT')
  }
  // A very long unknown name is reported, not searched for ever.
  expect(thrown(() => safeLineHeight('x'.repeat(200_000))).code).toBe('TYP_UNKNOWN_FONT')
})

// ------------------------------------------------------------------------------------------- metrics objects

test('TYP-91 a metrics object that cannot be a font is refused with TYP_INVALID_METRICS: inverted extents, broken alternates, non-numeric corpus bounds', () => {
  expect(safeLineHeight(PLAIN)).toBe(1.2)
  expect(safeLineHeight(PLAIN, { lines: 'multi' })).toBe(1.2)
  // Ink that never goes below the baseline is a font (depth −50: the lowest ink is 50 units above it) …
  expect(safeLineHeight({ ...PLAIN, extents: { unvocalised: [900, -50] } }, { lines: 'multi' })).toBe(0.85)
  // … but a top below the bottom is not, and used to come back as a negative line height.
  for (const unvocalised of [[100, -200], [-100, -200], [-300, 100]] as const) {
    expect(thrown(() => safeLineHeight({ ...PLAIN, extents: { unvocalised } }, { lines: 'multi' })).code, JSON.stringify(unvocalised)).toBe('TYP_INVALID_METRICS')
  }
  expect(thrown(() => safeLineHeight({ ...PLAIN, extents: { unvocalised: [900, 300], singleMark: [100, -200] } })).code).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => safeLineHeight({ ...PLAIN, alternates: [null] as never })).code).toBe('TYP_INVALID_METRICS')
  for (const alternates of ['win', {}, 42, { length: 1 }] as const) expect(thrown(() => safeLineHeight({ ...PLAIN, alternates: alternates as never })).code, JSON.stringify(alternates)).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => safeLineHeight({ ...PLAIN, alternates: [{ source: 'win', ascent: 0, descent: 0, lineGap: 0 }] })).code).toBe('TYP_INVALID_METRICS')
  // A corpus bound typed as text used to win the comparison by coercion and come back as the result.
  expect(thrown(() => safeLineHeight({ ...PLAIN, corpusBounds: { unvocalised: ['9', '9'] as never } })).code).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => safeLineHeight({ ...PLAIN, corpusBounds: { unvocalised: [Number.NaN, 1.5] } })).code).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => safeLineHeight({ ...PLAIN, corpusBounds: null as never })).code).toBe('TYP_INVALID_METRICS')
  // A valid one raises the result: [stacking, containment] = [1.3, 1.4] against a computed 1.2.
  expect(safeLineHeight({ ...PLAIN, corpusBounds: { unvocalised: [1.3, 1.4] } })).toBe(1.4)
  expect(safeLineHeight({ ...PLAIN, corpusBounds: { unvocalised: [1.3, 1.4] } }, { lines: 'multi' })).toBe(1.3)
  for (const bad of [null, undefined, 42, true, [], {}] as const) expect(thrown(() => safeLineHeight(bad as never)).code, String(bad)).toBe('TYP_INVALID_METRICS')
  const error = thrown(() => safeLineHeight({ ...PLAIN, extents: { unvocalised: [100, -200] } }))
  expect(error.problem.ar.length).toBeGreaterThan(10)
  expect(error.fix.en).toContain('[top, depth]')
})

test('TYP-92 options are validated where they are written, extreme sizes stay finite, and calls are repeatable and leave their inputs untouched', () => {
  // pixelSlackPx is refused even when no font size makes it take effect.
  expect(thrown(() => safeLineHeight('Cairo', { pixelSlackPx: -5 })).code).toBe('TYP_INVALID_OPTION')
  expect(thrown(() => safeLineHeight('Cairo', { pixelSlackPx: Number.NaN })).code).toBe('TYP_INVALID_OPTION')
  expect(safeLineHeight('Cairo', { pixelSlackPx: 0 })).toBe(1.7)
  for (const fontSizePx of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '15' as never]) {
    expect(thrown(() => safeLineHeight('Cairo', { fontSizePx })).code, String(fontSizePx)).toBe('TYP_INVALID_OPTION')
    expect(thrown(() => controlHeightFor('Cairo', fontSizePx)).code, String(fontSizePx)).toBe('TYP_INVALID_OPTION')
    expect(thrown(() => controlClipping('Cairo', { heightPx: 30, fontSizePx })).code, String(fontSizePx)).toBe('TYP_INVALID_OPTION')
    expect(thrown(() => blockEdgeOverflow('Cairo', { lineHeight: 1.5, fontSizePx })).code, String(fontSizePx)).toBe('TYP_INVALID_OPTION')
  }
  // Cairo, 1.7 by metrics. At 0.5px: ceil(0.85 + 2) = 3px → 6. At 1e6 px: 1 700 002px → 1.701 (rounded up to 0.001).
  expect(safeLineHeight('Cairo', { fontSizePx: 0.5 })).toBe(6)
  expect(safeLineHeight('Cairo', { fontSizePx: 1e6 })).toBe(1.701)
  expect(controlHeightFor('Cairo', 1e6, 0, { pixelSlackPx: 0 })).toBe(1_700_000)

  // Frozen inputs: nothing writes to the metrics object or the options.
  const frozen = Object.freeze({ ...PLAIN, alternates: Object.freeze([Object.freeze({ source: 'win' as const, ascent: 900, descent: 250, lineGap: 0 })]), extents: Object.freeze({ unvocalised: Object.freeze([900, 300] as const), singleMark: Object.freeze([1100, 500] as const), fullStack: Object.freeze([1300, 500] as const) }) })
  const options = Object.freeze({ fontSizePx: 15, tashkeel: true, lines: 'single' as const })
  const first = safeLineHeight(frozen, options)
  for (let i = 0; i < 5; i += 1) expect(safeLineHeight(frozen, options)).toBe(first)
  expect(lineHeightBounds(frozen)).toEqual(lineHeightBounds(frozen))
  expect(controlClipping(frozen, { heightPx: 30, fontSizePx: 15 })).toEqual(controlClipping(frozen, { heightPx: 30, fontSizePx: 15 }))
})

test('TYP-93 full tashkeel is never below single marks edge by edge: a full stack that sits higher but hangs less deep keeps the deeper single mark', () => {
  // k = 1000 − 400 = 600. singleMark [1300, 1000], fullStack [1400, 700] → ink of fully vocalised text [1400, 1000].
  const font: LineMetrics = { unitsPerEm: 1000, ascent: 1000, descent: 400, extents: { unvocalised: [900, 400], singleMark: [1300, 1000], fullStack: [1400, 700] } }
  // One line: max(2·1400 − 600, 2·1000 + 600) = 2600 → 2.6 (2.2 if the single mark's depth were dropped).
  expect(safeLineHeight(font, { tashkeel: true })).toBe(2.6)
  // Between lines: 1400 + 1000 → 2.4.
  expect(safeLineHeight(font, { tashkeel: true, lines: 'multi' })).toBe(2.4)
  // Sparse between lines: max(1300 + 400, 900 + 1000) = 1900 → 1.9. Single: 1300 + 1000 → 2.3.
  expect(lineHeightBounds(font)).toEqual({ single: { none: 1.4, sparse: 2.6, single: 2.6, full: 2.6 }, multi: { none: 1.3, sparse: 1.9, single: 2.3, full: 2.4 } })
  // The last line of a clamped block at line-height 2: depth 1.0 − (2 − 0.6) / 2 = 0.3em below the line box.
  expect(blockEdgeOverflow(font, { lineHeight: 2, tashkeel: true })).toEqual({ blockStart: 0.1, blockEnd: 0.3, unit: 'em' })
  // A control at 10px: 26px by metrics, and the block-end edge is the one that loses ink at 24px (1px per edge).
  expect(controlClipping(font, { heightPx: 24, fontSizePx: 10, tashkeel: true })).toMatchObject({ verdict: 'clips', metricHeightPx: 26, clipBlockStartPx: 0, clipBlockEndPx: 1, marginPx: -1 })
})

test('TYP-94 controlClipping at the boundaries: exactly the metric height is tight (fits without allowance), a hair below it clips, and the corpus floor clips without naming an edge', () => {
  // PLAIN at 10px needs 12px by metrics, 14px with one pixel per edge.
  expect(controlClipping(PLAIN, { heightPx: 12, fontSizePx: 10 })).toEqual({ verdict: 'tight', requiredHeightPx: 14, metricHeightPx: 12, clipBlockStartPx: 0, clipBlockEndPx: 0, marginPx: 0 })
  expect(controlClipping(PLAIN, { heightPx: 12, fontSizePx: 10, pixelSlackPx: 0 }).verdict).toBe('fits')
  expect(controlClipping(PLAIN, { heightPx: 11.99, fontSizePx: 10 }).verdict).toBe('clips')
  expect(controlClipping(PLAIN, { heightPx: 13.99, fontSizePx: 10 }).verdict).toBe('tight')
  expect(controlClipping(PLAIN, { heightPx: 14, fontSizePx: 10 }).verdict).toBe('fits')
  // Padding moves both clip edges inwards: 12 + 2·3 = 18.
  expect(controlClipping(PLAIN, { heightPx: 18, fontSizePx: 10, paddingBlockPx: 3 })).toMatchObject({ verdict: 'tight', metricHeightPx: 18, requiredHeightPx: 20 })
  expect(controlHeightFor(PLAIN, 10, 3)).toBe(20)
  // Padding larger than the control: both edges lose ink, and the amounts are symmetric for this symmetric font.
  expect(controlClipping(PLAIN, { heightPx: 10, fontSizePx: 10, paddingBlockPx: 20 })).toMatchObject({ verdict: 'clips', clipBlockStartPx: 21, clipBlockEndPx: 21, marginPx: -21 })

  // Estedad: the table's metric set gives 2·515 + 525 = 1555 → 1.555 (23.33px at 15px); the corpus, with a static
  // instance's own metrics, says 1.58, so the requirement is 1.58 × 15 = 23.7px. At 23.6px the table's set shows
  // no ink over either edge. The verdict follows the higher bound; no edge is named, and marginPx gives the amount.
  const estedad = controlClipping('Estedad', { heightPx: 23.6, fontSizePx: 15 })
  expect(estedad).toMatchObject({ verdict: 'clips', metricHeightPx: 23.7, clipBlockStartPx: 0, clipBlockEndPx: 0, marginPx: -0.05 })
  expect(controlClipping('Estedad', { heightPx: 23.7, fontSizePx: 15, pixelSlackPx: 0 }).verdict).toBe('fits')
})

// --------------------------------------------------------------------------------------------- CSS emission

test('TYP-95 @font-face text cannot end the rule, swallow what follows it or close a style element: open quotes, parentheses and comments are refused', () => {
  const css = (options: Parameters<typeof fontFaceFallbackCss>[2]): string => fontFaceFallbackCss('Cairo', 'Inter', options)
  const refused = (options: Parameters<typeof fontFaceFallbackCss>[2]): string => thrown(() => css(options)).code
  // Family: written inside double quotes. A form feed ends a CSS string like a line feed does.
  for (const family of ['a\fb', 'a\tb', 'a\u0000b', 'a\\b', 'a"b', '</style><script>', 'a{b', 'a}b', 'a;b', 'a\nb', '', '   ']) expect(refused({ family }), JSON.stringify(family)).toBe('TYP_UNSAFE_CSS_TEXT')
  // src: an open parenthesis, string or comment would take the rest of the style sheet with it.
  for (const src of ['local("Inter"', 'local("Inter)', "local('Inter)", 'local("Inter") /*', 'local("Inter"))', 'url(a) format("woff2"', 'local("Inter")\f', 'url("a\\"b")', 'url(</style>)', 'local("Inter")) url(a', ') local("Inter") (', 'local(Inter) "woff2', "local(Inter) 'woff2"]) expect(refused({ src }), src).toBe('TYP_UNSAFE_CSS_TEXT')
  for (const referenceSrc of ['local("Cairo"', 'local("Cairo") /* pin']) expect(refused({ referenceSrc }), referenceSrc).toBe('TYP_UNSAFE_CSS_TEXT')
  // unicode-range: U+ ranges only.
  for (const unicodeRange of ['U+0041 /*', 'U+0041-', '0041-005A', 'U+0041, ', 'U+GGGG', 'U+0041 U+0042', 'U+0041-005A-0060', 'U+1234567', 'all', '']) expect(refused({ unicodeRange }), unicodeRange).toBe('TYP_UNSAFE_CSS_TEXT')

  // What is legitimate still passes, unchanged.
  expect(css({ family: 'خط لاتيني مزاوَج' })).toContain('font-family: "خط لاتيني مزاوَج";')
  expect(css({ family: "Inter (d'appoint)" })).toContain(`font-family: "Inter (d'appoint)";`)
  expect(css({ src: 'url("/fonts/inter (1).woff2") format("woff2"), local(\'Inter\')' })).toContain('src: url("/fonts/inter (1).woff2") format("woff2"), local(\'Inter\');')
  expect(css({ src: 'url("/a/*b*/c.woff2")' })).toContain('src: url("/a/*b*/c.woff2");')
  // The other kind of quote inside a string does not close it.
  expect(css({ src: `url("/fonts/o'neil (bold).woff2")` })).toContain(`src: url("/fonts/o'neil (bold).woff2");`)
  expect(css({ src: `url('/fonts/a"b).woff2')` })).toContain(`src: url('/fonts/a"b).woff2');`)
  expect(css({ unicodeRange: 'u+0041-005a,U+4??, U+0025' })).toContain('unicode-range: u+0041-005a,U+4??, U+0025;')
  expect(css({ unicodeRange: LATIN_FULL_RANGE })).toContain('unicode-range: U+0000-024F;')
  // A caller's face whose name would break out of the default local("…") is refused as well.
  const hostile: FaceMetrics = { family: 'X"); } body { color: red', unitsPerEm: 1000, ascent: 900, descent: 200, lineGap: 0, xHeight: 500, capHeight: 700 }
  expect(thrown(() => fontFaceFallbackCss('Cairo', hostile)).code).toBe('TYP_UNSAFE_CSS_TEXT')
  const error = thrown(() => css({ src: 'local("Inter"' }))
  expect(error.fix.en).toContain('parenthesis')
  expect(error.fix.ar).toContain('src')

  // Numbers: a percentage is finite and not negative, or it is not written.
  expect([cssPercent(0), cssPercent(-0), cssPercent(1), cssPercent(0.945153), cssPercent(1.005), cssPercent(0.00004)]).toEqual(['0%', '0%', '100%', '94.52%', '100.5%', '0%'])
  for (const ratio of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0.1, '1' as never]) expect(thrown(() => cssPercent(ratio)).code, String(ratio)).toBe('TYP_INVALID_OPTION')
  // A declared x-height that makes the scale overflow is not a measurement: no "Infinity%" reaches the CSS.
  const degenerate: FaceMetrics = { family: 'Tiny', unitsPerEm: 1000, ascent: 900, descent: 200, lineGap: 0, xHeight: 6e-320, capHeight: 1e-319 }
  expect(thrown(() => pairFonts('Cairo', degenerate)).code).toBe('TYP_INVALID_METRICS')
  expect(thrown(() => fontFaceFallbackCss('Cairo', degenerate)).code).toBe('TYP_INVALID_METRICS')
  // Every pairing the table allows writes four plain percentages.
  for (const latin of LATIN_REFERENCE_FACES) {
    const text = fontFaceFallbackCss('Cairo', latin.family, { referenceSrc: 'local("Cairo")' })
    expect(text.match(/: \d+(?:\.\d{1,2})?%;/g), latin.family).toHaveLength(8)
    expect(text).not.toMatch(/NaN|Infinity|e[+-]\d/)
  }
})

// --------------------------------------------------------------------------------------------------- checks

test('TYP-96 direction: the declaration wins over the markup hint, upper case is read, and no other rule depends on direction', () => {
  const ellipsis = { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' }
  const warned = (findings: readonly TypographyFinding[]): boolean => findings.some((f) => f.code === 'TYP_ELLIPSIS_DIRECTION')
  expect(warned(typographyChecks({ ...ellipsis, direction: 'ltr' }))).toBe(true)
  expect(warned(typographyChecks({ ...ellipsis, direction: 'LTR' }))).toBe(true)
  expect(warned(typographyChecks(ellipsis, { direction: 'ltr' }))).toBe(true)
  expect(warned(typographyChecks({ ...ellipsis, direction: 'rtl' }))).toBe(false)
  expect(warned(typographyChecks(ellipsis, { direction: 'rtl' }))).toBe(false)
  expect(warned(typographyChecks(ellipsis))).toBe(false)
  // The element's own `direction` declaration is what the browser uses; a stale dir hint does not override it.
  expect(warned(typographyChecks({ ...ellipsis, direction: 'rtl' }, { direction: 'ltr' }))).toBe(false)
  expect(warned(typographyChecks({ ...ellipsis, direction: 'ltr' }, { direction: 'rtl' }))).toBe(true)
  // Without an ellipsis the direction changes nothing at all: same findings for rtl, ltr and no direction.
  const declarations = { 'font-family': 'Cairo', 'line-height': '1.2', 'letter-spacing': '0.02em', 'text-align': 'justify', 'text-transform': 'uppercase', 'font-style': 'italic', 'word-break': 'break-all' }
  const neutral = typographyChecks(declarations)
  expect(neutral.length).toBe(6)
  for (const direction of ['rtl', 'ltr'] as const) {
    expect(typographyChecks({ ...declarations, direction })).toEqual(neutral)
    expect(typographyChecks(declarations, { direction })).toEqual(neutral)
  }
})

test('TYP-97 property names are read as CSS reads them: any case, and vendor prefixes in both camelCase spellings; a clamped block is a paragraph, not one line', () => {
  for (const declarations of [{ 'LETTER-SPACING': '1px' }, { 'Letter-Spacing': '1px' }, { letterSpacing: '1px' }, { 'letter-Spacing': '1px' }, [['  letter-spacing ', ' 1px !IMPORTANT']] as const]) {
    expect(codes(typographyChecks(declarations)), JSON.stringify(declarations)).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  }
  // A custom property is not a declaration of the property it resembles.
  expect(typographyChecks({ '--letter-spacing': '1px', '--Line-Height': '1' })).toEqual([])
  // The last declaration of a pair list wins, as in a rule.
  expect(typographyChecks([['letter-spacing', '1px'], ['letter-spacing', '0']])).toEqual([])
  expect(codes(typographyChecks([['letter-spacing', '0'], ['LETTER-SPACING', '1px']]))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])

  // Cairo: 1.55 between lines, 1.7 for one clipping line. At 1.6 a two-line clamp is a paragraph: the stacking
  // bound holds, and what remains is the last line's descenders at the clip edge:
  // depth 0.484 − (1.6 − 0.732) / 2 = 0.05em below the last line box; the top 1.06 stays under (1.6 + 0.732) / 2.
  const clamp = { fontFamily: 'Cairo', lineHeight: 1.6, overflow: 'hidden', textOverflow: 'ellipsis' }
  for (const spelling of ['WebkitLineClamp', 'webkitLineClamp', '-webkit-line-clamp', '-WEBKIT-LINE-CLAMP', 'lineClamp', 'line-clamp']) {
    const findings = typographyChecks({ ...clamp, [spelling]: 2 })
    expect(codes(findings), spelling).toEqual(['TYP_CLAMP_EDGE_CLIPPED:error', 'TYP_ELLIPSIS_CONNECTED:info'])
    expect(findings[0]?.expected, spelling).toBe('padding-block: 0em 0.05em')
  }
  // The same declarations without the clamp are one clipping line, held to 1.7.
  expect(codes(typographyChecks(clamp))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:error', 'TYP_ELLIPSIS_CONNECTED:info'])
  expect(codes(typographyChecks({ ...clamp, lineClamp: 'none' }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:error', 'TYP_ELLIPSIS_CONNECTED:info'])
  // Enough block padding clears the clamp finding.
  expect(codes(typographyChecks({ ...clamp, WebkitLineClamp: 2, paddingBlock: '0 0.05em' }))).toEqual(['TYP_ELLIPSIS_CONNECTED:info'])
})

test('TYP-98 the overflow shorthand is read per axis: the second value is the block axis, hidden on the inline axis clips the block axis too, clip does not', () => {
  const line = (overflow: Record<string, string>): string[] => codes(typographyChecks({ 'font-family': 'Cairo', 'line-height': '1.6', 'white-space': 'nowrap', ...overflow }))
  const cut = ['TYP_LINE_HEIGHT_BELOW_SAFE:error']
  expect(line({ overflow: 'hidden' })).toEqual(cut)
  expect(line({ overflow: 'clip' })).toEqual(cut)
  expect(line({ overflow: 'HIDDEN' })).toEqual(cut)
  expect(line({ OVERFLOW: 'hidden' })).toEqual(cut)
  expect(line({ overflow: 'auto hidden' })).toEqual(cut)
  expect(line({ overflow: 'visible clip' })).toEqual(cut)
  expect(line({ overflow: 'hidden visible' })).toEqual(cut)
  expect(line({ overflow: 'hidden auto' })).toEqual(cut)
  expect(line({ 'overflow-y': 'hidden' })).toEqual(cut)
  expect(line({ 'overflow-block': 'clip' })).toEqual(cut)
  // Not a block-axis clip: 1.6 is above Cairo's paragraph bound (1.55), so nothing is reported.
  expect(line({ overflow: 'clip visible' })).toEqual([])
  expect(line({ overflow: 'visible' })).toEqual([])
  expect(line({ 'overflow-x': 'hidden' })).toEqual([])
  expect(line({ 'overflow-inline': 'clip' })).toEqual([])
  expect(line({})).toEqual([])
})

test('TYP-99 script and tashkeel detection on hostile samples: signs, three digit systems, tatweel, bidi controls, surrogate pairs, both normalisation forms, Quranic marks', () => {
  // × and ÷ sit in the Latin-1 block and are not letters: an Arabic-Indic sum is not Latin text.
  expect(detectScript('٣ × ٤ ÷ ٢ = ٦')).toBeNull()
  expect(detectScript('×÷')).toBeNull()
  expect(detectScript('é')).toBe('latin')
  expect(codes(typographyChecks({ 'letter-spacing': '1px' }, { text: '٣ × ٤ = ١٢' }))).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
  // Digits of three systems, punctuation, whitespace, bidi controls, emoji: no letters, so no script; the
  // stated script (default Arabic) then decides.
  for (const sample of ['', '   \n\t', '١٢٣ 456 ۷۸۹', '٪ ؟ ، ؛', '\u200e\u200f\u202a\u202c\u2066\u2067\u2069', '😀👍🏽', '𞸀𞸁', '\u0651\u064e']) {
    expect(detectScript(sample), JSON.stringify(sample)).toBeNull()
    expect(codes(typographyChecks({ 'letter-spacing': '1px' }, { text: sample })), JSON.stringify(sample)).toEqual(['TYP_LETTER_SPACING_ARABIC:error'])
    expect(typographyChecks({ 'letter-spacing': '1px' }, { text: sample, script: 'latin' }), JSON.stringify(sample)).toEqual([])
  }
  expect(detectScript('ـــ')).toBe('arabic')
  expect(detectScript('ﷺ')).toBe('arabic')
  expect(detectScript('پچژگ')).toBe('arabic')
  expect(detectScript('\u2067كود\u2069 \u2066SKU-12\u2069')).toBe('mixed')
  expect(detectScript('😀 a')).toBe('latin')
  expect(detectScript('😀 ب')).toBe('arabic')

  expect(detectTashkeel('')).toBe('none')
  expect(detectTashkeel('ـــ ١٢٣ abc')).toBe('none')
  expect(detectTashkeel('مـَـد')).toBe('single')
  expect(detectTashkeel('بَ\u200dبَ')).toBe('single')
  expect(detectTashkeel('مُحَمَّد')).toBe('full')
  // The same letters in NFC and NFD give the same answer: a decomposed hamza is not a second mark.
  for (const word of ['أَحمد', 'إِسلام', 'مُؤَسسة', 'آمِن', 'شيءٌ', 'مُحَمَّدٌ', 'قرآن']) {
    expect(detectTashkeel(word.normalize('NFD')), word).toBe(detectTashkeel(word.normalize('NFC')))
  }
  expect(detectTashkeel('أَحمد'.normalize('NFD'))).toBe('single')
  expect(detectTashkeel('قرآن'.normalize('NFD'))).toBe('none')
  // Quranic annotation marks, honorifics and the marks after U+0655 are marks: such text is never "unvocalised".
  for (const mark of ['\u06e1', '\u06d6', '\u06ed', '\u0656', '\u065f', '\u0610', '\u08f0', '\u08ca', '\u08ff', '\u0670']) expect(detectTashkeel(`ب${mark}`), mark.codePointAt(0)?.toString(16)).toBe('single')
  expect(detectTashkeel('ٱلۡحَمۡدُ لِلَّهِ')).toBe('full')
  // Not marks: the end-of-ayah sign, the Arabic-Indic digits, tatweel, the disputed end of ayah (a format character).
  for (const other of ['\u06dd', '\u0660', '\u0640', '\u08e2', '\u06e5']) expect(detectTashkeel(`ب${other}ب`), other.codePointAt(0)?.toString(16)).toBe('none')

  // Budget: a megabyte-sized sample is scanned in well under half a second.
  const long = 'نص عربي طويل بلا تشكيل '.repeat(50_000)
  const started = performance.now()
  expect(detectScript(long)).toBe('arabic')
  expect(detectTashkeel(long)).toBe('none')
  expect(detectTashkeel(`${long}ّ\u064e`)).toBe('full')
  expect(performance.now() - started).toBeLessThan(500)
})

test('TYP-100 check context: a bad font size is an error with a fix, not a silent pass; values in other digit systems are not evaluated; the bold threshold is exactly 600', () => {
  for (const fontSizePx of [0, -13, Number.NaN, Number.POSITIVE_INFINITY, '13' as never]) {
    const error = thrown(() => typographyChecks({ 'font-family': 'Cairo', 'line-height': '20px' }, { fontSizePx }))
    expect(error.code, String(fontSizePx)).toBe('TYP_INVALID_OPTION')
    expect(error.fix.ar).toContain('px')
  }
  // 20px over 13px = 1.538 < 1.55; over 12px = 1.667.
  expect(codes(typographyChecks({ 'font-family': 'Cairo', 'line-height': '20px' }, { fontSizePx: 13 }))).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  expect(typographyChecks({ 'font-family': 'Cairo', 'line-height': '20px' }, { fontSizePx: 12 })).toEqual([])
  // A declared size of zero is no size: the px line height stays unevaluated instead of dividing by it.
  expect(codes(typographyChecks({ 'font-family': 'Cairo', 'line-height': '20px', 'font-size': '0px' }))).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
  expect(thrown(() => typographyChecks({ 'line-height': '1' }, { font: 'Helvetica' })).code).toBe('TYP_UNKNOWN_FONT')
  expect(thrown(() => typographyChecks({}, { tashkeel: 'heavy' as never })).code).toBe('TYP_INVALID_OPTION')

  // CSS numbers are ASCII. Arabic-Indic or Extended digits, exponents and NaN are reported, never read as zero.
  for (const value of ['٠٫٥em', '۰٫۵em', '٠', '1e-3em', 'NaN', '0,5px', '1 px', '--1px']) {
    expect(codes(typographyChecks({ 'letter-spacing': value })), value).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
    expect(codes(typographyChecks({ 'font-family': 'Cairo', 'line-height': value })), value).toEqual(['TYP_VALUE_NOT_EVALUATED:info'])
  }
  for (const zero of ['0', '-0', '+0', '0.0em', '.0px', '0%', 0]) expect(typographyChecks({ 'letter-spacing': zero }), String(zero)).toEqual([])
  expect(typographyChecks({ 'letter-spacing': '   ', 'line-height': '' })).toEqual([])

  // Synthetic bold: requested ≥ 600 and the family's heaviest weight < 600. A row-shaped object stands in for a
  // family whose heaviest weight is exactly 600 (the table has none between 600 and 699).
  const row = (weights: readonly number[]) => ({ ...PLAIN, family: 'Probe', weights, italic: false })
  const bold = (weights: readonly number[], weight: string | number): string[] => codes(typographyChecks({ 'font-weight': weight }, { font: row(weights) as LineMetrics }))
  expect(bold([400, 500], 600)).toEqual(['TYP_SYNTHETIC_BOLD:warning'])
  expect(bold([400, 500], 'bold')).toEqual(['TYP_SYNTHETIC_BOLD:warning'])
  expect(bold([400, 500], 599)).toEqual([])
  expect(bold([400, 599], 700)).toEqual(['TYP_SYNTHETIC_BOLD:warning'])
  expect(bold([400, 600], 900)).toEqual([])
  expect(bold([400, 600], 'bold')).toEqual([])
  expect(bold([400, 500], 'normal')).toEqual([])
})

test('TYP-101 a paragraph with a detected single mark at the proposed body leading is an info, below the sparse bound a warning, and a stated level keeps the strict reading', () => {
  for (const family of ['Cairo', 'IBM Plex Sans Arabic', 'Noto Naskh Arabic', 'Readex Pro', 'Amiri']) {
    const { body, heading } = leadingFor(family)
    const single = safeLineHeight(family, { lines: 'multi', tashkeel: 'single' })
    expect(single, family).toBeGreaterThan(body)
    const declarations = { 'font-family': family, 'line-height': String(body) }
    // The value the proposal ships as typography.leading.body, on the kind of text it is defined for.
    const atBody = typographyChecks(declarations, { text: 'شكرًا لك، مرحبًا بك' })
    expect(codes(atBody), family).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:info'])
    expect(atBody[0]?.expected, family).toBe(String(single))
    // Bare text at that value raises nothing; a caller who states dense single marks is held to the full bound.
    expect(typographyChecks(declarations, { text: 'شكرا لك' }), family).toEqual([])
    expect(codes(typographyChecks(declarations, { tashkeel: 'single' })), family).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
    expect(typographyChecks(declarations, { tashkeel: 'sparse' }), family).toEqual([])
    // Below the sparse bound the detected mark is a warning again.
    expect(codes(typographyChecks({ 'font-family': family, 'line-height': String(heading) }, { text: 'شكرًا لك' })), family).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:warning'])
  }
  // One clipping line has no sparse tier: a single mark is the whole problem. Cairo: 2.2.
  const line = typographyChecks({ 'font-family': 'Cairo', 'line-height': '1.8', overflow: 'hidden', 'white-space': 'nowrap' }, { text: 'شكرًا' })
  expect(codes(line)).toEqual(['TYP_LINE_HEIGHT_BELOW_SAFE:error'])
  expect(line[0]?.expected).toBe('2.2')
})

// ------------------------------------------------------------------------------------------- token proposal

test('TYP-102 headingScale refuses sizes that are not positive numbers instead of emitting NaN, Infinity or negative pixel tokens', () => {
  expect(headingScale(15, 18)).toEqual({ sm: 18, md: 22, lg: 26, xl: 31 })
  // The ratio is what continues: doubling both sizes doubles the unrounded steps (36, 43.2, 51.84, 62.2).
  expect(headingScale(30, 36)).toEqual({ sm: 36, md: 43, lg: 52, xl: 62 })
  expect(headingScale(16, 16)).toEqual({ sm: 16, md: 16, lg: 16, xl: 16 })
  for (const [font, title] of [[0, 18], [15, 0], [-15, 18], [15, -18], [Number.NaN, 18], [15, Number.NaN], [Number.POSITIVE_INFINITY, 18], [15, Number.POSITIVE_INFINITY], ['15' as never, 18]] as const) {
    const error = thrown(() => headingScale(font, title))
    expect(error.code, `${font}/${title}`).toBe('TYP_INVALID_OPTION')
    expect(error.fix.ar.length).toBeGreaterThan(10)
    expect(thrown(() => typographyContextOverrides(font, title)).code, `${font}/${title}`).toBe('TYP_INVALID_OPTION')
  }
  for (const token of typographyContextOverrides(13, 15)) expect(Number.isInteger((token.value as { value: number }).value) && (token.value as { value: number }).value > 0, token.path).toBe(true)
})

// ----------------------------------------------------------------------------------------------- properties

interface RandomFont extends LineMetrics {
  readonly extents: { readonly unvocalised: readonly [number, number]; readonly singleMark: readonly [number, number]; readonly fullStack: readonly [number, number]; readonly latinBasic: readonly [number, number] | null }
}
function randomFont(random: () => number): RandomFont {
  const unitsPerEm = [1000, 1024, 2048, 2816][int(random, 0, 3)] as number
  const u = (min: number, max: number): number => Math.round((int(random, min, max) / 1000) * unitsPerEm)
  const unvocalised = [u(600, 1100), u(100, 600)] as const
  // Marks are free to sit lower or higher than the bare letters on either edge: the functions must not assume order.
  const singleMark = [u(500, 1500), u(50, 1000)] as const
  const fullStack = [u(500, 1800), u(50, 1000)] as const
  const alternates = random() < 0.5 ? [{ source: 'win' as const, ascent: u(700, 1400), descent: u(150, 700), lineGap: 0 }] : []
  return { unitsPerEm, ascent: u(700, 1300), descent: u(150, 650), alternates, extents: { unvocalised, singleMark, fullStack, latinBasic: random() < 0.7 ? [u(600, 900), u(100, 300)] : null } }
}

test('TYP-103 property (mulberry32 seed 51623, 700 fonts): the clip verdict equals a naive walk over both clip edges, one line is never below a paragraph, and no overflow remains at the safe value', () => {
  const random = mulberry32(51623)
  for (let n = 0; n < 700; n += 1) {
    const font = randomFont(random)
    const level = LEVELS[int(random, 0, 3)] as TashkeelLevel
    const fontSizePx = int(random, 9, 40)
    const paddingBlockPx = int(random, 0, 4)
    const upm = font.unitsPerEm

    // Naive model. The ink of the level is the union of everything lighter; the line box is centred in the control,
    // so for each metric set the baseline is H/2 + (A − D)·S/2 below the top; ink must stay between the two clip edges.
    const pieces = [font.extents.unvocalised, font.extents.latinBasic, ...(level === 'none' ? [] : [font.extents.singleMark]), ...(level === 'full' ? [font.extents.fullStack] : [])].filter((e): e is readonly [number, number] => e !== null)
    const top = Math.max(...pieces.map((e) => e[0]))
    const depth = Math.max(...pieces.map((e) => e[1]))
    const sets = [{ ascent: font.ascent, descent: font.descent }, ...(font.alternates ?? [])]
    const overBy = (heightPx: number): number =>
      Math.max(
        ...sets.map((set) => {
          const baseline = heightPx / 2 + ((set.ascent - set.descent) * fontSizePx) / upm / 2
          return Math.max(paddingBlockPx - (baseline - (top * fontSizePx) / upm), baseline + (depth * fontSizePx) / upm - (heightPx - paddingBlockPx))
        }),
      )
    const need = controlHeightFor(font, fontSizePx, paddingBlockPx, { tashkeel: level, pixelSlackPx: 0 })
    for (const heightPx of [need - 3.5, need - 1.5, need + 0.5, need + 2.5, need + 9.5]) {
      if (heightPx <= 0) continue
      const result = controlClipping(font, { heightPx, fontSizePx, paddingBlockPx, tashkeel: level })
      const naive = overBy(heightPx)
      expect(result.verdict === 'clips', `#${n} ${level} ${heightPx}`).toBe(naive > 1e-6)
      expect(Math.max(result.clipBlockStartPx, result.clipBlockEndPx), `#${n} ${level} ${heightPx}`).toBeCloseTo(Math.max(0, naive), 1)
      expect(result.verdict === 'fits', `#${n} ${level} ${heightPx}`).toBe(naive <= -1 + 1e-6)
    }

    const bounds = lineHeightBounds(font)
    for (const each of LEVELS) expect(bounds.single[each], `#${n} ${each}`).toBeGreaterThanOrEqual(bounds.multi[each])
    // At the one-line value nothing reaches past the line box, at any level up to the one asked for.
    const safe = safeLineHeight(font, { tashkeel: level })
    expect(blockEdgeOverflow(font, { lineHeight: safe, tashkeel: level }), `#${n} ${level}`).toEqual({ blockStart: 0, blockEnd: 0, unit: 'em' })
    // … and 0.05 below it something does, on at least one edge (the bound is rounded up by less than 0.01).
    const below = blockEdgeOverflow(font, { lineHeight: safe - 0.05, tashkeel: level })
    expect(below.blockStart + below.blockEnd, `#${n} ${level}`).toBeGreaterThan(0)
    // Pixels: the snapped value times the size is a whole number of pixels and grows with the level.
    const px = LEVELS.map((each) => Math.round(safeLineHeight(font, { tashkeel: each, fontSizePx }) * fontSizePx))
    expect([...px].sort((a, b) => a - b), `#${n}`).toEqual(px)
  }
})

test('TYP-104 property (mulberry32 seed 8086, 600 samples): detection ignores digits, tatweel, bidi controls and emoji around the letters, and never sees a mark that is not there', () => {
  const random = mulberry32(8086)
  const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءآأإؤئةى'
  const NOISE = ['٠', '٩', '۰', '۹', '0', '9', 'ـ', ' ', '\u00a0', '\u200f', '\u200e', '\u2067', '\u2069', '\u200c', '\u200d', '،', '؟', '.', '😀', '×', '\n']
  const MARKS = ['\u064b', '\u064e', '\u064f', '\u0650', '\u0652', '\u0670']
  const pick = <V>(list: readonly V[]): V => list[int(random, 0, list.length - 1)] as V
  for (let n = 0; n < 600; n += 1) {
    // Naive model: build the sample and remember what went in.
    let text = ''
    let marked = false
    let stacked = false
    const letters = int(random, 1, 12)
    for (let i = 0; i < letters; i += 1) {
      for (let j = int(random, 0, 2); j > 0; j -= 1) text += pick(NOISE)
      text += pick([...LETTERS])
      const kind = random()
      if (kind < 0.15) {
        text += `\u0651${pick(MARKS)}`
        stacked = true
      } else if (kind < 0.4) {
        text += pick(MARKS)
        marked = true
      }
    }
    for (let j = int(random, 0, 2); j > 0; j -= 1) text += pick(NOISE)
    expect(detectScript(text), JSON.stringify(text)).toBe('arabic')
    expect(detectScript(`${text} ok`), JSON.stringify(text)).toBe('mixed')
    const expected = stacked ? 'full' : marked ? 'single' : 'none'
    expect(detectTashkeel(text), JSON.stringify(text)).toBe(expected)
    expect(detectTashkeel(text.normalize('NFD')), JSON.stringify(text)).toBe(expected)
    // Detection is a pure function of the sample: asking twice, or about the sample doubled, changes nothing.
    expect(detectTashkeel(text + text), JSON.stringify(text)).toBe(expected)
  }
})
