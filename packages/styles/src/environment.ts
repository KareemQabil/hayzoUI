/**
 * Language, locale, region and user preferences → the environment half of an experience.
 *
 * Each axis is explicit and independent: direction is not inferred from the locale at runtime (it is a column of the
 * `LOCALES` table), numerals and calendar are display preferences, and regional defaults come from the generated
 * corpus table for the supported regions only. An unknown locale or region is an issue — never a neighbour's data.
 */
import type { ExperienceContext, IsoWeekday } from '@hayzo/tokens/foundations'
import { REGION_DEFAULTS, REGION_DEFAULTS_SOURCE, SUPPORTED_REGIONS, type CorpusConfidence, type SupportedRegion } from './generated/region-defaults'
import { APPEARANCES, CONTRASTS, type Appearance, type ContrastLevel } from './appearance'

/** The `language` shorthand: a language and the locale it stands for. */
export const LANGUAGES = {
  ar: { locale: 'ar-EG', direction: 'rtl', numberingSystem: 'arab', region: 'EG' },
  en: { locale: 'en-US', direction: 'ltr', numberingSystem: 'latn', region: 'US' },
} as const satisfies Record<string, { locale: string; direction: ExperienceContext['direction']; numberingSystem: string; region: string }>
export type LanguageId = keyof typeof LANGUAGES

/**
 * Supported locales. `region` is the locale's own region subtag; regional DEFAULTS exist only for the regions in the
 * generated table (EG, SA). `en-US` is supported as an interface language: its region has no compiled defaults, so
 * currency, week start, hour cycle and time zone stay unset unless the selection states them or names a region.
 */
export const LOCALES = {
  'ar-EG': { language: 'ar', direction: 'rtl', region: 'EG' },
  'ar-SA': { language: 'ar', direction: 'rtl', region: 'SA' },
  'en-US': { language: 'en', direction: 'ltr', region: 'US' },
} as const satisfies Record<string, { language: LanguageId; direction: ExperienceContext['direction']; region: string }>
export type LocaleId = keyof typeof LOCALES

export const NUMERALS = ['arab', 'latn', 'arabext'] as const
export type NumeralsId = (typeof NUMERALS)[number]
export const CALENDARS = ['gregory', 'islamic-umalqura'] as const
export type CalendarId = (typeof CALENDARS)[number]
export const HOUR_CYCLES = ['h11', 'h12', 'h23', 'h24'] as const
export type HourCycle = (typeof HOUR_CYCLES)[number]

/** Every preference a selection may state. All optional; each is independent of the others. */
export interface ExperiencePreferences {
  /** Light or dark colour values. Default `light`. */
  appearance?: Appearance
  /** Brand id from the catalogue. Default `neutral-blue`. */
  brand?: string
  /** BCP 47 locale: `ar-EG`, `ar-SA` or `en-US`. When given without `language`, the language follows it. */
  locale?: string
  /** Region whose defaults apply (currency, week start, hour cycle, time zone): `EG` or `SA`. Defaults to the locale's region. */
  region?: string
  /** Digits to DISPLAY. Every numeral system is always accepted on input. Default: the region's, else the language's. */
  numerals?: NumeralsId
  /** Calendar to display dates in; stored dates stay ISO Gregorian. Default `gregory`. */
  calendar?: CalendarId
  /** ISO 4217 default currency for formatting. Default: the region's. */
  currency?: string
  /** IANA time zone. Default: the region's, when the region has exactly one. */
  timeZone?: string
  /** ISO-8601 weekday (Monday = 1 … Sunday = 7). Default: the region's. */
  firstDayOfWeek?: IsoWeekday
  /** Default: the region's. */
  hourCycle?: HourCycle
  /** Default `full`. */
  motion?: ExperienceContext['motion']
  /** `more` raises text and boundary contrast; `forced` maps every colour to a CSS system colour. Default `normal`. */
  contrast?: ContrastLevel
  /** Default `ui`. */
  mixedScriptAlignment?: ExperienceContext['mixedScriptAlignment']
}

export type EnvironmentIssueCode =
  | 'unknown-language'
  | 'unsupported-locale'
  | 'locale-language-mismatch'
  | 'unsupported-region'
  | 'unsupported-appearance'
  | 'unsupported-numerals'
  | 'unsupported-calendar'
  | 'invalid-currency'
  | 'invalid-time-zone'
  | 'invalid-first-day-of-week'
  | 'unsupported-hour-cycle'
  | 'unsupported-motion'
  | 'unsupported-contrast'
  | 'unsupported-mixed-script-alignment'

