/**
 * arabic.date.week — first day of the week and weekend days by region.
 *
 * Supported regions: EG and SA. Everything else is reported as unsupported; a week start is never guessed
 * (Saturday, Sunday and Monday are all in use across Arab countries, and it has changed by decree before).
 *
 * The facts are CLDR 49 extracts from the corpus region files. Each answer carries its confidence: the week
 * fields equal the upstream source (`confidence`), while the region record as a whole is still `needs-review`
 * in the corpus (`fileConfidence`). Neither is a statement about labour law or any one employer's week.
 */
import { dateIssue, type DateIssue } from './errors'
import { WEEK_INFO, type GeneratedConfidence } from './generated/calendar-data'
import type { Weekday } from './iso'

export type WeekRegion = keyof typeof WEEK_INFO

export const WEEK_REGIONS = Object.keys(WEEK_INFO) as readonly WeekRegion[]

export interface WeekInfo {
  supported: true
  region: WeekRegion
  firstDay: Weekday
  /** Weekend days in week order. */
  weekend: readonly Weekday[]
  /** Minimum days of a week that must fall in the new year for it to be week 1 (CLDR world default where listed). */
  minimalDays: number
  /** Confidence of the week fields themselves (they are CLDR extracts). */
  confidence: GeneratedConfidence
  /** Confidence of the whole corpus record the fields come from. */
  fileConfidence: GeneratedConfidence
  /** Fields CLDR does not state for this country and fills from its world default. */
  worldDefaults: readonly string[]
  source: string
}

export interface WeekInfoUnsupported {
  supported: false
  /** The region as asked, upper-cased; `null` when the input had no region. */
  region: string | null
  error: DateIssue
}

/**
 * Week facts for a region code (`'EG'`) or a locale tag with a region (`'ar-SA'`).
 *
 *   weekInfo('EG') → { supported: true, firstDay: 'sat', weekend: ['fri', 'sat'], confidence: 'verified', … }
 *   weekInfo('AE') → { supported: false, region: 'AE', error: { code: 'unsupported-region', … } }
 */
export function weekInfo(regionOrLocale: string): WeekInfo | WeekInfoUnsupported {
  const text = typeof regionOrLocale === 'string' ? regionOrLocale.trim().replace(/_/g, '-') : ''
  // A locale tag: the region is the subtag right after the language, or after a four-letter script
  // (ar-SA, ar-Arab-SA, ar-SA-u-nu-latn). Nothing further along is a region: in `ar-u-nu-latn`, `hi-t-sa` or
  // `en-x-eg` the two-letter subtags are extension keys and values, and reading them as a country would be a guess.
  const parts = text.split('-')
  const regionPart = parts.length === 1 ? parts[0] : /^[A-Za-z]{4}$/.test(parts[1] as string) ? parts[2] : parts[1]
  const region = regionPart && /^[A-Za-z]{2}$/.test(regionPart) ? regionPart.toUpperCase() : null
  if (region !== null && Object.prototype.hasOwnProperty.call(WEEK_INFO, region)) {
    const info = WEEK_INFO[region as WeekRegion]
    return {
      supported: true,
      region: info.region,
      firstDay: info.firstDay,
      // Fresh arrays: the generated table is shared by every caller.
      weekend: [...info.weekend],
      minimalDays: info.minimalDays,
      confidence: info.confidence,
      fileConfidence: info.fileConfidence,
      worldDefaults: [...info.worldDefaults],
      source: info.source,
    }
  }
  return { supported: false, region, error: dateIssue('unsupported-region', { value: String(regionOrLocale) }) }
}
