/**
 * Pairing an Arabic face with a Latin face through `@font-face` metric overrides.
 *
 * WHAT THE DESCRIPTORS DO (CSS Fonts 5 §11: size-adjust, ascent-override, descent-override, line-gap-override)
 *
 *   size-adjust        multiplies the glyph outlines and every metric of the face, including the overrides below
 *   ascent-override    replaces the face's ascent, as a fraction of the used font size
 *   descent-override   replaces its descent
 *   line-gap-override  replaces its line gap
 *
 * So for a face declared with size-adjust s and ascent-override a, the ascent the line box sees is a·s em.
 *
 * WHAT IS MATCHED
 *
 * 1. Line box. Both faces must contribute the same ascent and descent, or a line that mixes them is taller than a
 *    line that does not: each run centres its own A + D in the line-height, so the baseline of a run sits
 *    (L + A − D)/2 below the top of its inline box, and two runs with different A − D push the line box apart by
 *    half the difference. With R the reference face and s the size-adjust of the adjusted face:
 *
 *      ascent-override  = A_R / s      descent-override = D_R / s      line-gap-override = G_R / s
 *
 *    The alphabetic baseline itself is shared by construction of inline layout; what the overrides align is the
 *    box around it.
 *
 * 2. Optical size. s = (target x-height in em) / (x-height of the adjusted face in em).
 *    The corpus does not measure Arabic tooth or loop heights, so the Latin x-height cannot be matched to an
 *    Arabic letter height directly. The default target is the x-height of the Arabic family's OWN Latin glyphs:
 *    the type designer already drew or scaled that Latin to sit with the Arabic, so reproducing its x-height
 *    reproduces the designer's ratio with another Latin face. Limits, stated plainly:
 *      - it is a proxy; a family whose Latin was added without harmonising carries that mismatch over;
 *      - x-height and cap height are the values the font DECLARES in OS/2, not outline measurements. A declared
 *        pair that cannot be a Latin x-height (missing, not below the cap height, or under half of it) is
 *        rejected and no optical adjustment is made (size-adjust 100%);
 *      - one x-height per family: it is assumed constant across weights;
 *      - size-adjust also scales advance widths, so the Latin sets wider or narrower than its designer intended.
 *    A caller who has measured the Arabic face can pass `matchXHeightTo` and replace the proxy.
 *
 * Nothing here was rendered. Browser support for the four descriptors differs and must be checked per target.
 */
import { TypographyError } from './errors'
import { requireArabicFace, requireLatinFace, type FaceMetrics } from './metrics'

export interface PairFontsOptions {
  /**
   * Which face is declared with the overrides. Default `'latin'`: the Arabic face is the reference and keeps its
   * own size and metrics; the Latin face is scaled and boxed to match it.
   */
  readonly adjust?: 'latin' | 'arabic'
  /**
   * The height, in em of the Arabic font size, that the Latin x-height must have. Replaces the default target
   * (the Arabic family's own Latin x-height). Use it when you have measured the Arabic face's tooth or loop height.
   */
  readonly matchXHeightTo?: number
}

export interface MetricOverrides {
  /** Multiplier, 1 = 100%. */
  readonly sizeAdjust: number
  /** Fraction of the font size, before size-adjust is applied. */
  readonly ascentOverride: number
  readonly descentOverride: number
  readonly lineGapOverride: number
}

export type OpticalBasis =
  /** The Arabic family's own Latin x-height against the Latin face's x-height. */
  | 'own-latin-x-height'
  /** The caller's `matchXHeightTo`. */
  | 'caller'
  /** No usable x-height on one side: size-adjust is 1 and only the line box is matched. */
  | 'none'

export interface FontPairing extends MetricOverrides {
  readonly arabic: string
  readonly latin: string
  /** The face these overrides belong to. */
  readonly adjusted: 'latin' | 'arabic'
  readonly optical: {
    readonly basis: OpticalBasis
    /** x-height the Latin must have, in em of the Arabic font size; null when basis is 'none'. */
    readonly targetEm: number | null
    /** Declared x-height of the Latin face in em; null when it is not usable. */
    readonly latinEm: number | null
    /** Why no optical match was made, when basis is 'none'. */
    readonly reason: 'arabic-x-height-not-usable' | 'latin-x-height-not-usable' | null
  }
  /**
   * Overrides that pin the REFERENCE face to its own hhea metrics. Declaring them on the reference face removes
   * the hhea / typo / win disagreement between platforms, so both faces report the same box everywhere.
   */
  readonly reference: MetricOverrides
  /** Ascent and descent in em that the adjusted face ends up with (override × size-adjust): equal to the reference face's. */
  readonly effective: { readonly ascent: number; readonly descent: number; readonly lineGap: number }
}

