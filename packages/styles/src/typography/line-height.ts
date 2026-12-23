/**
 * Line heights and control heights derived from a font's own measurements.
 *
 * THE MODEL (CSS 2.1 §10.8 inline box model, one font per line)
 *
 *   S   font size in px               A, D  ascent and descent of the metric set the browser uses, in em
 *   L   unitless line-height          T, B  highest and deepest ink of the scenario, in em (B positive, below)
 *   k   A − D
 *
 * The content area of an inline box is A + D high; the difference to the line box, L − (A + D), is split in two
 * equal halves above and below (half-leading). So the baseline sits (L + k) / 2 below the top of the line box and
 * (L − k) / 2 above its bottom.
 *
 *   containment   ink stays inside its own line box:      T ≤ (L + k) / 2  and  B ≤ (L − k) / 2
 *                 ⇔  L ≥ max(2T − k, 2B + k)
 *   stacking      ink of two consecutive lines never meets: the deepest ink of one line and the highest ink of
 *                 the next are L apart baseline to baseline  ⇔  L ≥ T + B
 *
 * containment ≥ stacking always (a maximum is never below the mean of its two terms), so a single-line box is the
 * stricter case. A browser may read A and D from hhea, OS/2 typo or OS/2 win depending on platform and on the
 * font's USE_TYPO_METRICS flag; containment is the maximum over the sets the table lists. Stacking does not depend
 * on the metric set.
 *
 * WHICH BOUND ANSWERS WHICH QUESTION
 *
 *   lines: 'single'   a box that is exactly one line box and clips (overflow: hidden with text-overflow: ellipsis,
 *                     a one-line cell): containment.
 *   lines: 'multi'    a paragraph: stacking between its lines. Its first and last line still meet the container
 *                     edge; `blockEdgeOverflow` says how far ink reaches past them, which is the block padding a
 *                     clipping multi-line container needs.
 *   a control         a fixed-height box with the line box centred in it: the half-leading cancels, the baseline
 *                     sits H/2 + kS/2 below the top whatever the line-height is, and the box must be
 *                     H ≥ max(2T − k, 2B + k)·S high (plus padding). That is `controlHeightFor`.
 *
 * PIXELS. With `fontSizePx` the result is snapped: the bound in px, plus `pixelSlackPx` (default 1) at each of
 * the two edges, rounded up to a whole pixel, divided by the font size. The slack stands for integer rounding of
 * ascent, descent and half-leading and for anti-aliasing at the ink edge. It is an allowance, not a measurement:
 * no browser was run. Without `fontSizePx` the result is the metric bound alone, rounded up to 0.01.
 *
 * CORPUS FLOOR. The corpus derived the same bounds per measured file with that file's own vertical metrics; the
 * table carries one metric set per family. Where the corpus bound is higher than this computation rounded up
 * (Estedad and Tajawal in corpus b833d48, whose static instances carry other metrics), the corpus bound is used.
 */
import type { InkExtent } from '../generated/font-metrics'
import { TypographyError } from './errors'
import { requireFont, type FontRef, type LineMetrics } from './metrics'

/**
 * How much tashkeel the text carries.
 *   'none'    no marks
 *   'sparse'  occasional single marks (شكرًا، مرحبًا، مدّة): of two lines that face each other, at most one carries a
 *             mark at the same place. A risk tier for ordinary interface copy, not a guarantee.
 *   'single'  at most one mark per letter, anywhere
 *   'full'    fully vocalised text: shadda with a vowel above, kasra below
 */
export type TashkeelLevel = 'none' | 'sparse' | 'single' | 'full'
/** `false` is 'none' and `true` is 'full'. */
export type TashkeelOption = boolean | TashkeelLevel

export interface SafeLineHeightOptions {
  /** Font size in CSS px. When given, the result is snapped to whole pixels with the rounding allowance. */
  readonly fontSizePx?: number
  /** Default `false`: unvocalised text. */
  readonly tashkeel?: TashkeelOption
  /** Default `'single'`: one clipping line box. `'multi'`: distance between the lines of a paragraph. */
  readonly lines?: 'single' | 'multi'
  /** Allowance per ink edge for pixel rounding, in px. Default 1. Only used with `fontSizePx`. */
  readonly pixelSlackPx?: number
}

