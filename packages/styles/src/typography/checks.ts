/**
 * typographyChecks — rules over CSS declarations that damage Arabic text. Pure: it reads a bag of declarations
 * and an optional context, and returns findings. It is the library half of an audit rule and of recipe tests.
 *
 * What it can and cannot see. It looks at one element's own declarations. It does not resolve the cascade,
 * inheritance, `var()`, `calc()` or the `font` shorthand; a value it cannot evaluate is reported as
 * `TYP_VALUE_NOT_EVALUATED` (info) rather than passed silently. Whether an engine really clips or breaks joins
 * was not tested in a browser; findings that depend on the engine say so.
 */
import { TypographyError, type BilingualText } from './errors'
import { blockEdgeOverflow, safeLineHeight, tashkeelLevel, type TashkeelLevel, type TashkeelOption } from './line-height'
import type { FontMetrics } from '../generated/font-metrics'
import { findFont, fontFromStack, requireFont, type FontRef, type LineMetrics } from './metrics'

export type TypographyFindingCode =
  | 'TYP_LETTER_SPACING_ARABIC'
  | 'TYP_WORD_SPACING_NEGATIVE'
  | 'TYP_LINE_HEIGHT_BELOW_SAFE'
  | 'TYP_LINE_HEIGHT_NORMAL'
  | 'TYP_CLAMP_EDGE_CLIPPED'
  | 'TYP_JUSTIFY_ARABIC'
  | 'TYP_JUSTIFY_INTER_CHARACTER'
  | 'TYP_TEXT_TRANSFORM'
  | 'TYP_ELLIPSIS_CONNECTED'
  | 'TYP_ELLIPSIS_DIRECTION'
  | 'TYP_SYNTHETIC_ITALIC'
  | 'TYP_SYNTHETIC_BOLD'
  | 'TYP_WORD_BREAK_ARABIC'
  | 'TYP_VALUE_NOT_EVALUATED'

export interface TypographyFinding {
  readonly code: TypographyFindingCode
  /** error: text is damaged or cut by the metrics alone. warning: likely damage. info: needs a look or a browser check. */
  readonly severity: 'error' | 'warning' | 'info'
  readonly property: string
  readonly value: string
  readonly message: BilingualText
  readonly fix: BilingualText
  /** The value the rule expects, when it is a single value (for example the minimum line-height). */
  readonly expected?: string
}

/** Declarations as an object (`{ 'line-height': '1.2' }` or `{ lineHeight: 1.2 }`) or as `[property, value]` pairs. */
export type CssDeclarations = Readonly<Record<string, string | number | null | undefined>> | readonly (readonly [string, string | number])[]

export type TextScript = 'arabic' | 'latin' | 'mixed'

export interface TypographyCheckContext {
  /** What the element's text is. Default `'arabic'`. Ignored when `text` is given. */
  readonly script?: TextScript
  /** A sample of the element's text. When given, the script and the tashkeel level are detected from it. */
  readonly text?: string
  /** The font that renders the Arabic. Default: the first measured family in the `font-family` declaration. */
  readonly font?: FontRef
  /** Font size in px. Default: the `font-size` declaration when it is in px. */
  readonly fontSizePx?: number
  /** Tashkeel the text carries. Default: detected from `text`, otherwise none. */
  readonly tashkeel?: TashkeelOption
  /** The element's direction when known from markup (`dir`). The `direction` declaration is read as well. */
  readonly direction?: 'rtl' | 'ltr'
  /** `'input'`: a text input, whose inner line box clips in some engines; treated as one clipping line. */
  readonly element?: 'input' | 'text'
}

const ARABIC_LETTER = /[\u0620-\u064a\u066e-\u06d3\u06fa-\u06ff\u0750-\u077f\u08a0-\u08c9\ufb50-\ufdff\ufe70-\ufefc]/
/** Latin letters. U+00D7 (×) and U+00F7 (÷) sit inside the Latin-1 letter block and are signs, not letters. */
const LATIN_LETTER = /[A-Za-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f]/
/**
 * Every combining mark of the Arabic blocks: tashkeel (fathatan … sukun, superscript alef, the hamza and madda
 * marks), the other marks of U+0656–065F, the honorifics of U+0610–061A, and the Quranic annotation marks of
 * U+06D6–06ED and U+08CA–08FF. The table measured tashkeel only; an annotation mark counts as a mark here so
 * that such text is never taken for unvocalised, but its real reach is outside the measured extents.
 */
