/**
 * Typography rules that cannot be token values (the token engine has no keyword type): numerals, truncation,
 * justification, spacing, emphasis. They are data, so a recipe author, the audit tool and the documentation read
 * the same sentences, and each one says where it comes from and whether a browser still has to confirm it.
 */
import { FONT_METRICS, type DigitWidth, type FontMetrics } from '../generated/font-metrics'
import { TypographyError, type BilingualText } from './errors'
import { findFont } from './metrics'

export type GuidanceEvidence =
  /** Computed from the metrics table by a function of this module. */
  | 'derived'
  /** Stated by a CSS specification; how engines implement it was not tested here. */
  | 'specification'
  /** A finding of the research corpus about the measured fonts. */
  | 'corpus-finding'
  /** A property of the Arabic script itself. */
  | 'script'

export interface TypographyGuidance {
  readonly id: string
  /** The text it applies to. `data` is numbers in tables, amounts and codes. */
  readonly appliesTo: 'arabic' | 'data' | 'all'
  readonly rule: BilingualText
  /** Declarations a recipe can apply as they are. */
  readonly css: Readonly<Record<string, string>>
  readonly evidence: GuidanceEvidence
  /** true: the behaviour depends on the rendering engine and has not been checked in one. */
  readonly needsBrowserCheck: boolean
}

const INTERFACE = FONT_METRICS.filter((font) => font.interfaceText)
const ALTERNATE_COUNT = INTERFACE.filter((font) => font.alternates.length > 0).length
const INTERFACE_COUNT = INTERFACE.length
/** What `line-height: normal` resolves to where hhea is used: (ascent + descent + lineGap) / unitsPerEm. */
const NATURAL = INTERFACE.map((font) => (font.ascent + font.descent + font.lineGap) / font.unitsPerEm)
const NATURAL_MIN = Math.min(...NATURAL).toFixed(2)
const NATURAL_MAX = Math.max(...NATURAL).toFixed(2)