const LEVELS: readonly TashkeelLevel[] = ['none', 'sparse', 'single', 'full']
const EPSILON = 1e-9
/** Round up to `digits` decimals, tolerant of binary noise (1.7000000000000002 stays 1.7); never returns -0. */
const ceilTo = (value: number, digits: number): number => {
  const rounded = Math.ceil(value * 10 ** digits - EPSILON) / 10 ** digits
  return rounded === 0 ? 0 : rounded
}
const round2 = (value: number): number => Math.round(value * 100) / 100

function option(name: string, value: unknown, expected: string, expectedAr: string): TypographyError {
  return new TypographyError(
    'TYP_INVALID_OPTION',
    { ar: `قيمة الخيار ${name} غير صالحة: ${String(value)}.`, en: `The option ${name} is not valid: ${String(value)}.` },
    { ar: `المطلوب: ${expectedAr}.`, en: `Expected: ${expected}.` },
  )
}

export function tashkeelLevel(value: TashkeelOption | undefined): TashkeelLevel {
  if (value === undefined || value === false) return 'none'
  if (value === true) return 'full'
  if (LEVELS.includes(value)) return value
  throw option('tashkeel', value, "false, true, 'none', 'sparse', 'single' or 'full'", "false أو true أو 'none' أو 'sparse' أو 'single' أو 'full'")
}

function positive(name: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw option(name, value, 'a positive number of CSS px', 'عدد موجب بوحدة px')
  return value
}
function nonNegative(name: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw option(name, value, 'zero or a positive number of CSS px', 'صفر أو عدد موجب بوحدة px')
  return value
}

interface Ink {
  readonly top: number
  readonly depth: number
}
const union = (a: Ink, b: InkExtent | null | undefined): Ink => (b === null || b === undefined ? a : { top: Math.max(a.top, b[0]), depth: Math.max(a.depth, b[1]) })

/** Letters without marks together with the family's own Basic Latin: what an interface line holds at least. */
function plainInk(font: LineMetrics): Ink {
  return union({ top: font.extents.unvocalised[0], depth: font.extents.unvocalised[1] }, font.extents.latinBasic)
}

function markedInk(font: LineMetrics, key: 'singleMark' | 'fullStack'): Ink {
  const extent = font.extents[key]
  if (extent === undefined) {
    throw new TypographyError(
      'TYP_EXTENT_NOT_MEASURED',
      { ar: `كائن القياسات لا يحمل extents.${key}، ولا نخمّن امتداد التشكيل من الحروف المجردة.`, en: `The metrics object carries no extents.${key}, and the reach of tashkeel is not guessed from bare letters.` },
      { ar: `أضف extents.${key} على هيئة [top, depth] مقيسة من الخط، أو اطلب tashkeel: false.`, en: `Add extents.${key} as [top, depth] measured from the font, or ask for tashkeel: false.` },
    )
  }
  const base = union(plainInk(font), extent)
  return key === 'fullStack' ? union(base, font.extents.singleMark) : base
}

/** k = A − D for every metric set a browser may use. */
function baselineShifts(font: LineMetrics): readonly number[] {
  return [font.ascent - font.descent, ...(font.alternates ?? []).map((set) => set.ascent - set.descent)]
}

const containmentUnits = (font: LineMetrics, ink: Ink): number => Math.max(...baselineShifts(font).map((k) => Math.max(2 * ink.top - k, 2 * ink.depth + k)))

/** The computed bound in em, raised to the corpus bound where that one is higher than the computation rounded up. */
function withCorpusFloor(units: number, unitsPerEm: number, corpus: number | undefined): number {
  const ratio = units / unitsPerEm
  return corpus !== undefined && corpus > ceilTo(ratio, 2) + EPSILON ? corpus : ratio
}

/**
 * The unrounded bound in em for one level. Levels are cumulative: a level is never below a lighter one, so the
 * result is monotonic in mark stacking by construction.
 */
function boundEm(font: LineMetrics, level: TashkeelLevel, lines: 'single' | 'multi'): number {
  const upm = font.unitsPerEm
  const corpus = font.corpusBounds
  const plain = plainInk(font)
  const at = lines === 'single' ? 1 : 0
  const measure = (ink: Ink): number => (lines === 'single' ? containmentUnits(font, ink) : ink.top + ink.depth)

  let bound = withCorpusFloor(measure(plain), upm, corpus?.unvocalisedWithLatin?.[at] ?? corpus?.unvocalised?.[at])
  if (level === 'none') return bound

  const single = markedInk(font, 'singleMark')
  if (lines === 'multi') {
    // One of two facing lines is marked: its mark meets the other line's bare ink.
    bound = Math.max(bound, Math.max(single.top + plain.depth, plain.top + single.depth) / upm)
    if (level === 'sparse') return bound
  }
  // In one clipping line box a single mark is already the whole problem: 'sparse' equals 'single'.
  bound = Math.max(bound, withCorpusFloor(measure(single), upm, corpus?.singleMark?.[at]))
  if (level === 'sparse' || level === 'single') return bound

  return Math.max(bound, withCorpusFloor(measure(markedInk(font, 'fullStack')), upm, corpus?.fullStack?.[at]))
}

