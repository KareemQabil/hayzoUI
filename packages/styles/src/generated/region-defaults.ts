/**
 * GENERATED FILE — do not edit by hand. Regenerate with:
 *   HAYZO_KB=<corpus data dir> node knowledge/compile/styles-foundation.mjs
 *
 * Generator : knowledge/compile/styles-foundation.mjs
 * Corpus    : hayzo-kb @ b833d48
 * Sources   :
 *   data/regions/EG.json  sha256 01d7a2c4676b986cef3f36481f70b3fa934a2b05541273faa7d1696b28232435
 *   data/regions/SA.json  sha256 c9b1cfcd162c3fc78002daffd6716e136b5db23c828e834b87bf8a75c7112513
 * Upstream  : Google libphonenumber v9.0.43; IANA Time Zone Database 2026f; Unicode CLDR 49.0.0
 *
 * Regional defaults for the supported regions only (EG, SA). A region that is not a key of this table is
 * unsupported and must be reported as such — never approximated from a neighbour.
 *
 * Confidence is per fact: `verified` unless the corpus file lists the field in data.fieldProvenance. The corpus
 * file-level badge (the lowest confidence of any field in the file, including fields not compiled here) is kept in
 * `fileConfidence`, and `needsReview` names the fields of the source file that carry it. `path` is the JSON path
 * of the fact inside the source file's `data`. Weekdays are ISO-8601 numbers (Monday = 1 … Sunday = 7); the corpus
 * stores them as names. Calendars are CLDR identifiers in the corpus's order of preference ("gregorian" is the
 * calendar the engine calls "gregory").
 *
 * These are formatting defaults extracted from CLDR and tzdata. They are not legal, tax or compliance advice.
 */

export type CorpusConfidence = 'verified' | 'needs-review' | 'unverified'

export interface RegionFact<T> {
  readonly value: T
  readonly confidence: CorpusConfidence
  /** JSON path of the fact inside the source file's `data`. */
  readonly path: string
  /** True when CLDR does not state the fact for this country and the corpus recorded the world default. */
  readonly worldDefault?: true
}

export interface RegionDefaults {
  readonly region: SupportedRegion
  readonly name: { readonly ar: string; readonly en: string }
  /** The corpus file-level badge: the lowest confidence of any field in the source file. */
  readonly fileConfidence: CorpusConfidence
  /** Fields of the source file that are not verified (they are the reason for a needs-review badge). */
  readonly needsReview: readonly string[]
  readonly locale: RegionFact<string>
  readonly numberingSystem: RegionFact<'arab' | 'latn' | 'arabext'>
  readonly hourCycle: RegionFact<'h11' | 'h12' | 'h23' | 'h24'>
  readonly currency: RegionFact<string>
  readonly firstDayOfWeek: RegionFact<1 | 2 | 3 | 4 | 5 | 6 | 7>
  readonly weekend: RegionFact<readonly (1 | 2 | 3 | 4 | 5 | 6 | 7)[]>
  readonly calendars: RegionFact<readonly string[]>
  readonly timeZones: RegionFact<readonly string[]>
}

export const SUPPORTED_REGIONS = ['EG','SA'] as const
export type SupportedRegion = (typeof SUPPORTED_REGIONS)[number]

export const REGION_DEFAULTS_SOURCE = {
  generator: 'knowledge/compile/styles-foundation.mjs',
  corpusCommit: 'b833d48',
  files: ['data/regions/EG.json','data/regions/SA.json'],
  upstream: ['Google libphonenumber v9.0.43','IANA Time Zone Database 2026f','Unicode CLDR 49.0.0'],
} as const

export const REGION_DEFAULTS: Readonly<Record<SupportedRegion, RegionDefaults>> = {
  EG: {
    region: 'EG',
    name: { ar: 'مصر', en: 'Egypt' },
    fileConfidence: 'needs-review',
    needsReview: ['dialectGroup'],
    locale: { value: 'ar-EG', confidence: 'verified', path: 'locales[0].tag' },
    numberingSystem: { value: 'arab', confidence: 'verified', path: 'locales[0].defaultNumberingSystem' },
    hourCycle: { value: 'h12', confidence: 'verified', path: 'locales[0].hourCycle' },
    currency: { value: 'EGP', confidence: 'verified', path: 'currency.primary' },
    firstDayOfWeek: { value: 6, confidence: 'verified', path: 'week.firstDay' },
    weekend: { value: [5,6], confidence: 'verified', path: 'week.weekend' },
    calendars: { value: ['gregorian','coptic','islamic','islamic-civil','islamic-tbla'], confidence: 'verified', path: 'calendars' },
    timeZones: { value: ['Africa/Cairo'], confidence: 'verified', path: 'timeZones' },
  },
  SA: {
    region: 'SA',
    name: { ar: 'المملكة العربية السعودية', en: 'Saudi Arabia' },
    fileConfidence: 'needs-review',
    needsReview: ['dialectGroup'],
    locale: { value: 'ar-SA', confidence: 'verified', path: 'locales[0].tag' },
    numberingSystem: { value: 'arab', confidence: 'verified', path: 'locales[0].defaultNumberingSystem' },
    hourCycle: { value: 'h12', confidence: 'verified', path: 'locales[0].hourCycle' },
    currency: { value: 'SAR', confidence: 'verified', path: 'currency.primary' },
    firstDayOfWeek: { value: 7, confidence: 'verified', path: 'week.firstDay' },
    weekend: { value: [5,6], confidence: 'verified', path: 'week.weekend' },
    calendars: { value: ['gregorian','islamic-umalqura','islamic','islamic-rgsa'], confidence: 'verified', path: 'calendars' },
    timeZones: { value: ['Asia/Riyadh'], confidence: 'verified', path: 'timeZones' },
  },
}