/**
 * A declared x-height usable as a Latin x-height: present, below the declared cap height, and at least half of
 * it. Latin x-heights sit at roughly 0.6–0.8 of the cap height; a value outside this gate is a declaration error
 * (the corpus holds a few) and is not used.
 */
export function usableXHeightEm(face: FaceMetrics): number | null {
  const { xHeight, capHeight, unitsPerEm } = face
  if (xHeight === null || capHeight === null || xHeight <= 0 || capHeight <= 0) return null
  if (xHeight >= capHeight || xHeight < capHeight / 2) return null
  return xHeight / unitsPerEm
}

/**
 * The `size-adjust`, `ascent-override`, `descent-override` and `line-gap-override` that make an Arabic face and a
 * Latin face share one line box and one optical size.
 *
 *   pairFonts('IBM Plex Sans Arabic', 'Inter')
 *   // { sizeAdjust: 0.9452…, ascentOverride: 1.1478…, descentOverride: 0.4390…, lineGapOverride: 0, adjusted: 'latin', … }
 *
 * Both arguments take a measured family name or a metrics object read from the font's hhea and OS/2 tables.
 * The result does not depend on a font's unitsPerEm: scaling every number of a face by one factor changes nothing.
 */
export function pairFonts(arabic: string | FaceMetrics, latin: string | FaceMetrics, options: PairFontsOptions = {}): FontPairing {
  const arabicFace = requireArabicFace(arabic)
  const latinFace = requireLatinFace(latin)
  const adjust = options.adjust ?? 'latin'
  if (adjust !== 'latin' && adjust !== 'arabic') {
    throw new TypographyError(
      'TYP_INVALID_OPTION',
      { ar: `قيمة الخيار adjust غير صالحة: ${String(adjust)}.`, en: `The option adjust is not valid: ${String(adjust)}.` },
      { ar: "المطلوب 'latin' أو 'arabic'.", en: "Expected 'latin' or 'arabic'." },
    )
  }
  const { matchXHeightTo } = options
  if (matchXHeightTo !== undefined && (typeof matchXHeightTo !== 'number' || !Number.isFinite(matchXHeightTo) || matchXHeightTo <= 0 || matchXHeightTo > 2)) {
    throw new TypographyError(
      'TYP_INVALID_OPTION',
      { ar: `قيمة الخيار matchXHeightTo غير صالحة: ${String(matchXHeightTo)}.`, en: `The option matchXHeightTo is not valid: ${String(matchXHeightTo)}.` },
      { ar: 'المطلوب ارتفاع بوحدة em من حجم الخط العربي، بين 0 و2 (مثل 0.52).', en: 'Expected a height in em of the Arabic font size, between 0 and 2 (for example 0.52).' },
    )
  }

  const latinEm = usableXHeightEm(latinFace)
  const ownLatinEm = usableXHeightEm(arabicFace)
  const targetEm = matchXHeightTo ?? ownLatinEm
  let basis: OpticalBasis = 'none'
  let reason: FontPairing['optical']['reason'] = null
  /** Scale that makes the Latin x-height equal the target when both faces are set at the same font size. */
  let latinScale = 1
  if (latinEm === null) reason = 'latin-x-height-not-usable'
  else if (targetEm === null) reason = 'arabic-x-height-not-usable'
  else {
    basis = matchXHeightTo !== undefined ? 'caller' : 'own-latin-x-height'
    latinScale = targetEm / latinEm
    // An x-height so small against the other that the scale or its reciprocal leaves the number range is not a measurement.
    if (!Number.isFinite(latinScale) || latinScale <= 0 || !Number.isFinite(1 / latinScale)) {
      throw new TypographyError(
        'TYP_INVALID_METRICS',
        { ar: `ارتفاعا x في «${arabicFace.family}» و«${latinFace.family}» لا يعطيان نسبة حجم صالحة.`, en: `The x-heights of "${arabicFace.family}" and "${latinFace.family}" do not give a usable size ratio.` },
        { ar: 'تحقق من xHeight وcapHeight وunitsPerEm في الكائنين: القيم بوحدات الخط كما في جدول OS/2.', en: 'Check xHeight, capHeight and unitsPerEm of both objects: the values are font units as read from the OS/2 table.' },
      )
    }
  }

  const em = (face: FaceMetrics): { ascent: number; descent: number; lineGap: number } => ({ ascent: face.ascent / face.unitsPerEm, descent: face.descent / face.unitsPerEm, lineGap: face.lineGap / face.unitsPerEm })
  const referenceFace = adjust === 'latin' ? arabicFace : latinFace
  const target = em(referenceFace)
  const sizeAdjust = adjust === 'latin' ? latinScale : 1 / latinScale

  return {
    arabic: arabicFace.family,
    latin: latinFace.family,
    adjusted: adjust,
    sizeAdjust,
    ascentOverride: target.ascent / sizeAdjust,
    descentOverride: target.descent / sizeAdjust,
    lineGapOverride: target.lineGap / sizeAdjust,
    optical: { basis, targetEm: basis === 'none' ? null : targetEm, latinEm, reason },
    reference: { sizeAdjust: 1, ascentOverride: target.ascent, descentOverride: target.descent, lineGapOverride: target.lineGap },
    effective: target,
  }
}