export interface EnvironmentIssue {
  readonly code: EnvironmentIssueCode
  readonly path: string
  readonly message: string
  readonly fix: string
  readonly ar: string
  readonly received?: unknown
}

/** A default that was taken from the corpus table, with its provenance. */
export interface AppliedRegionalDefault {
  readonly value: string | number
  readonly confidence: CorpusConfidence
  /** JSON path of the fact in the corpus region file. */
  readonly path: string
}

export type RegionalField = 'numerals' | 'currency' | 'firstDayOfWeek' | 'hourCycle' | 'timeZone'

/** What the region contributed to this experience — or the explicit statement that it contributed nothing. */
export type RegionalDefaults =
  | {
      readonly status: 'supported'
      readonly region: SupportedRegion
      /** The corpus file-level badge. `needs-review` here is caused by the fields in `needsReview`, none of which are applied. */
      readonly fileConfidence: CorpusConfidence
      readonly needsReview: readonly string[]
      /** Only the defaults that were actually used (a field the selection states is not listed). */
      readonly applied: Readonly<Partial<Record<RegionalField, AppliedRegionalDefault>>>
      readonly source: typeof REGION_DEFAULTS_SOURCE
    }
  | {
      readonly status: 'unsupported'
      readonly region: string
      readonly reason: string
      readonly applied: Readonly<Record<string, never>>
    }

export interface Environment {
  readonly language: LanguageId
  readonly locale: LocaleId
  readonly appearance: Appearance
  readonly contrast: ContrastLevel
  readonly hourCycle?: HourCycle
  /** The environment fields of the experience context (density and input modality come from the context preset). */
  readonly context: Pick<ExperienceContext, 'locale' | 'direction' | 'numberingSystem' | 'region' | 'calendar' | 'motion' | 'contrast' | 'mixedScriptAlignment'>
    & Partial<Pick<ExperienceContext, 'defaultCurrency' | 'timeZone' | 'firstDayOfWeek'>>
  readonly regional: RegionalDefaults
}

export type EnvironmentResult = { readonly ok: true; readonly environment: Environment } | { readonly ok: false; readonly issues: readonly EnvironmentIssue[] }

const quote = (values: readonly (string | number)[]) => values.map((value) => `'${value}'`).join(', ')
const TIME_ZONE = /^(?:UTC|GMT|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*)$/
const own = <T extends object>(table: T, key: unknown): key is keyof T => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key)
const isSupportedRegion = (region: unknown): region is SupportedRegion => SUPPORTED_REGIONS.some((supported) => supported === region)

/**
 * Resolves language, locale, region and preferences. `language` is the shorthand (ar → ar-EG, en → en-US); `locale`
 * is the full form. Stating both is allowed when they agree.
 */
