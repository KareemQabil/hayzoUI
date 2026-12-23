/**
 * arabic.date.names — month, weekday and era names for ar-EG, ar-SA and en-US.
 *
 * Arabic has several families of Gregorian month names. Egypt and Saudi Arabia use the English-derived family
 * (يناير، فبراير …); the Levant and Iraq use كانون الثاني، شباط …; the Maghreb has its own (جانفي / يناير /
 * نونبر …). Only the first family is compiled, because only EG and SA are supported regions. Any other locale
 * gets an explicit `unsupported-locale` — a month name is never guessed.
 *
 * Arabic names, Hijri names in both languages and English month names come from the generated corpus table.
 * English weekday names are not in the corpus; they are written here by hand and marked as such.
 */
import type { CalendarId } from './calendar'
import { DateError, dateIssue, fail, ok, type DateResult } from './errors'
import {
  ERAS,
  GREGORIAN_MONTHS_AR,
  GREGORIAN_MONTHS_EN,
  HIJRI_MONTHS_AR,
  HIJRI_MONTHS_EN,
  WEEKDAYS_AR,
} from './generated/calendar-data'
import type { Weekday } from './iso'

export type DateLocale = 'ar-EG' | 'ar-SA' | 'en-US'

export const DATE_LOCALES: readonly DateLocale[] = ['ar-EG', 'ar-SA', 'en-US']

/** `wide`: يناير / January. `abbreviated`: Jan (Arabic has no shorter written form: same as wide). `narrow`: one letter. */
export type MonthNameWidth = 'wide' | 'abbreviated' | 'narrow'
/** `wide`: الأحد / Sunday. `short`: أحد / Sun. `narrow`: ح / S. */
export type WeekdayNameWidth = 'wide' | 'short' | 'narrow'

/** English weekday names. NOT from the corpus (it has Arabic weekdays only); written by hand. */
const WEEKDAYS_EN: Record<WeekdayNameWidth, Record<Weekday, string>> = {
  wide: { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' },
  short: { sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat' },
  narrow: { sun: 'S', mon: 'M', tue: 'T', wed: 'W', thu: 'T', fri: 'F', sat: 'S' },
}

/**
 * Maps a locale tag to a supported date locale. Case-insensitive, exact match on language-region; anything
 * else — including bare `ar` and other Arabic regions — is `unsupported-locale`.
 */
export function resolveDateLocale(tag: string): DateResult<DateLocale> {
  const wanted = typeof tag === 'string' ? tag.trim().toLowerCase().replace(/_/g, '-') : ''
  for (const locale of DATE_LOCALES) if (locale.toLowerCase() === wanted) return ok(locale)
  return fail(dateIssue('unsupported-locale', { value: String(tag) }))
}

/** The locale itself when supported; throws `DateError('unsupported-locale')` otherwise. */
export function assertDateLocale(locale: string): DateLocale {
  const r = resolveDateLocale(locale)
  if (!r.ok) throw new DateError(r.error)
  return r.value
}

export function languageOf(locale: DateLocale): 'ar' | 'en' {
  return locale === 'en-US' ? 'en' : 'ar'
}

function calendarOrThrow(calendar: CalendarId): CalendarId {
  if (calendar !== 'gregory' && calendar !== 'islamic-umalqura') {
    throw new DateError(dateIssue('unsupported-calendar', { value: String(calendar) }))
  }
  return calendar
}

/**
 * The twelve month names of a calendar, month 1 first.
 *
 *   monthNames()                              → ['يناير', 'فبراير', …]            (gregory, ar-EG)
 *   monthNames('islamic-umalqura', 'ar-SA')   → ['محرم', 'صفر', 'ربيع الأول', …]
 *   monthNames('gregory', 'en-US', 'abbreviated') → ['Jan', 'Feb', …]
 */
export function monthNames(calendar: CalendarId = 'gregory', locale: DateLocale = 'ar-EG', width: MonthNameWidth = 'wide'): readonly string[] {
  const lang = languageOf(assertDateLocale(locale))
  if (width !== 'wide' && width !== 'abbreviated' && width !== 'narrow') {
    throw new DateError(dateIssue('invalid-argument', { name: 'width', value: String(width), expected: 'wide | abbreviated | narrow' }))
  }
  // Always a fresh array: the generated tables are shared by every caller and must not be reachable for writing.
  if (calendarOrThrow(calendar) === 'gregory') {
    if (lang === 'ar') return [...GREGORIAN_MONTHS_AR[width]]
    // The corpus has no English narrow names; the first letter is what CLDR uses for English.
    return width === 'narrow' ? GREGORIAN_MONTHS_EN.wide.map((n) => n.charAt(0)) : [...GREGORIAN_MONTHS_EN[width]]
  }
  // Hijri months have no one-letter form in the corpus: narrow falls back to the abbreviated name.
  const table = lang === 'ar' ? HIJRI_MONTHS_AR : HIJRI_MONTHS_EN
  return [...(width === 'wide' ? table.wide : table.abbreviated)]
}

/** One month name. Throws `DateError('invalid-month')` when the month is not 1…12. */
export function monthName(month: number, calendar: CalendarId = 'gregory', locale: DateLocale = 'ar-EG', width: MonthNameWidth = 'wide'): string {
  const name = Number.isInteger(month) ? monthNames(calendar, locale, width)[month - 1] : undefined
  if (name === undefined) throw new DateError(dateIssue('invalid-month', { month: Number.isFinite(month) ? month : null }))
  return name
}

/** Weekday names keyed by weekday id: `weekdayNames('ar-SA').fri === 'الجمعة'`. */
export function weekdayNames(locale: DateLocale = 'ar-EG', width: WeekdayNameWidth = 'wide'): Readonly<Record<Weekday, string>> {
  const lang = languageOf(assertDateLocale(locale))
  if (width !== 'wide' && width !== 'short' && width !== 'narrow') {
    throw new DateError(dateIssue('invalid-argument', { name: 'width', value: String(width), expected: 'wide | short | narrow' }))
  }
  const table = lang === 'ar' ? WEEKDAYS_AR : WEEKDAYS_EN
  // A fresh record: the tables are shared by every caller.
  return { ...table[width] }
}

/** Era mark of the calendar's current era: «م» / AD, «هـ» / AH. */
export function eraName(calendar: CalendarId = 'gregory', locale: DateLocale = 'ar-EG'): string {
  return ERAS[calendarOrThrow(calendar)][languageOf(assertDateLocale(locale))]
}