/**
 * Latin letters only: Basic Latin letters, the Latin-1 letters, Latin Extended-A and -B. Digits, the space and
 * punctuation are left out on purpose, so in Arabic text they keep coming from the Arabic face (one space width,
 * one set of digits per line), and so the adjusted Latin face is not the "first available font" — CSS defines
 * that as the first face whose unicode-range includes U+0020 — and the Arabic face keeps defining the line's strut.
 */
export const LATIN_LETTERS_RANGE = 'U+0041-005A, U+0061-007A, U+00AA, U+00B5, U+00BA, U+00C0-00D6, U+00D8-00F6, U+00F8-024F'
/** Basic Latin, Latin-1 Supplement and Latin Extended-A and -B in full, digits, space and punctuation included. */
export const LATIN_FULL_RANGE = 'U+0000-024F'

export interface FontFaceFallbackOptions extends PairFontsOptions {
  /** `font-family` of the emitted face. Default `'<adjusted family> for <reference family>'`. */
  readonly family?: string
  /** The `src` value. Default `local("<adjusted family>")`. */
  readonly src?: string
  /**
   * `unicode-range` of the emitted face. Default: `LATIN_LETTERS_RANGE` when the Latin face is adjusted, none
   * when the Arabic face is. `null` omits the descriptor.
   */
  readonly unicodeRange?: string | null
  /**
   * When given, a second rule is emitted that pins the reference face to its own hhea metrics, with this `src`
   * and the reference family's name.
   */
  readonly referenceSrc?: string
}

/**
 * A percentage with at most two decimals: 0.94515 → '94.52%'. The four descriptors take no negative value, and a
 * ratio that is not a finite number has no CSS spelling: both are refused with `TYP_INVALID_OPTION`.
 */
export function cssPercent(ratio: number): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0) {
    throw new TypographyError(
      'TYP_INVALID_OPTION',
      { ar: `النسبة ${String(ratio)} لا تُكتب نسبة مئوية في واصفات @font-face.`, en: `The ratio ${String(ratio)} cannot be written as a percentage in an @font-face descriptor.` },
      { ar: 'المطلوب عدد منتهٍ غير سالب (1 = 100%).', en: 'Expected a finite number that is not negative (1 = 100%).' },
    )
  }
  return `${Number((ratio * 100).toFixed(2))}%`
}

/** One or more `U+` ranges separated by commas: `U+0041-005A, U+00C0-00FF, U+4??`. */
const UNICODE_RANGE = /^\s*U\+(?:[0-9A-F]{1,6}(?:-[0-9A-F]{1,6})?|[0-9A-F]{0,5}\?{1,6})(?:\s*,\s*U\+(?:[0-9A-F]{1,6}(?:-[0-9A-F]{1,6})?|[0-9A-F]{0,5}\?{1,6}))*\s*$/i
/** C0 controls and DEL. Line feed, carriage return and form feed end a CSS string; none of them belongs in a descriptor. */
const CONTROL = /[\u0000-\u001f\u007f]/