function linesOption(value: unknown): 'single' | 'multi' {
  if (value === undefined || value === 'single') return 'single'
  if (value === 'multi') return 'multi'
  throw option('lines', value, "'single' or 'multi'", "'single' أو 'multi'")
}

/**
 * The smallest unitless `line-height` at which the tallest marks and the deepest descenders of a font are not cut
 * by a clipping container (`lines: 'single'`) or do not meet the next line (`lines: 'multi'`).
 *
 *   safeLineHeight('Cairo')                       // 1.7
 *   safeLineHeight('Cairo', { tashkeel: true })   // 2.34
 *
 * Without `fontSizePx` the value is the metric bound rounded up to 0.01. With it, the value is snapped to whole
 * pixels and includes the rounding allowance (see the file comment), rounded up to 0.001.
 */
export function safeLineHeight(font: FontRef, options: SafeLineHeightOptions = {}): number {
  const metrics = requireFont(font)
  const bound = boundEm(metrics, tashkeelLevel(options.tashkeel), linesOption(options.lines))
  // Validated even when unused, so a bad value is reported where it is written and not only once a size is added.
  const slack = options.pixelSlackPx === undefined ? 1 : nonNegative('pixelSlackPx', options.pixelSlackPx)
  if (options.fontSizePx === undefined) return ceilTo(bound, 2)
  const size = positive('fontSizePx', options.fontSizePx)
  const wholePx = Math.ceil(bound * size + 2 * slack - EPSILON)
  return ceilTo(wholePx / size, 3)
}

export interface LineHeightBounds {
  /** One clipping line box (containment). 'sparse' equals 'single' here. */
  readonly single: Readonly<Record<TashkeelLevel, number>>
  /** Distance between the lines of a paragraph (stacking). */
  readonly multi: Readonly<Record<TashkeelLevel, number>>
}

/** Every metric bound of a font at once, rounded up to 0.01. Throws `TYP_EXTENT_NOT_MEASURED` when a metrics object lacks the marked extents: they are never guessed. */
export function lineHeightBounds(font: FontRef): LineHeightBounds {
  const metrics = requireFont(font)
  const row = (lines: 'single' | 'multi'): Record<TashkeelLevel, number> => ({
    none: ceilTo(boundEm(metrics, 'none', lines), 2),
    sparse: ceilTo(boundEm(metrics, 'sparse', lines), 2),
    single: ceilTo(boundEm(metrics, 'single', lines), 2),
    full: ceilTo(boundEm(metrics, 'full', lines), 2),
  })
  return { single: row('single'), multi: row('multi') }
}

export interface ControlHeightOptions {
  /** Default `false`: unvocalised text. */
  readonly tashkeel?: TashkeelOption
  /** Allowance per ink edge for pixel rounding, in px. Default 1; 0 gives the bare metric height. */
  readonly pixelSlackPx?: number
}

/**
 * The smallest height in whole px of a fixed-height control whose text line is centred in it, such that ink is
 * not cut at the control's clip edge.
 *
 * `paddingBlockPx` is the distance per side between the outer edge and the edge ink may reach. Pass the border
 * width to model the real clip edge (overflow clips at the padding box), or border plus padding to keep the
 * padding clear of ink.
 *
 *   controlHeightFor('IBM Plex Sans Arabic', 15, 1)   // 30
 */
export function controlHeightFor(font: FontRef, fontSizePx: number, paddingBlockPx = 0, options: ControlHeightOptions = {}): number {
  const metrics = requireFont(font)
  const size = positive('fontSizePx', fontSizePx)
  const padding = nonNegative('paddingBlockPx', paddingBlockPx)
  const slack = options.pixelSlackPx === undefined ? 1 : nonNegative('pixelSlackPx', options.pixelSlackPx)
  const bound = boundEm(metrics, tashkeelLevel(options.tashkeel), 'single')
  return Math.ceil(bound * size + 2 * slack + 2 * padding - EPSILON)
}

