/**
 * Where the date components get their settings: explicit options first, then the experience scope, then Arabic
 * (Egypt) defaults, so the hooks also work in an app that has no <ExperienceScope>.
 *
 * Regional facts are never guessed. A region without compiled week data (anything but EG and SA) gets no weekend,
 * and its week starts on Monday — the ISO 8601 week, the standard the stored value already follows — until the
 * scope or the caller states a `firstDayOfWeek`.
 */
import { toDisplayDigits, type DisplayNumerals } from '@hayzo/arabic'
import { assertDateLocale, eraName, formatDate, isIsoDate, isoFromJsDate, monthName, tryFormatDate, weekInfo, type CalendarId, type DateLocale, type IsoDate, type Weekday } from '@hayzo/arabic/date'
import { displayNumerals, isArabicLocale } from '../../internal/locale'
import { useExperience, type ExperienceValue } from '../../platform/experience'

/** Settings every date hook accepts. All optional: each one defaults from the experience scope. */
export interface DateEnvironmentOptions {
  /** Language of names and messages, and the order of the segments. Default: the scope's, else `ar-EG`. */
  locale?: DateLocale
  /** Interface direction; decides which arrow key means "next". Default: the scope's, else the locale's. */
  direction?: 'rtl' | 'ltr'
  /** Digits to display. Every digit system is always accepted on input. Default: the scope's, else `latn`. */
  numerals?: DisplayNumerals
  /** Region whose week facts apply (`EG`, `SA`). Default: the scope's, else the locale's region. */
  region?: string
  /** First day of the week. Default: the scope's or region's; Monday (ISO 8601) when the region is unsupported. */
  firstDayOfWeek?: Weekday
  /** Weekend days, for styling. Default: the region's; none when the region is unsupported. */
  weekend?: readonly Weekday[]
  /** Today as `YYYY-MM-DD`. Default: the current day in the scope's time zone, else in the browser's. */
  today?: string
}

export interface DateEnvironment {
  locale: DateLocale
  direction: 'rtl' | 'ltr'
  numerals: DisplayNumerals
  calendar: CalendarId
  firstDayOfWeek: Weekday
  weekend: readonly Weekday[]
  today: IsoDate
}

/** ISO-8601 weekday numbers (Monday = 1), as the experience context states them. */
const ISO_WEEKDAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

/**
 * The nearest scope, or `null` outside one. `useExperience` calls one `useContext` and then throws when there is no
 * provider, so catching it keeps the hook order identical on every render.
 */
function useScopeOrNull(): ExperienceValue | null {
  try {
    return useExperience()
  } catch {
    return null
  }
}

function currentDay(timeZone: string | undefined): IsoDate {
  const now = new Date()
  if (timeZone !== undefined) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now)
      const part = (type: string) => Number(parts.find((p) => p.type === type)?.value)
      return isoFromJsDate(new Date(Date.UTC(part('year'), part('month') - 1, part('day'))), 'utc')
    } catch {
      // A time zone this browser does not know: its own day is the best statement available.
    }
  }
  return isoFromJsDate(now, 'local')
}

function readToday(today: string | undefined): IsoDate | null {
  if (today === undefined || isIsoDate(today)) return today ?? null
  warnOnce(`today=${JSON.stringify(today)} is not a date in the form YYYY-MM-DD, so the current day is used. Pass a real Gregorian date such as "2026-12-23". | القيمة today ليست تاريخًا بالصيغة YYYY-MM-DD، فيُستعمل اليوم الحالي.`)
  return null
}

export function useDateEnvironment(options: DateEnvironmentOptions): DateEnvironment {
  const scope = useScopeOrNull()
  const locale = assertDateLocale(options.locale ?? scope?.locale ?? 'ar-EG')
  // A locale stated by the caller also states its region, unless the caller names another one.
  const region = options.region ?? (options.locale === undefined ? scope?.region : undefined) ?? locale
  const week = weekInfo(region)
  const scopeDay = options.region === undefined && options.locale === undefined ? scope?.firstDayOfWeek : undefined
  return {
    locale,
    direction: options.direction ?? scope?.direction ?? (isArabicLocale(locale) ? 'rtl' : 'ltr'),
    numerals: options.numerals ?? (scope ? displayNumerals(scope) : 'latn'),
    calendar: scope?.calendar === 'islamic-umalqura' ? 'islamic-umalqura' : 'gregory',
    firstDayOfWeek: options.firstDayOfWeek ?? (scopeDay !== undefined ? ISO_WEEKDAYS[scopeDay - 1] : undefined) ?? (week.supported ? week.firstDay : 'mon'),
    weekend: options.weekend ?? (week.supported ? week.weekend : []),
    today: readToday(options.today) ?? currentDay(scope?.timeZone),
  }
}

export const DATE_CALENDARS: readonly CalendarId[] = ['gregory', 'islamic-umalqura']

export function otherCalendar(calendar: CalendarId): CalendarId {
  return calendar === 'gregory' ? 'islamic-umalqura' : 'gregory'
}

type TextSettings = Pick<DateEnvironment, 'locale' | 'numerals'>

/** A year or a day number in the display digits, without grouping: ٢٠٢٦. */
export function dateDigits(value: number | string, { numerals }: Pick<DateEnvironment, 'numerals'>): string {
  return toDisplayDigits(String(value), numerals)
}

/** «رجب ١٤٤٨ هـ», «ديسمبر 2026». */
export function monthHeading(year: number, month: number, calendar: CalendarId, env: TextSettings): string {
  const text = `${monthName(month, calendar, env.locale)} ${dateDigits(year, env)}`
  return calendar === 'gregory' ? text : `${text} ${eraName(calendar, env.locale)}`
}

/** One date with its era always written, isolated as a unit. `null` when the calendar has no data for it. */
function withEra(iso: string, calendar: CalendarId, env: TextSettings): string | null {
  const text = tryFormatDate(iso, { calendar, locale: env.locale, numerals: env.numerals, isolate: false })
  if (!text.ok) return null
  const full = calendar === 'gregory' ? `${text.value} ${eraName(calendar, env.locale)}` : text.value
  return `${isArabicLocale(env.locale) ? '\u2067' : '\u2066'}${full}\u2069`
}

export interface DualDate {
  /** The date in the calendar on display, or `null` when that calendar has no data for it. */
  primary: string | null
  secondary: string | null
}

/** One stored date in both calendars, each half isolated: «٧ رجب ١٤٤٨ هـ», «١٦ ديسمبر ٢٠٢٦ م». */
export function dualDate(iso: string, calendar: CalendarId, env: TextSettings): DualDate {
  return { primary: withEra(iso, calendar, env), secondary: withEra(iso, otherCalendar(calendar), env) }
}

/** The date as one accessible name: weekday, day, month and year. Falls back to Gregorian outside the table. */
export function spokenDate(iso: string, calendar: CalendarId, env: TextSettings): string {
  const shown = tryFormatDate(iso, { calendar, locale: env.locale, numerals: env.numerals, style: 'full', isolate: false })
  return shown.ok ? shown.value : formatDate(iso, { locale: env.locale, numerals: env.numerals, style: 'full', isolate: false })
}

const warned = new Set<string>()
/** Development-time misuse is reported once per message, with the fix. */
export function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(`[hz] ${message}`)
}