const MARK = '[\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u06d6-\\u06dc\\u06df-\\u06e4\\u06e7\\u06e8\\u06ea-\\u06ed\\u08ca-\\u08e1\\u08e3-\\u08ff]'
const ANY_MARK = new RegExp(MARK)
const STACKED_MARKS = new RegExp(`${MARK}{2}`)

/** The script of a text sample, or null when it holds neither Arabic nor Latin letters (digits, punctuation). */
export function detectScript(text: string): TextScript | null {
  const arabic = ARABIC_LETTER.test(text)
  const latin = LATIN_LETTER.test(text)
  if (arabic && latin) return 'mixed'
  if (arabic) return 'arabic'
  return latin ? 'latin' : null
}

/**
 * The tashkeel a text sample carries: `'full'` when any letter has two marks in a row (shadda with a vowel),
 * `'single'` when it has marks but never two on one letter, `'none'` otherwise. Conservative on purpose: one
 * stacked pair anywhere makes the whole sample `'full'`. Quranic annotation marks and honorifics count as marks,
 * although their reach was not measured (see `MARK`).
 */
export function detectTashkeel(text: string): Extract<TashkeelLevel, 'none' | 'single' | 'full'> {
  // NFC first, so a decomposed hamza or madda (alef + U+0654) is the same letter as its precomposed form (أ) and
  // the answer does not depend on the normalisation form of the sample.
  const composed = text.normalize('NFC')
  if (STACKED_MARKS.test(composed)) return 'full'
  return ANY_MARK.test(composed) ? 'single' : 'none'
}

/**
 * A property name in CSS form. CSS names are case-insensitive, so a name that already has a hyphen or is all
 * capitals is lower-cased (`LINE-HEIGHT`, `Letter-Spacing`); anything else is read as camelCase, with the vendor
 * prefix restored for both spellings (`WebkitLineClamp` and the DOM's `webkitLineClamp`).
 */
function kebab(property: string): string {
  if (property.startsWith('--')) return property
  if (property.includes('-') || property === property.toUpperCase()) return property.toLowerCase()
  return property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^(webkit|moz|ms)-/, '-$1-')
}

function normalise(declarations: CssDeclarations): Map<string, string> {
  const entries: readonly (readonly [string, string | number | null | undefined])[] = Array.isArray(declarations) ? (declarations as readonly (readonly [string, string | number])[]) : Object.entries(declarations as Record<string, string | number | null | undefined>)
  const map = new Map<string, string>()
  for (const [property, raw] of entries) {
    if (raw === null || raw === undefined) continue
    const value = String(raw).replace(/!\s*important\s*$/i, '').trim()
    if (value !== '') map.set(kebab(property.trim()), value)
  }
  return map
}

const NOT_EVALUABLE = /\b(?:var|calc|env|min|max|clamp|attr)\(/i
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer'])

interface Length {
  readonly value: number
  readonly unit: string
}
function parseLength(value: string): Length | null {
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))([a-z%]*)$/i.exec(value.trim())
  if (match === null) return null
  return { value: Number(match[1]), unit: (match[2] ?? '').toLowerCase() }
}

function notEvaluated(property: string, value: string): TypographyFinding {
  return {
    code: 'TYP_VALUE_NOT_EVALUATED',
    severity: 'info',
    property,
    value,
    message: { ar: `لم تُقيَّم قيمة ${property} (${value}): الفحص لا يحل var() ولا calc() ولا القيم الموروثة.`, en: `The value of ${property} (${value}) was not evaluated: the check does not resolve var(), calc() or inherited values.` },
    fix: { ar: 'مرِّر القيمة المحسوبة النهائية ليُفحص هذا التصريح.', en: 'Pass the computed value to have this declaration checked.' },
  }
}