export interface ControlClippingInput extends ControlHeightOptions {
  readonly heightPx: number
  readonly fontSizePx: number
  /** See `controlHeightFor`. Default 0. */
  readonly paddingBlockPx?: number
}

export interface ControlClipping {
  /**
   * 'fits'   the height covers the metric bound and the rounding allowance
   * 'tight'  the height covers the metric bound, but the spare room is smaller than the rounding allowance:
   *          whether a pixel row is lost depends on the renderer and needs a browser check
   * 'clips'  the height is below the metric bound: ink is cut whatever the rounding
   */
  readonly verdict: 'fits' | 'tight' | 'clips'
  /** `controlHeightFor` with the same inputs: whole px, allowance included. */
  readonly requiredHeightPx: number
  /** The bare metric requirement in px, padding included, no allowance. */
  readonly metricHeightPx: number
  /**
   * Ink beyond the block-start clip edge by the metrics the table carries, in px (0 when none).
   *
   * Both edges can be 0 under a `'clips'` verdict: where the bound is the corpus floor (a static instance of the
   * family has other vertical metrics than the ones carried here; Estedad in corpus b833d48), the table cannot
   * say which edge that instance loses. `marginPx` then still gives the amount.
   */
  readonly clipBlockStartPx: number
  /** Ink beyond the block-end clip edge by the metrics the table carries, in px (0 when none). See `clipBlockStartPx`. */
  readonly clipBlockEndPx: number
  /** Spare room per edge over the metric requirement, in px; negative when it clips. */
  readonly marginPx: number
}

/** Check one control height against a font: does the text fit, is it within the rounding allowance, or is it cut. */
export function controlClipping(font: FontRef, input: ControlClippingInput): ControlClipping {
  const metrics = requireFont(font)
  const height = positive('heightPx', input.heightPx)
  const size = positive('fontSizePx', input.fontSizePx)
  const padding = nonNegative('paddingBlockPx', input.paddingBlockPx ?? 0)
  const slack = input.pixelSlackPx === undefined ? 1 : nonNegative('pixelSlackPx', input.pixelSlackPx)
  const level = tashkeelLevel(input.tashkeel)
  const ink = level === 'none' ? plainInk(metrics) : markedInk(metrics, level === 'full' ? 'fullStack' : 'singleMark')
  const em = size / metrics.unitsPerEm
  const half = height / 2 - padding
  // The line box is centred: the baseline is half + k·S/2 below the clip edge at block-start.
  const shifts = baselineShifts(metrics)
  const start = Math.max(...shifts.map((k) => (ink.top - k / 2) * em - half))
  const end = Math.max(...shifts.map((k) => (ink.depth + k / 2) * em - half))
  const metric = boundEm(metrics, level, 'single') * size + 2 * padding
  const verdict = height >= metric + 2 * slack - EPSILON ? 'fits' : height >= metric - EPSILON ? 'tight' : 'clips'
  return {
    verdict,
    requiredHeightPx: Math.ceil(metric + 2 * slack - EPSILON),
    metricHeightPx: round2(metric),
    clipBlockStartPx: round2(Math.max(0, start)),
    clipBlockEndPx: round2(Math.max(0, end)),
    marginPx: round2((height - metric) / 2),
  }
}

export interface BlockEdgeOverflowOptions {
  /** The unitless line-height in use. */
  readonly lineHeight: number
  /** When given, the result is in whole px and includes the rounding allowance where ink overflows. */
  readonly fontSizePx?: number
  readonly tashkeel?: TashkeelOption
  readonly pixelSlackPx?: number
}

export interface BlockEdgeOverflow {
  /** How far ink reaches above the first line box. */
  readonly blockStart: number
  /** How far ink reaches below the last line box. */
  readonly blockEnd: number
  readonly unit: 'em' | 'px'
}

/**
 * How far ink reaches past the first and the last line box of a block at a given line-height: the `padding-block`
 * a clipping multi-line container (`overflow: hidden`, line clamp) needs so that marks and descenders survive.
 * In em rounded up to 0.01, or in whole px with `fontSizePx`.
 */