export const TYPOGRAPHY_GUIDANCE: readonly TypographyGuidance[] = [
  {
    id: 'letter-spacing',
    appliesTo: 'arabic',
    rule: {
      ar: 'تباعد الحروف صفر دائمًا في النص العربي. الحروف العربية متصلة، وأي تباعد بينها إما يقطع الوصل وإما يتجاهله المحرك، وفي الحالتين لا يكون تمييزًا مقروءًا. للتمييز استعمل الوزن أو الحجم أو اللون.',
      en: 'Letter spacing is always zero on Arabic text. Arabic letters join; spacing between them either breaks the joins or is ignored by the engine, and neither reads as emphasis. Use weight, size or colour instead.',
    },
    css: { 'letter-spacing': '0' },
    evidence: 'script',
    needsBrowserCheck: true,
  },
  {
    id: 'word-spacing',
    appliesTo: 'arabic',
    rule: {
      ar: 'تباعد الكلمات صفر افتراضيًا، ولا يكون سالبًا أبدًا: المسافة بين الكلمات هي الفاصل الوحيد بينها، وتضييقها يُلصق الكلمات ببعضها. والتبرير يوسّع المسافات فقط، فلا تضف إليه تباعدًا آخر.',
      en: 'Word spacing is zero by default and never negative: the word space is the only separator between words, and tightening it runs words together. Justification already stretches spaces; do not add more on top.',
    },
    css: { 'word-spacing': '0' },
    evidence: 'script',
    needsBrowserCheck: false,
  },
  {
    id: 'numerals-in-data',
    appliesTo: 'data',
    rule: {
      ar: 'في الجداول والمبالغ والأعمدة الرقمية استعمل أرقامًا متساوية العرض. الخاصية تُفعِّل tnum حيث يوفّرها الخط، لكنها لا تصنع أرقامًا متساوية في خط لا يملكها: راجع numeralsFor(family) قبل اعتماد خط لعمود أرقام.',
      en: 'In tables, amounts and numeric columns use equal-width digits. The property turns on tnum where the font has it, but cannot make digits equal in a font that lacks them: check numeralsFor(family) before using a font for a numeric column.',
    },
    css: { 'font-variant-numeric': 'tabular-nums lining-nums' },
    evidence: 'corpus-finding',
    needsBrowserCheck: false,
  },
  {
    id: 'line-height-never-normal',
    appliesTo: 'all',
    rule: {
      ar: `لا تستعمل line-height: normal. قيمتها تُحسب من جداول الخط: تتراوح بين ${NATURAL_MIN} و${NATURAL_MAX} في خطوط الواجهات المقيسة الـ${INTERFACE_COUNT}، فتتغيّر بتغيّر العائلة أو الخط البديل، ولا علاقة لها بما يحتاجه الحبر. وفي ${ALTERNATE_COUNT} منها تختلف قياسات hhea عن قياسات OS/2 التي قد يقرؤها متصفح آخر، فتتغيّر بين المنصات أيضًا. استعمل رقمًا بلا وحدة من leadingFor(family).`,
      en: `Never use line-height: normal. It is computed from the font's tables: it runs from ${NATURAL_MIN} to ${NATURAL_MAX} across the ${INTERFACE_COUNT} measured interface families, so it changes with the family or the fallback and has nothing to do with what the ink needs. In ${ALTERNATE_COUNT} of them hhea also differs from the OS/2 set another browser may read, so it changes between platforms too. Use a unitless number from leadingFor(family).`,
    },
    css: {},
    evidence: 'corpus-finding',
    needsBrowserCheck: false,
  },
  {
    id: 'truncation-single-line',
    appliesTo: 'arabic',
    rule: {
      ar: 'العنصر المقصوص بسطر واحد (overflow: hidden مع text-overflow: ellipsis) يقص رأسيًّا أيضًا عند حدود صندوق السطر. اجعل line-height فيه لا يقل عن typography.leading.control، أو عوّض بـ padding-block من blockEdgeOverflow. واجعل اتجاه العنصر اتجاه محتواه (dir="auto" للنص المجهول) حتى تقع علامة الحذف عند نهاية النص لا عند بدايته.',
      en: 'A single-line truncated element (overflow: hidden with text-overflow: ellipsis) also clips vertically at its line box. Give it a line-height of at least typography.leading.control, or compensate with the padding-block that blockEdgeOverflow returns. Give the element the direction of its content (dir="auto" for unknown text) so the ellipsis lands at the end of the text, not at its start.',
    },
    css: { overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' },
    evidence: 'derived',
    needsBrowserCheck: true,
  },
  {
    id: 'truncation-multi-line',
    appliesTo: 'arabic',
    rule: {
      ar: 'الحاوية المقصوصة متعددة الأسطر (line-clamp) تقص حبر السطر الأول من أعلى والأخير من أسفل. أعطها padding-block بقدر ما تُرجعه blockEdgeOverflow لارتفاع السطر المستعمل.',
      en: 'A clipping multi-line container (line clamp) cuts the ink of its first line at the top and of its last line at the bottom. Give it the padding-block that blockEdgeOverflow returns for the line-height in use.',
    },
    css: { overflow: 'hidden' },
    evidence: 'derived',
    needsBrowserCheck: true,
  },
  {
    id: 'justification',
    appliesTo: 'arabic',
    rule: {
      ar: 'المحاذاة الافتراضية text-align: start. التبرير في المتصفحات يوسّع المسافات بين الكلمات فقط ولا يمدّ الحروف (لا كشيدة آلية)، فيترك فراغات واسعة في الأعمدة الضيقة. لا تستعمل text-justify: inter-character مع العربية أبدًا، ولا تُدخل حرف التطويل (ـ) يدويًّا للتبرير: يصير جزءًا من النص المنسوخ والمبحوث فيه.',
      en: 'Default alignment is text-align: start. Browsers justify by widening word spaces only and do not elongate letters (no automatic kashida), which leaves wide gaps in narrow columns. Never use text-justify: inter-character on Arabic, and never type tatweel (ـ) by hand to justify: it becomes part of the copied and searched text.',
    },
    css: { 'text-align': 'start' },
    evidence: 'specification',
    needsBrowserCheck: true,
  },
  {
    id: 'emphasis',
    appliesTo: 'arabic',
    rule: {
      ar: 'لا أحرف كبيرة في العربية ولا مائل تقليدي. text-transform لا يغيّر الحرف العربي لكنه يغيّر ما جاوره من لاتيني (رموز، أسماء، وحدات)، والمائل يُصطنع بإمالة الخط إن لم يكن للعائلة مائل. ميِّز بالوزن أو الحجم أو اللون.',
      en: 'Arabic has no capitals and no traditional italic. text-transform leaves Arabic letters alone but changes the Latin beside them (codes, names, units), and italic is synthesised by slanting when the family has none. Emphasise with weight, size or colour.',
    },
    css: { 'text-transform': 'none', 'font-style': 'normal', 'font-synthesis': 'none' },
    evidence: 'script',
    needsBrowserCheck: false,
  },
]

export interface NumeralSupport {
  readonly family: string
  readonly latin: DigitWidth
  readonly arabicIndic: DigitWidth
  readonly extendedArabicIndic: DigitWidth
  /** true when at least one digit set becomes equal-width only through `font-variant-numeric: tabular-nums`. */
  readonly needsTabularNums: boolean
  /** Whether each digit set can fill a numeric column (equal width by default or through tnum). */
  readonly tabularColumns: { readonly latin: boolean; readonly arabicIndic: boolean; readonly extendedArabicIndic: boolean }
}

const columnReady = (width: DigitWidth): boolean => width === 'default' || width === 'tnum'

/**
 * What the corpus measured about a family's digits: per set, equal width by default, through `tnum`, not at all,
 * or the set is absent (then those digits come from a fallback font).
 *
 *   numeralsFor('Cairo').tabularColumns   // { latin: true, arabicIndic: false, extendedArabicIndic: false }
 */
export function numeralsFor(font: string | FontMetrics): NumeralSupport {
  const metrics = typeof font === 'string' ? findFont(font) : font
  if (metrics === null || typeof metrics !== 'object' || metrics.digits === undefined) {
    throw new TypographyError(
      'TYP_UNKNOWN_FONT',
      { ar: `لا قياسات أرقام للخط «${String(typeof font === 'string' ? font : (font as { family?: string })?.family)}» في الجدول.`, en: `The table holds no digit measurements for "${String(typeof font === 'string' ? font : (font as { family?: string })?.family)}".` },
      { ar: 'استعمل اسم عائلة مقيسة من listFonts()، فحقائق الأرقام لا تُخمَّن.', en: 'Use a measured family name from listFonts(); digit facts are not guessed.' },
    )
  }
  const { latin, arabicIndic, extendedArabicIndic } = metrics.digits
  return {
    family: metrics.family,
    latin,
    arabicIndic,
    extendedArabicIndic,
    needsTabularNums: [latin, arabicIndic, extendedArabicIndic].includes('tnum'),
    tabularColumns: { latin: columnReady(latin), arabicIndic: columnReady(arabicIndic), extendedArabicIndic: columnReady(extendedArabicIndic) },
  }
}