const round = (value: number): number => Math.round(value * 1000) / 1000
const isTableRow = (font: LineMetrics | null): font is FontMetrics => font !== null && Array.isArray((font as Partial<FontMetrics>).weights) && typeof (font as Partial<FontMetrics>).italic === 'boolean' && typeof font.family === 'string'
const isHidden = (value: string | undefined): boolean => value !== undefined && /^(?:hidden|clip)\b/.test(value.toLowerCase())

/**
 * Check one element's typography declarations against the rules for Arabic text.
 *
 *   typographyChecks({ 'letter-spacing': '0.05em' })
 *   // [{ code: 'TYP_LETTER_SPACING_ARABIC', severity: 'error', … }]
 *
 * With no context the text is taken to be Arabic without tashkeel. Findings come in a fixed order (the order of
 * the rules below), so the output is stable for snapshots.
 */
export function typographyChecks(declarations: CssDeclarations, context: TypographyCheckContext = {}): readonly TypographyFinding[] {
  const css = normalise(declarations)
  const findings: TypographyFinding[] = []
  const script: TextScript = (context.text !== undefined ? detectScript(context.text) : null) ?? context.script ?? 'arabic'
  if (script === 'latin') return findings

  const level: TashkeelLevel = context.tashkeel !== undefined ? tashkeelLevel(context.tashkeel) : context.text !== undefined ? detectTashkeel(context.text) : 'none'
  const familyValue = css.get('font-family')
  const font: LineMetrics | null = context.font !== undefined ? requireFont(context.font) : familyValue !== undefined ? fontFromStack(familyValue) : null
  // The facts beyond line metrics (italic, weights) exist only for a row of the measured table.
  const tableFont: FontMetrics | null = typeof context.font === 'string' ? findFont(context.font) : isTableRow(font) ? font : null
  const fontName = font?.family ?? 'font'
  if (context.fontSizePx !== undefined && (typeof context.fontSizePx !== 'number' || !Number.isFinite(context.fontSizePx) || context.fontSizePx <= 0)) {
    throw new TypographyError(
      'TYP_INVALID_OPTION',
      { ar: `قيمة الخيار fontSizePx غير صالحة: ${String(context.fontSizePx)}.`, en: `The option fontSizePx is not valid: ${String(context.fontSizePx)}.` },
      { ar: 'المطلوب: عدد موجب بوحدة px، أو احذف الخيار ليُقرأ الحجم من تصريح font-size.', en: 'Expected: a positive number of CSS px, or leave the option out to read the size from the font-size declaration.' },
    )
  }
  const sizeDeclared = parseLength(css.get('font-size') ?? '')
  const fontSizePx = context.fontSizePx ?? (sizeDeclared !== null && sizeDeclared.unit === 'px' && sizeDeclared.value > 0 ? sizeDeclared.value : undefined)

  // 1. letter-spacing on Arabic.
  const letterSpacing = css.get('letter-spacing')
  if (letterSpacing !== undefined && !CSS_WIDE.has(letterSpacing.toLowerCase()) && letterSpacing.toLowerCase() !== 'normal') {
    const length = parseLength(letterSpacing)
    if (length === null) findings.push(notEvaluated('letter-spacing', letterSpacing))
    else if (length.value !== 0) {
      findings.push({
        code: 'TYP_LETTER_SPACING_ARABIC',
        severity: 'error',
        property: 'letter-spacing',
        value: letterSpacing,
        expected: '0',
        message: {
          ar: 'تباعد الحروف على نص عربي: الحروف متصلة، فإما أن ينقطع الوصل بينها وإما أن يتجاهل المحرك القيمة. وفي الحالتين لا يتحقق المقصود.',
          en: 'Letter spacing on Arabic text: the letters join, so either the joins break or the engine ignores the value. Neither gives the intended effect.',
        },
        fix: { ar: 'اجعل letter-spacing صفرًا للنص العربي، وميِّز بالوزن أو الحجم أو اللون. إن كان التباعد للّاتينية وحدها فقيِّده بعنصر أو بـ :lang(en).', en: 'Set letter-spacing to 0 for Arabic text and emphasise with weight, size or colour. If the tracking is meant for Latin only, scope it to an element or to :lang(en).' },
      })
    }
  }

  // 2. Negative word-spacing.
  const wordSpacing = css.get('word-spacing')
  if (wordSpacing !== undefined) {
    const length = parseLength(wordSpacing)
    if (length !== null && length.value < 0) {
      findings.push({
        code: 'TYP_WORD_SPACING_NEGATIVE',
        severity: 'warning',
        property: 'word-spacing',
        value: wordSpacing,
        expected: '0',
        message: { ar: 'تباعد كلمات سالب: المسافة هي الفاصل الوحيد بين الكلمات العربية، وتضييقها يُلصق الكلمات ببعضها.', en: 'Negative word spacing: the space is the only separator between Arabic words, and tightening it runs words together.' },
        fix: { ar: 'استعمل word-spacing: 0 أو قيمة موجبة صغيرة.', en: 'Use word-spacing: 0 or a small positive value.' },
      })
    }
  }

  // 3. line-height against the font's measured bound.
  // `overflow: <inline> <block>`; one value sets both axes. `hidden` on the inline axis also clips the block axis
  // (a `visible` or `auto` block axis next to it is a scroll container); `clip` on the inline axis does not.
  const overflowShorthand = css.get('overflow')?.toLowerCase().split(/\s+/) ?? []
  const overflowBlock = isHidden(overflowShorthand[1] ?? overflowShorthand[0]) || overflowShorthand[0] === 'hidden' || [css.get('overflow-y'), css.get('overflow-block')].some(isHidden)
  const clamp = css.get('-webkit-line-clamp') ?? css.get('line-clamp')
  const clamped = clamp !== undefined && clamp.toLowerCase() !== 'none'
  const ellipsis = css.get('text-overflow')
  const hasEllipsis = ellipsis !== undefined && !['clip', ...CSS_WIDE].includes(ellipsis.toLowerCase())
  const oneClippingLine = context.element === 'input' || (!clamped && overflowBlock && (css.get('white-space')?.toLowerCase().startsWith('nowrap') === true || hasEllipsis))
  const lineHeight = css.get('line-height')
  let lineHeightRatio: number | null = null
  if (lineHeight !== undefined && !CSS_WIDE.has(lineHeight.toLowerCase())) {
    if (lineHeight.toLowerCase() === 'normal') {
      const differs = font !== null && (font.alternates?.length ?? 0) > 0
      findings.push({
        code: 'TYP_LINE_HEIGHT_NORMAL',
        severity: 'warning',
        property: 'line-height',
        value: lineHeight,
        ...(font !== null ? { expected: String(safeLineHeight(font, { lines: oneClippingLine ? 'single' : 'multi', tashkeel: level })) } : {}),
        message: differs
          ? { ar: `line-height: normal يُحسب من جداول الخط، وقياسات hhea في «${fontName}» تختلف عن قياسات OS/2 التي يقرؤها بعض المتصفحات، فيتغيّر ارتفاع السطر بين المنصات.`, en: `line-height: normal is computed from the font's tables, and in "${fontName}" hhea differs from the OS/2 set some browsers read, so the line height changes between platforms.` }
          : { ar: 'line-height: normal يُحسب من جداول الخط، فيتغيّر بتغيّر الخط وبين المنصات، ولا يضمن متسعًا للتشكيل.', en: 'line-height: normal is computed from the font\'s tables, so it changes with the font and between platforms, and guarantees no room for tashkeel.' },
        fix: { ar: 'استعمل رقمًا بلا وحدة من safeLineHeight(family) أو leadingFor(family).', en: 'Use a unitless number from safeLineHeight(family) or leadingFor(family).' },
      })
    } else {
      const length = parseLength(lineHeight)
      if (length === null) findings.push(notEvaluated('line-height', lineHeight))
      else if (length.unit === '') lineHeightRatio = length.value
      else if (length.unit === '%') lineHeightRatio = length.value / 100
      else if (length.unit === 'em') lineHeightRatio = length.value
      else if (length.unit === 'px' && fontSizePx !== undefined) lineHeightRatio = length.value / fontSizePx
      else findings.push(notEvaluated('line-height', lineHeight))
    }
  }
  if (lineHeight !== undefined && lineHeightRatio !== null && font !== null) {
    const lines = oneClippingLine ? 'single' : 'multi'
    const metric = safeLineHeight(font, { lines, tashkeel: level })
    const what = level === 'none' ? { ar: 'نص بلا تشكيل', en: 'unvocalised text' } : level === 'full' ? { ar: 'نص مشكول تشكيلًا كاملًا', en: 'fully vocalised text' } : { ar: 'نص فيه حركة واحدة على الحرف', en: 'text with single marks' }
    if (lineHeightRatio < metric - 1e-9) {
      // A text sample cannot tell occasional marks from dense ones. At or above the 'sparse' bound — the value
      // leadingFor(font).body proposes for body text — marks DETECTED in a paragraph are reported as info, not as
      // a warning; a caller who states `tashkeel: 'single'` keeps the warning.
      const sparseCovered = !oneClippingLine && level === 'single' && context.tashkeel === undefined && lineHeightRatio >= safeLineHeight(font, { lines, tashkeel: 'sparse' }) - 1e-9
      findings.push({
        code: 'TYP_LINE_HEIGHT_BELOW_SAFE',
        severity: oneClippingLine ? 'error' : sparseCovered ? 'info' : 'warning',
        property: 'line-height',
        value: lineHeight,
        expected: String(metric),
        message: oneClippingLine
          ? { ar: `ارتفاع السطر ${round(lineHeightRatio)} أقل من ${metric}، وهو الحد الذي يبقى عنده حبر «${fontName}» (${what.ar}) داخل صندوق سطر واحد مقصوص: ستُقص الحركات العليا أو ذيول الحروف.`, en: `Line height ${round(lineHeightRatio)} is below ${metric}, the bound at which the ink of "${fontName}" (${what.en}) stays inside one clipping line box: marks above or descenders below are cut.` }
          : { ar: `ارتفاع السطر ${round(lineHeightRatio)} أقل من ${metric}، وهو الحد الذي لا يلتقي عنده حبر سطرين متتاليين في «${fontName}» (${what.ar}).`, en: `Line height ${round(lineHeightRatio)} is below ${metric}, the bound at which the ink of two consecutive lines of "${fontName}" (${what.en}) cannot meet.` },
        fix: { ar: `ارفع line-height إلى ${metric} على الأقل، أو اختر خطًّا حدّه أدنى.`, en: `Raise line-height to at least ${metric}, or choose a family with a lower bound.` },
      })
    } else if (oneClippingLine && fontSizePx !== undefined) {
      const snapped = safeLineHeight(font, { lines, tashkeel: level, fontSizePx })
      if (lineHeightRatio < snapped - 1e-9) {
        findings.push({
          code: 'TYP_LINE_HEIGHT_BELOW_SAFE',
          severity: 'info',
          property: 'line-height',
          value: lineHeight,
          expected: String(snapped),
          message: { ar: `ارتفاع السطر ${round(lineHeightRatio)} يغطي الحد المحسوب من القياسات (${metric}) لكنه دون ${snapped} الذي يترك بكسلًا لكل حافة عند ${fontSizePx}px؛ قد يُفقد صف بكسلات حسب تقريب المتصفح.`, en: `Line height ${round(lineHeightRatio)} covers the metric bound (${metric}) but is below ${snapped}, which leaves one pixel per edge at ${fontSizePx}px; a pixel row may be lost depending on the browser's rounding.` },
          fix: { ar: `تحقق في متصفح، أو ارفع line-height إلى ${snapped}.`, en: `Check in a browser, or raise line-height to ${snapped}.` },
        })
      }
    }
  }

  // 4. A clamped multi-line block cuts the first and last line at the container edge.
  if (clamped && overflowBlock && lineHeightRatio !== null && font !== null) {
    const overflow = blockEdgeOverflow(font, { lineHeight: lineHeightRatio, tashkeel: level })
    const padding = (side: 'start' | 'end'): number | null => {
      const physical = side === 'start' ? 'padding-top' : 'padding-bottom'
      const raw = css.get(`padding-block-${side}`) ?? css.get(physical) ?? css.get('padding-block')?.split(/\s+/)[side === 'start' ? 0 : 1] ?? css.get('padding-block')?.split(/\s+/)[0]
      if (raw === undefined) return css.has('padding') ? null : 0
      const length = parseLength(raw)
      if (length === null) return null
      if (length.unit === 'em') return length.value
      if (length.unit === 'px' && fontSizePx !== undefined) return length.value / fontSizePx
      return length.value === 0 ? 0 : null
    }
    const start = padding('start')
    const end = padding('end')
    if (start !== null && end !== null && (overflow.blockStart > start + 1e-9 || overflow.blockEnd > end + 1e-9)) {
      findings.push({
        code: 'TYP_CLAMP_EDGE_CLIPPED',
        severity: 'error',
        property: clamp !== undefined && css.has('-webkit-line-clamp') ? '-webkit-line-clamp' : 'line-clamp',
        value: clamp ?? '',
        expected: `padding-block: ${overflow.blockStart}em ${overflow.blockEnd}em`,
        message: { ar: `حاوية مقصوصة متعددة الأسطر: عند line-height ${round(lineHeightRatio)} يتجاوز حبر «${fontName}» صندوق السطر الأول بـ ${overflow.blockStart}em والأخير بـ ${overflow.blockEnd}em، والحشو الرأسي لا يغطيهما.`, en: `A clipping multi-line container: at line-height ${round(lineHeightRatio)} the ink of "${fontName}" reaches ${overflow.blockStart}em above the first line box and ${overflow.blockEnd}em below the last, and the block padding does not cover that.` },
        fix: { ar: `أضف padding-block لا يقل عن ${overflow.blockStart}em من أعلى و${overflow.blockEnd}em من أسفل (blockEdgeOverflow)، أو ارفع line-height.`, en: `Add padding-block of at least ${overflow.blockStart}em at the start and ${overflow.blockEnd}em at the end (blockEdgeOverflow), or raise line-height.` },
      })
    }
  }

  // 5. Justification.
  const textJustify = css.get('text-justify')?.toLowerCase()
  if (textJustify === 'inter-character' || textJustify === 'distribute') {
    findings.push({
      code: 'TYP_JUSTIFY_INTER_CHARACTER',
      severity: 'error',
      property: 'text-justify',
      value: css.get('text-justify') ?? '',
      expected: 'auto',
      message: { ar: 'التبرير بتوزيع الفراغ بين الحروف لا يصلح لخط متصل: يفصل حروف الكلمة العربية أو لا يفعل شيئًا حسب المحرك.', en: 'Justifying by spacing between characters does not suit a joined script: it separates the letters of Arabic words or does nothing, depending on the engine.' },
      fix: { ar: 'استعمل text-justify: auto أو inter-word، أو اترك التبرير.', en: 'Use text-justify: auto or inter-word, or drop justification.' },
    })
  }
  for (const property of ['text-align', 'text-align-last'] as const) {
    const value = css.get(property)
    if (value?.toLowerCase() === 'justify' || value?.toLowerCase() === 'justify-all') {
      findings.push({
        code: 'TYP_JUSTIFY_ARABIC',
        severity: 'warning',
        property,
        value,
        expected: 'start',
        message: { ar: 'تبرير نص عربي: المتصفحات توسّع المسافات بين الكلمات فقط ولا تمدّ الحروف (لا كشيدة آلية)، فتظهر فراغات واسعة في الأعمدة الضيقة والأسطر القصيرة.', en: 'Justified Arabic text: browsers widen word spaces only and do not elongate letters (no automatic kashida), so narrow columns and short lines show wide gaps.' },
        fix: { ar: 'استعمل text-align: start، واقصر التبرير على أعمدة القراءة العريضة بعد فحصها في المتصفح.', en: 'Use text-align: start, and keep justification for wide reading columns after checking them in a browser.' },
      })
    }
  }

  // 6. text-transform.
  const transform = css.get('text-transform')?.toLowerCase()
  if (transform !== undefined && /\b(?:uppercase|lowercase|capitalize)\b/.test(transform)) {
    findings.push({
      code: 'TYP_TEXT_TRANSFORM',
      severity: script === 'mixed' ? 'warning' : 'info',
      property: 'text-transform',
      value: css.get('text-transform') ?? '',
      expected: 'none',
      message:
        script === 'mixed'
          ? { ar: 'text-transform على نص مختلط: لا يغيّر الحروف العربية (لا حالة لها)، لكنه يغيّر ما بينها من لاتيني، مثل الرموز والأسماء والوحدات والعناوين الإلكترونية.', en: 'text-transform on mixed text: it leaves Arabic letters alone (they have no case) but changes the Latin among them, such as codes, names, units and addresses.' }
          : { ar: 'text-transform لا أثر له على الحروف العربية (لا حالة لها): التمييز الذي قصده التصميم لا يظهر في العربية.', en: 'text-transform has no effect on Arabic letters (they have no case): the emphasis the design intended does not appear in Arabic.' },
      fix: { ar: 'استعمل text-transform: none للنص العربي والمختلط، وميِّز بالوزن أو الحجم أو اللون.', en: 'Use text-transform: none for Arabic and mixed text, and emphasise with weight, size or colour.' },
    })
  }

  // 7. Ellipsis on joined text.
  if (hasEllipsis) {
    findings.push({
      code: 'TYP_ELLIPSIS_CONNECTED',
      severity: 'info',
      property: 'text-overflow',
      value: ellipsis ?? '',
      message: { ar: 'علامة الحذف تقطع داخل كلمة متصلة: يُقص السطر المشكَّل كما هو، فيبقى الحرف الأخير الظاهر بشكله الوسطي أو الابتدائي ملاصقًا للعلامة، وقد يوهم الجزء الباقي بكلمة أخرى. والقص رأسيٌّ أيضًا عند صندوق السطر.', en: 'The ellipsis cuts inside a joined word: the shaped line is clipped as it is, so the last visible letter keeps its medial or initial form next to the ellipsis, and the remaining fragment can read as another word. The clip is vertical too, at the line box.' },
      fix: { ar: 'لا تعتمد على القص للقيم (مبالغ، معرّفات، أسماء). للتسميات اسمح بسطرين أو اقطع عند حدود الكلمات، واجعل line-height لا يقل عن حد السطر الواحد للخط.', en: 'Do not rely on truncation for values (amounts, identifiers, names). For labels allow two lines or cut at word boundaries, and keep line-height at or above the font\'s single-line bound.' },
    })
    const direction = css.get('direction')?.toLowerCase() ?? context.direction
    if (direction === 'ltr') {
      findings.push({
        code: 'TYP_ELLIPSIS_DIRECTION',
        severity: 'warning',
        property: 'text-overflow',
        value: ellipsis ?? '',
        expected: 'direction: rtl',
        message: { ar: 'نص عربي مقصوص داخل عنصر اتجاهه ltr: السطر يفيض من جهة اليمين، وهي بداية الجملة العربية، فيُحذف أولها ويبقى آخرها.', en: 'Arabic text truncated inside an ltr element: the line overflows on the right, which is where the Arabic sentence begins, so its beginning is removed and its end is kept.' },
        fix: { ar: 'أعطِ العنصر اتجاه محتواه: dir="rtl"، أو dir="auto" حين يكون النص من المستخدم.', en: 'Give the element the direction of its content: dir="rtl", or dir="auto" when the text comes from users.' },
      })
    }
  }

  // 8. Synthetic italic.
  const fontStyle = css.get('font-style')?.toLowerCase()
  const synthesis = css.get('font-synthesis')?.toLowerCase()
  const synthesisAllows = (kind: 'style' | 'weight'): boolean => {
    const longhand = css.get(`font-synthesis-${kind}`)?.toLowerCase()
    if (longhand === 'none') return false
    if (longhand === 'auto' || synthesis === undefined || CSS_WIDE.has(synthesis)) return true
    return synthesis.split(/\s+/).includes(kind)
  }
  if (fontStyle !== undefined && /^(?:italic|oblique)\b/.test(fontStyle) && synthesisAllows('style')) {
    if (tableFont === null || !tableFont.italic) {
      findings.push({
        code: 'TYP_SYNTHETIC_ITALIC',
        severity: tableFont === null ? 'info' : 'warning',
        property: 'font-style',
        value: css.get('font-style') ?? '',
        expected: 'normal',
        message:
          tableFont === null
            ? { ar: 'خط مائل على نص عربي: أغلب الخطوط العربية بلا مائل، فيصطنعه المتصفح بإمالة الحروف إلى اليمين عكس اتجاه الكتابة.', en: 'Italic on Arabic text: most Arabic families have no italic, so the browser synthesises one by slanting the letters to the right, against the writing direction.' }
            : { ar: `«${tableFont.family}» بلا مائل: المتصفح سيصطنعه بإمالة الحروف إلى اليمين عكس اتجاه الكتابة.`, en: `"${tableFont.family}" has no italic: the browser will synthesise one by slanting the letters to the right, against the writing direction.` },
        fix: { ar: 'استعمل font-style: normal وميِّز بالوزن أو اللون، وأضف font-synthesis: none ليمتنع الاصطناع.', en: 'Use font-style: normal and emphasise with weight or colour; add font-synthesis: none to forbid synthesis.' },
      })
    }
  }

  // 9. Synthetic bold: a weight heavier than the family's heaviest.
  const weightValue = css.get('font-weight')?.toLowerCase()
  const weight = weightValue === 'bold' ? 700 : weightValue === 'normal' ? 400 : weightValue !== undefined && /^\d+(?:\.\d+)?$/.test(weightValue) ? Number(weightValue) : null
  if (weight !== null && tableFont !== null && synthesisAllows('weight')) {
    const heaviest = Math.max(...tableFont.weights)
    if (weight >= 600 && heaviest < 600) {
      findings.push({
        code: 'TYP_SYNTHETIC_BOLD',
        severity: 'warning',
        property: 'font-weight',
        value: css.get('font-weight') ?? '',
        expected: String(heaviest),
        message: { ar: `أثقل وزن في «${tableFont.family}» هو ${heaviest}: المتصفح سيصطنع الثخانة بتسميك الحدود، فتنسدّ فتحات الحروف العربية وتلتصق النقط.`, en: `The heaviest weight of "${tableFont.family}" is ${heaviest}: the browser will synthesise bold by thickening the outlines, which closes Arabic counters and merges dots.` },
        fix: { ar: `استعمل وزنًا تملكه العائلة (${tableFont.weights.join(', ')})، أو أضف font-synthesis: none.`, en: `Use a weight the family has (${tableFont.weights.join(', ')}), or add font-synthesis: none.` },
      })
    }
  }

  // 10. Breaking inside words.
  for (const [property, bad] of [['word-break', 'break-all'], ['line-break', 'anywhere']] as const) {
    const value = css.get(property)
    if (value?.toLowerCase() === bad) {
      findings.push({
        code: 'TYP_WORD_BREAK_ARABIC',
        severity: 'warning',
        property,
        value,
        expected: 'normal',
        message: { ar: 'كسر السطر داخل الكلمة: الكلمة العربية المتصلة تنقسم على سطرين وحروفها باقية بأشكال الوصل، فتصعب قراءتها.', en: 'Line breaks inside words: a joined Arabic word is split across two lines with its letters still in their joining forms, which makes it hard to read.' },
        fix: { ar: 'استعمل overflow-wrap: break-word (أو anywhere) للسلاسل الطويلة فقط، واترك word-break: normal.', en: 'Use overflow-wrap: break-word (or anywhere) for long strings only, and leave word-break: normal.' },
      })
    }
  }

  return findings
}
