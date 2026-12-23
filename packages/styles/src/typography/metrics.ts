/**
 * Lookup over the generated metrics table, and the one place where a font reference (a family name, an id, or
 * a metrics object the caller measured) becomes validated numbers.
 *
 * A family that is not in the table is reported as unknown. Nothing here approximates one font from another.
 */
import {
  FONT_METRICS,
  LATIN_REFERENCE_FACES,
  type CorpusBound,
  type FontCategory,
  type FontMetrics,
  type InkExtent,
  type LatinFaceMetrics,
  type VerticalMetricSet,
} from '../generated/font-metrics'
import { TypographyError } from './errors'

/**
 * The numbers the line-height functions need. `FontMetrics` (a row of the generated table) satisfies it, and so
 * does a smaller object measured by the caller for a font the table does not hold.
 *
 * All lengths are font units. `descent` and extent depths are positive distances below the baseline.
 */
export interface LineMetrics {
  readonly family?: string
  readonly unitsPerEm: number
  /** hhea ascender. */
  readonly ascent: number
  /** hhea descender as a positive number. */
  readonly descent: number
  readonly lineGap?: number
  /** Other vertical-metric sets a browser may use instead of hhea (OS/2 typo or win). */
  readonly alternates?: readonly VerticalMetricSet[]
  readonly extents: {
    /** `[top, depth]` of letters, digits and punctuation without tashkeel. */
    readonly unvocalised: InkExtent
    /** `[top, depth]` with any one mark on any letter. Needed for `tashkeel: 'sparse' | 'single'`. */
    readonly singleMark?: InkExtent
    /** `[top, depth]` with shadda plus a vowel above and the deepest mark below. Needed for `tashkeel: true`. */
    readonly fullStack?: InkExtent
    /** `[top, depth]` of the family's own Basic Latin, or null / absent when it has none. */
    readonly latinBasic?: InkExtent | null
  }
  /** Bounds the corpus derived with per-file metrics; when present the functions never return less. */
  readonly corpusBounds?: {
    readonly unvocalised?: CorpusBound
    readonly unvocalisedWithLatin?: CorpusBound
    readonly singleMark?: CorpusBound
    readonly fullStack?: CorpusBound
  }
}

/** A family name or id from the table (`'Cairo'`, `'ibm-plex-sans-arabic'`), a table row, or measured metrics. */
export type FontRef = string | LineMetrics

/** The minimum a face must carry to be one half of a pairing. `FontMetrics` and `LatinFaceMetrics` satisfy it. */
export interface FaceMetrics {
  readonly family: string
  readonly unitsPerEm: number
  readonly ascent: number
  readonly descent: number
  readonly lineGap: number
  readonly xHeight: number | null
  readonly capHeight: number | null
}