/** A `src` value whose quotes and parentheses all close, with no comment opener outside a string. */
function isClosedSrc(value: string): boolean {
  let quote: string | null = null
  let depth = 0
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]
    if (quote !== null) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth < 0) return false
    } else if (ch === '/' && value[i + 1] === '*') return false
  }
  return quote === null && depth === 0
}

/**
 * Text that can be written into the rule and cannot end it, swallow what follows it, or close a `<style>` element
 * around it. Refused in every kind: control characters, `{`, `}`, `;`, `<` and the backslash. A family is
 * written inside double quotes, so it takes no `"`. A `src` must close every quote and parenthesis it opens and
 * hold no comment opener: an open `(`, string or comment would take the rest of the style sheet with it.
 * A `unicode-range` must be a list of `U+` ranges.
 */
function safeCssText(kind: 'family' | 'src' | 'unicode-range', value: string): string {
  const unsafe =
    typeof value !== 'string' ||
    value.trim() === '' ||
    CONTROL.test(value) ||
    /[{};<\\]/.test(value) ||
    (kind === 'family' && value.includes('"')) ||
    (kind === 'src' && !isClosedSrc(value)) ||
    (kind === 'unicode-range' && !UNICODE_RANGE.test(value))
  if (unsafe) {
    throw new TypographyError(
      'TYP_UNSAFE_CSS_TEXT',
      { ar: `القيمة المعطاة لـ ${kind} لا تُكتب بأمان داخل قاعدة @font-face: ${JSON.stringify(value)}.`, en: `The ${kind} value cannot be written safely into an @font-face rule: ${JSON.stringify(value)}.` },
      {
        ar: 'احذف علامات الاقتباس من اسم العائلة، والشرطة المائلة العكسية والأقواس المعقوفة والفاصلة المنقوطة وعلامة < وفواصل الأسطر وأحرف التحكم. وفي src أغلق كل علامة اقتباس وكل قوس ولا تفتح تعليقًا، واكتب unicode-range نطاقات U+ تفصلها فواصل.',
        en: 'Remove quotes from the family name, and backslashes, braces, semicolons, "<", line breaks and control characters. In src close every quote and parenthesis and open no comment; write unicode-range as U+ ranges separated by commas.',
      },
    )
  }
  return value
}

function rule(family: string, src: string, unicodeRange: string | null, overrides: MetricOverrides): string {
  const lines = [`  font-family: "${safeCssText('family', family)}";`, `  src: ${safeCssText('src', src)};`]
  if (unicodeRange !== null) lines.push(`  unicode-range: ${safeCssText('unicode-range', unicodeRange)};`)
  lines.push(`  size-adjust: ${cssPercent(overrides.sizeAdjust)};`, `  ascent-override: ${cssPercent(overrides.ascentOverride)};`, `  descent-override: ${cssPercent(overrides.descentOverride)};`, `  line-gap-override: ${cssPercent(overrides.lineGapOverride)};`)
  return `@font-face {\n${lines.join('\n')}\n}`
}

/**
 * The `@font-face` rule for the adjusted face of a pairing, as CSS text.
 *
 *   fontFaceFallbackCss('IBM Plex Sans Arabic', 'Inter')
 *
 * Use the emitted family FIRST in the stack, before the Arabic family:
 * `font-family: "Inter for IBM Plex Sans Arabic", "IBM Plex Sans Arabic", sans-serif`. Its unicode-range holds
 * Latin letters only, so Arabic letters, digits, spaces and punctuation fall through to the Arabic face.
 */
export function fontFaceFallbackCss(arabic: string | FaceMetrics, latin: string | FaceMetrics, options: FontFaceFallbackOptions = {}): string {
  const pairing = pairFonts(arabic, latin, options)
  const adjustedFamily = pairing.adjusted === 'latin' ? pairing.latin : pairing.arabic
  const referenceFamily = pairing.adjusted === 'latin' ? pairing.arabic : pairing.latin
  const family = options.family ?? `${adjustedFamily} for ${referenceFamily}`
  const src = options.src ?? `local("${safeCssText('family', adjustedFamily)}")`
  const unicodeRange = options.unicodeRange === undefined ? (pairing.adjusted === 'latin' ? LATIN_LETTERS_RANGE : null) : options.unicodeRange
  const rules = [rule(family, src, unicodeRange, pairing)]
  if (options.referenceSrc !== undefined) rules.push(rule(referenceFamily, options.referenceSrc, null, pairing.reference))
  return `${rules.join('\n\n')}\n`
}