export function resolveEnvironment(selection: ExperiencePreferences & { language?: string }): EnvironmentResult {
  const issues: EnvironmentIssue[] = []
  const oneOf = <T extends string>(code: EnvironmentIssueCode, field: string, value: unknown, allowed: readonly T[], fallback: T, ar: string): T => {
    if (value === undefined) return fallback
    if (allowed.some((entry) => entry === value)) return value as T
    issues.push({ code, path: `selection.${field}`, message: `${JSON.stringify(value)} is not a supported ${field}.`, fix: `Use one of ${quote(allowed)}, or leave ${field} out for the default ('${fallback}').`, ar: `${ar} القيم المتاحة: ${allowed.join('، ')}.`, received: value })
    return fallback
  }

  // Language and locale.
  let language: LanguageId | undefined
  if (selection.language !== undefined) {
    if (own(LANGUAGES, selection.language)) language = selection.language
    else issues.push({ code: 'unknown-language', path: 'selection.language', message: `${JSON.stringify(selection.language)} is not a supported language.`, fix: `Use one of ${quote(Object.keys(LANGUAGES))}, or state a full locale with \`locale\`.`, ar: 'اللغة غير مدعومة. المتاح: ‎ar‎ و‎en‎، أو حدِّد ‎locale‎ كاملًا.', received: selection.language })
  }
  let locale: LocaleId | undefined
  if (selection.locale !== undefined) {
    if (own(LOCALES, selection.locale)) locale = selection.locale
    else issues.push({ code: 'unsupported-locale', path: 'selection.locale', message: `${JSON.stringify(selection.locale)} is not a supported locale in this release.`, fix: `Use one of ${quote(Object.keys(LOCALES))}. Other locales are not approximated; an English interface for Egypt or Saudi Arabia is { language: 'en', region: 'EG' | 'SA' }.`, ar: 'اللغة المحلية غير مدعومة في هذا الإصدار. المتاح: ‎ar-EG‎ و‎ar-SA‎ و‎en-US‎. لا تُقرَّب اللغات المحلية الأخرى.', received: selection.locale })
  }
  if (language !== undefined && locale !== undefined && LOCALES[locale].language !== language) {
    issues.push({ code: 'locale-language-mismatch', path: 'selection.locale', message: `locale '${locale}' is not a locale of language '${language}'.`, fix: 'State only one of them, or make them agree (ar ↔ ar-EG / ar-SA, en ↔ en-US).', ar: 'اللغة واللغة المحلية غير متطابقتين. حدِّد إحداهما فقط أو اجعلهما متوافقتين.', received: { language, locale } })
  }
  if (language === undefined && locale === undefined && selection.language === undefined && selection.locale === undefined) {
    issues.push({ code: 'unknown-language', path: 'selection.language', message: 'The selection states neither a language nor a locale.', fix: "Add language: 'ar' | 'en' or a locale.", ar: 'لم تُحدَّد لغة ولا لغة محلية. أضف ‎language‎ أو ‎locale‎.' })
  }
  const resolvedLocale: LocaleId = locale ?? (language !== undefined ? LANGUAGES[language].locale : 'ar-EG')
  const resolvedLanguage: LanguageId = LOCALES[resolvedLocale].language

  // Region: stated, else the locale's own. Only regions in the generated table have defaults.
  const localeRegion = LOCALES[resolvedLocale].region
  let region: string = localeRegion
  if (selection.region !== undefined) {
    if (isSupportedRegion(selection.region)) region = selection.region
    else issues.push({ code: 'unsupported-region', path: 'selection.region', message: `Region ${JSON.stringify(selection.region)} is not supported in this release.`, fix: `Use one of ${quote(SUPPORTED_REGIONS)}, or leave region out and state currency, firstDayOfWeek, hourCycle and timeZone yourself. Regional facts are never guessed.`, ar: 'المنطقة غير مدعومة في هذا الإصدار. المتاح: ‎EG‎ و‎SA‎، أو حدِّد العملة وبداية الأسبوع ونظام الساعة والمنطقة الزمنية يدويًا. لا تُخمَّن الحقائق الإقليمية.', received: selection.region })
  }
  const defaults = isSupportedRegion(region) ? REGION_DEFAULTS[region] : undefined

  const appearance = oneOf('unsupported-appearance', 'appearance', selection.appearance, APPEARANCES, 'light', 'المظهر غير مدعوم.')
  const contrast = oneOf('unsupported-contrast', 'contrast', selection.contrast, CONTRASTS, 'normal', 'مستوى التباين غير مدعوم.')
  const motion = oneOf('unsupported-motion', 'motion', selection.motion, ['full', 'reduced'] as const, 'full', 'تفضيل الحركة غير مدعوم.')
  const mixedScriptAlignment = oneOf('unsupported-mixed-script-alignment', 'mixedScriptAlignment', selection.mixedScriptAlignment, ['ui', 'content'] as const, 'ui', 'محاذاة النص المختلط غير مدعومة.')
  const calendar = oneOf('unsupported-calendar', 'calendar', selection.calendar, CALENDARS, 'gregory', 'التقويم غير مدعوم.')

  const applied: Partial<Record<RegionalField, AppliedRegionalDefault>> = {}
  const fromRegion = <T extends string | number>(field: RegionalField, fact: { value: T; confidence: CorpusConfidence; path: string } | undefined): T | undefined => {
    if (!fact) return undefined
    applied[field] = { value: fact.value, confidence: fact.confidence, path: fact.path }
    return fact.value
  }

  // Numerals: the region's default applies to the region's own primary locale; otherwise the language's.
  const languageNumerals: NumeralsId = LANGUAGES[resolvedLanguage].numberingSystem
  let numerals = oneOf('unsupported-numerals', 'numerals', selection.numerals, NUMERALS, languageNumerals, 'نظام الأرقام غير مدعوم.')
  if (selection.numerals === undefined && defaults && defaults.locale.value === resolvedLocale) numerals = fromRegion('numerals', defaults.numberingSystem) ?? numerals

  let currency: string | undefined
  if (selection.currency !== undefined) {
    if (typeof selection.currency === 'string' && /^[A-Z]{3}$/.test(selection.currency)) currency = selection.currency
    else issues.push({ code: 'invalid-currency', path: 'selection.currency', message: `${JSON.stringify(selection.currency)} is not an ISO 4217 currency code.`, fix: "Use three upper-case letters, for example 'EGP' or 'SAR'.", ar: 'رمز العملة ليس بصيغة ‎ISO 4217‎. استخدم ثلاثة حروف لاتينية كبيرة مثل ‎EGP‎ أو ‎SAR‎.', received: selection.currency })
  } else currency = fromRegion('currency', defaults?.currency)

  let timeZone: string | undefined
  if (selection.timeZone !== undefined) {
    if (typeof selection.timeZone === 'string' && TIME_ZONE.test(selection.timeZone)) timeZone = selection.timeZone
    else issues.push({ code: 'invalid-time-zone', path: 'selection.timeZone', message: `${JSON.stringify(selection.timeZone)} is not an IANA time-zone identifier.`, fix: "Use an identifier such as 'Africa/Cairo', 'Asia/Riyadh' or 'UTC'.", ar: 'المنطقة الزمنية ليست بصيغة ‎IANA‎. استخدم مثل ‎Africa/Cairo‎ أو ‎Asia/Riyadh‎.', received: selection.timeZone })
  } else if (defaults && defaults.timeZones.value.length === 1) {
    const zone = defaults.timeZones.value[0]
    if (zone !== undefined) timeZone = fromRegion('timeZone', { value: zone, confidence: defaults.timeZones.confidence, path: `${defaults.timeZones.path}[0]` })
  }

  let firstDayOfWeek: IsoWeekday | undefined
  if (selection.firstDayOfWeek !== undefined) {
    if ([1, 2, 3, 4, 5, 6, 7].some((day) => day === selection.firstDayOfWeek)) firstDayOfWeek = selection.firstDayOfWeek
    else issues.push({ code: 'invalid-first-day-of-week', path: 'selection.firstDayOfWeek', message: `${JSON.stringify(selection.firstDayOfWeek)} is not an ISO-8601 weekday.`, fix: 'Use a number from 1 (Monday) to 7 (Sunday); Saturday is 6.', ar: 'بداية الأسبوع يجب أن تكون رقمًا من ١ (الاثنين) إلى ٧ (الأحد)؛ السبت ٦.', received: selection.firstDayOfWeek })
  } else firstDayOfWeek = fromRegion('firstDayOfWeek', defaults?.firstDayOfWeek)

  let hourCycle: HourCycle | undefined
  if (selection.hourCycle !== undefined) hourCycle = oneOf('unsupported-hour-cycle', 'hourCycle', selection.hourCycle, HOUR_CYCLES, 'h12', 'نظام الساعة غير مدعوم.')
  else hourCycle = fromRegion('hourCycle', defaults?.hourCycle)

  if (issues.length > 0) return { ok: false, issues }

  const regional: RegionalDefaults = defaults
    ? { status: 'supported', region: defaults.region, fileConfidence: defaults.fileConfidence, needsReview: defaults.needsReview, applied, source: REGION_DEFAULTS_SOURCE }
    : { status: 'unsupported', region, reason: `No regional defaults are compiled for ${region}; only ${SUPPORTED_REGIONS.join(' and ')} are supported in this release. Currency, week start, hour cycle and time zone are unset unless the selection states them.`, applied: {} }

  return {
    ok: true,
    environment: {
      language: resolvedLanguage,
      locale: resolvedLocale,
      appearance,
      contrast,
      ...(hourCycle !== undefined ? { hourCycle } : {}),
      context: {
        locale: resolvedLocale,
        direction: LOCALES[resolvedLocale].direction,
        numberingSystem: numerals,
        region,
        calendar,
        motion,
        contrast,
        mixedScriptAlignment,
        ...(currency !== undefined ? { defaultCurrency: currency } : {}),
        ...(timeZone !== undefined ? { timeZone } : {}),
        ...(firstDayOfWeek !== undefined ? { firstDayOfWeek } : {}),
      },
      regional,
    },
  }
}