/** `'IBM Plex Sans Arabic'`, `"'IBM Plex Sans Arabic'"` and `'ibm-plex-sans-arabic'` are the same key. */
export function fontKey(name: string): string {
  return name
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const ARABIC_BY_KEY: ReadonlyMap<string, FontMetrics> = new Map(FONT_METRICS.flatMap((font) => [[font.id, font], [fontKey(font.family), font]] as const))
const LATIN_BY_KEY: ReadonlyMap<string, LatinFaceMetrics> = new Map(LATIN_REFERENCE_FACES.flatMap((face) => [[face.id, face], [fontKey(face.family), face]] as const))

/** The measured Arabic family with this name or id, or null. Matching ignores case, quotes and punctuation. */
export function findFont(name: string): FontMetrics | null {
  return ARABIC_BY_KEY.get(fontKey(name)) ?? null
}

/** The measured Latin reference face with this name or id, or null. */
export function findLatinFace(name: string): LatinFaceMetrics | null {
  return LATIN_BY_KEY.get(fontKey(name)) ?? null
}

export interface ListFontsFilter {
  /** true: only the families the corpus marks as candidates for interface text. */
  readonly interfaceText?: boolean
  readonly category?: FontCategory
}

/** The measured Arabic families, sorted by id. */
export function listFonts(filter: ListFontsFilter = {}): readonly FontMetrics[] {
  return FONT_METRICS.filter((font) => (filter.interfaceText === undefined || font.interfaceText === filter.interfaceText) && (filter.category === undefined || font.category === filter.category))
}

/**
 * The family that renders Arabic in a CSS `font-family` list: the first one the table knows. Returns null when
 * none is known (a system stack, a proprietary face), and the caller must then treat the font as unknown.
 *
 * Limit: families the table does not know are skipped as if they had no Arabic glyphs. That holds for a Latin
 * face in front of the Arabic one, and fails for an unmeasured face that does cover Arabic (Arial, Tahoma,
 * Segoe UI, a proprietary Arabic family): the browser then renders Arabic with that face, not with the one
 * returned here. Pass the font explicitly when the stack starts with such a face.
 */
export function fontFromStack(families: string | readonly string[]): FontMetrics | null {
  // A comma inside a quoted name (`"Foo, Cairo"`) belongs to that name: split only on commas outside quotes.
  const list = typeof families === 'string' ? (families.match(/(?:"[^"]*"|'[^']*'|[^,])+/g) ?? []) : families
  for (const family of list) {
    const found = findFont(family)
    if (found !== null) return found
  }
  return null
}

/** Names closest to a miss, by shared leading token, so the error can suggest something. */
function suggestions(name: string, pool: readonly { readonly family: string }[]): string {
  const first = fontKey(name).split('-')[0] ?? ''
  const near = first.length > 1 ? pool.filter((entry) => fontKey(entry.family).includes(first)).map((entry) => entry.family) : []
  return (near.length > 0 ? near : pool.map((entry) => entry.family)).slice(0, 6).join(', ')
}

const isLength = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
/** `[top, depth]`: two finite numbers, and the top is not below the bottom (top ≥ −depth). */
const isExtent = (value: unknown): value is InkExtent => Array.isArray(value) && value.length === 2 && isLength(value[0]) && isLength(value[1]) && value[0] + value[1] >= 0

function invalid(what: string, whatAr: string): TypographyError {
  return new TypographyError(
    'TYP_INVALID_METRICS',
    { ar: `قياسات الخط غير صالحة: ${whatAr}.`, en: `The font metrics are not usable: ${what}.` },
    {
      ar: 'مرِّر اسم عائلة من الجدول، أو كائنًا فيه unitsPerEm وascent وdescent (موجبة، بوحدات الخط) وextents.unvocalised على هيئة [top, depth].',
      en: 'Pass a family name from the table, or an object with unitsPerEm, ascent and descent (positive, in font units) and extents.unvocalised as [top, depth].',
    },
  )
}

/** Resolve a reference to validated line metrics. Throws `TYP_UNKNOWN_FONT` or `TYP_INVALID_METRICS`. */
export function requireFont(ref: FontRef): LineMetrics {
  if (typeof ref === 'string') {
    const found = findFont(ref)
    if (found !== null) return found
    const near = suggestions(ref, FONT_METRICS)
    throw new TypographyError(
      'TYP_UNKNOWN_FONT',
      { ar: `الخط «${ref}» ليس في جدول القياسات، ولا نقدّر قياساته من خط آخر.`, en: `The font "${ref}" is not in the measured table, and its metrics are not estimated from another font.` },
      { ar: `استعمل عائلة مقيسة (مثل: ${near})، أو مرِّر قياسات الخط نفسها ككائن LineMetrics.`, en: `Use a measured family (for example: ${near}), or pass the font's own measurements as a LineMetrics object.` },
    )
  }
  if (ref === null || typeof ref !== 'object') throw invalid('expected a family name or a metrics object', 'المطلوب اسم عائلة أو كائن قياسات')
  if (!isLength(ref.unitsPerEm) || ref.unitsPerEm <= 0) throw invalid('unitsPerEm must be a positive number', 'unitsPerEm يجب أن يكون عددًا موجبًا')
  if (!isLength(ref.ascent) || ref.ascent <= 0) throw invalid('ascent must be a positive number', 'ascent يجب أن يكون عددًا موجبًا')
  if (!isLength(ref.descent) || ref.descent < 0) throw invalid('descent must be zero or a positive distance below the baseline', 'descent مسافة موجبة تحت خط الأساس أو صفر')
  if (ref.lineGap !== undefined && (!isLength(ref.lineGap) || ref.lineGap < 0)) throw invalid('lineGap must be zero or positive', 'lineGap صفر أو موجب')
  if (ref.extents === null || typeof ref.extents !== 'object' || !isExtent(ref.extents.unvocalised)) throw invalid('extents.unvocalised must be [top, depth]', 'extents.unvocalised يجب أن يكون [top, depth]')
  for (const key of ['singleMark', 'fullStack', 'latinBasic'] as const) {
    const value = ref.extents[key]
    if (value !== undefined && value !== null && !isExtent(value)) throw invalid(`extents.${key} must be [top, depth]`, `extents.${key} يجب أن يكون [top, depth]`)
  }
  if (ref.alternates !== undefined && !Array.isArray(ref.alternates)) throw invalid('alternates must be a list of metric sets', 'alternates يجب أن تكون قائمة مجموعات قياسات')
  for (const set of ref.alternates ?? []) {
    if (set === null || typeof set !== 'object' || !isLength(set.ascent) || set.ascent <= 0 || !isLength(set.descent) || set.descent < 0) throw invalid('every alternate metric set needs a positive ascent and a non-negative descent', 'كل مجموعة قياسات بديلة تحتاج ascent موجبًا وdescent غير سالب')
  }
  if (ref.corpusBounds !== undefined) {
    if (ref.corpusBounds === null || typeof ref.corpusBounds !== 'object') throw invalid('corpusBounds must be an object of [stacking, containment] pairs', 'corpusBounds يجب أن يكون كائنًا من أزواج [stacking, containment]')
    for (const key of ['unvocalised', 'unvocalisedWithLatin', 'singleMark', 'fullStack'] as const) {
      const bound: unknown = ref.corpusBounds[key]
      if (bound !== undefined && !(Array.isArray(bound) && bound.length === 2 && isLength(bound[0]) && bound[0] > 0 && isLength(bound[1]) && bound[1] > 0)) throw invalid(`corpusBounds.${key} must be [stacking, containment], two positive line heights`, `corpusBounds.${key} يجب أن يكون [stacking, containment] بارتفاعَي سطر موجبين`)
    }
  }
  return ref
}

/** Resolve a reference to a Latin face. A name is looked up among the reference faces; an object is validated. */
export function requireLatinFace(ref: string | FaceMetrics): FaceMetrics {
  if (typeof ref === 'string') {
    const found = findLatinFace(ref)
    if (found !== null) return found
    throw new TypographyError(
      'TYP_UNKNOWN_FONT',
      { ar: `الخط اللاتيني «${ref}» ليس بين الخطوط المرجعية المقيسة.`, en: `The Latin face "${ref}" is not among the measured reference faces.` },
      {
        ar: `استعمل أحد المقيس (${LATIN_REFERENCE_FACES.map((face) => face.family).join(', ')})، أو مرِّر كائنًا فيه family وunitsPerEm وascent وdescent وlineGap وxHeight وcapHeight من جداول الخط hhea وOS/2.`,
        en: `Use a measured one (${LATIN_REFERENCE_FACES.map((face) => face.family).join(', ')}), or pass an object with family, unitsPerEm, ascent, descent, lineGap, xHeight and capHeight read from the font's hhea and OS/2 tables.`,
      },
    )
  }
  return requireFace(ref)
}

/** Validate the vertical metrics of one half of a pairing. */
export function requireFace(face: FaceMetrics): FaceMetrics {
  if (face === null || typeof face !== 'object' || typeof face.family !== 'string' || face.family.trim() === '') throw invalid('a face needs a family name', 'الخط يحتاج اسم عائلة')
  if (!isLength(face.unitsPerEm) || face.unitsPerEm <= 0) throw invalid('unitsPerEm must be a positive number', 'unitsPerEm يجب أن يكون عددًا موجبًا')
  if (!isLength(face.ascent) || face.ascent <= 0) throw invalid('ascent must be a positive number', 'ascent يجب أن يكون عددًا موجبًا')
  if (!isLength(face.descent) || face.descent < 0) throw invalid('descent must be zero or a positive distance below the baseline', 'descent مسافة موجبة تحت خط الأساس أو صفر')
  if (!isLength(face.lineGap) || face.lineGap < 0) throw invalid('lineGap must be zero or positive', 'lineGap صفر أو موجب')
  for (const key of ['xHeight', 'capHeight'] as const) {
    const value = face[key]
    if (value !== null && (!isLength(value) || value < 0)) throw invalid(`${key} must be a positive number or null`, `${key} عدد موجب أو null`)
  }
  return face
}

/** Resolve the Arabic half of a pairing: a table family, or a caller-supplied face. */
export function requireArabicFace(ref: string | FaceMetrics): FaceMetrics {
  if (typeof ref !== 'string') return requireFace(ref)
  const found = findFont(ref)
  if (found !== null) return found
  requireFont(ref) // throws TYP_UNKNOWN_FONT with suggestions
  throw new Error('unreachable')
}