export function blockEdgeOverflow(font: FontRef, options: BlockEdgeOverflowOptions): BlockEdgeOverflow {
  const metrics = requireFont(font)
  const lineHeight = positive('lineHeight', options.lineHeight)
  const level = tashkeelLevel(options.tashkeel)
  const ink = level === 'none' ? plainInk(metrics) : markedInk(metrics, level === 'full' ? 'fullStack' : 'singleMark')
  const upm = metrics.unitsPerEm
  const shifts = baselineShifts(metrics)
  const start = Math.max(0, ...shifts.map((k) => ink.top / upm - (lineHeight + k / upm) / 2))
  const end = Math.max(0, ...shifts.map((k) => ink.depth / upm - (lineHeight - k / upm) / 2))
  if (options.fontSizePx === undefined) return { blockStart: ceilTo(start, 2), blockEnd: ceilTo(end, 2), unit: 'em' }
  const size = positive('fontSizePx', options.fontSizePx)
  const slack = options.pixelSlackPx === undefined ? 1 : nonNegative('pixelSlackPx', options.pixelSlackPx)
  const px = (em: number): number => (em <= EPSILON ? 0 : Math.ceil(em * size + slack - EPSILON))
  return { blockStart: px(start), blockEnd: px(end), unit: 'px' }
}

export interface ControlPreset {
  /** For example `'erp'`. */
  readonly id: string
  readonly fontSizePx: number
  /** Control heights by size name, for example `{ sm: 26, md: 32, lg: 38 }`. */
  readonly heightsPx: Readonly<Record<string, number>>
  /** See `controlHeightFor`. Default 0. */
  readonly paddingBlockPx?: number
}

export interface ControlClipRow extends ControlClipping {
  readonly family: string
  readonly preset: string
  readonly size: string
  readonly heightPx: number
  readonly fontSizePx: number
}

/** Every font against every height of every preset: the data behind "which combinations would clip". */
export function controlClipReport(fonts: readonly FontRef[], presets: readonly ControlPreset[], options: ControlHeightOptions = {}): readonly ControlClipRow[] {
  const rows: ControlClipRow[] = []
  for (const font of fonts) {
    const metrics = requireFont(font)
    for (const preset of presets) {
      for (const [size, heightPx] of Object.entries(preset.heightsPx)) {
        const clipping = controlClipping(metrics, { heightPx, fontSizePx: preset.fontSizePx, paddingBlockPx: preset.paddingBlockPx ?? 0, ...options })
        rows.push({ family: metrics.family ?? '(unnamed)', preset: preset.id, size, heightPx, fontSizePx: preset.fontSizePx, ...clipping })
      }
    }
  }
  return rows
}

export interface Leading {
  /** One clipping line of unvocalised text: truncated labels, table cells, inputs. */
  readonly control: number
  /** Multi-line headings without tashkeel: stacking of unvocalised text over the measured weights. */
  readonly heading: number
  /** Paragraphs with occasional single marks. */
  readonly body: number
  /** Fully vocalised paragraphs. */
  readonly vocalised: number
}

/**
 * The four line heights a design system needs from one font, each a metric bound rounded up to 0.01:
 * control = single/none, heading = multi/none, body = multi/sparse, vocalised = multi/full.
 */
export function leadingFor(font: FontRef): Leading {
  const metrics = requireFont(font)
  return {
    control: ceilTo(boundEm(metrics, 'none', 'single'), 2),
    heading: ceilTo(boundEm(metrics, 'none', 'multi'), 2),
    body: ceilTo(boundEm(metrics, 'sparse', 'multi'), 2),
    vocalised: ceilTo(boundEm(metrics, 'full', 'multi'), 2),
  }
}

export interface LatinLeading {
  /** One clipping line of Latin-only text set in the family's own Latin (containment). */
  readonly control: number
  /** Distance between lines of Latin-only text (stacking). A collision bound, far below a comfortable reading value. */
  readonly body: number
}

/**
 * The bounds for text that is guaranteed to hold only the family's own Basic Latin (a block marked `lang="en"`
 * with no Arabic in it). null when the family has no Latin letters: that text then comes from a fallback font
 * this table knows nothing about.
 */
export function latinLeadingFor(font: FontRef): LatinLeading | null {
  const metrics = requireFont(font)
  const latin = metrics.extents.latinBasic
  if (latin === null || latin === undefined) return null
  const ink: Ink = { top: latin[0], depth: latin[1] }
  return { control: ceilTo(containmentUnits(metrics, ink) / metrics.unitsPerEm, 2), body: ceilTo((ink.top + ink.depth) / metrics.unitsPerEm, 2) }
}
