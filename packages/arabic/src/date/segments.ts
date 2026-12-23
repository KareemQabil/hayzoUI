/**
 * arabic.date.segments — helpers for a segmented date input (three spin-buttons: day, month, year).
 *
 * This file answers questions about the VALUE of the segments: their order in a locale, the range each one may
 * take given the others, and how three numbers become a canonical date. Typing, focus movement between segments
 * and rendering belong to the input engine and the React layer.
 */
import { calendarRange, daysInMonth, fromCalendarDate, maxDayOfCalendar, toCalendarDate, type CalendarId } from './calendar'
import { dateIssue, fail, ok, type DateResult } from './errors'
import { NUMERIC_ORDER_AR } from './generated/calendar-data'
import type { DateFields, IsoDate } from './iso'
import { assertDateLocale, languageOf, type DateLocale } from './names'

export type DateSegment = 'day' | 'month' | 'year'

/** Segment values; `null` is an empty segment. */
export interface DateSegments {
  year: number | null
  month: number | null
  day: number | null
}

const ORDER_EN: readonly DateSegment[] = ['month', 'day', 'year']

/**
 * The logical (reading and tab) order of the segments: day, month, year for ar-EG and ar-SA (from the CLDR
 * numeric pattern); month, day, year for en-US. Lay the segments out in this order inside an element with the
 * interface direction and they appear day-first on the right in RTL.
 */
export function dateSegmentOrder(locale: DateLocale = 'ar-EG'): readonly DateSegment[] {
  return languageOf(assertDateLocale(locale)) === 'ar' ? NUMERIC_ORDER_AR : ORDER_EN
}

/**
 * The smallest and largest value a segment may take, given what the other segments hold.
 *
 *   dateSegmentLimits('day', { year: 2024, month: 2 })                        → { min: 1, max: 29 }
 *   dateSegmentLimits('day', { year: 1447, month: 2 }, 'islamic-umalqura')    → { min: 1, max: 29 }  (Safar 1447)
 *   dateSegmentLimits('day', {})                                              → { min: 1, max: 31 }
 *   dateSegmentLimits('year', {}, 'islamic-umalqura')                         → { min: 1300, max: 1600 }
 *
 * With the month known but not the year, the day limit is the longest that month ever is (February: 29;
 * any Hijri month: 30). Limits never shrink below what some completion of the empty segments could make valid.
 */
export function dateSegmentLimits(
  segment: DateSegment,
  known: { year?: number | null; month?: number | null } = {},
  calendar: CalendarId = 'gregory',
): { min: number; max: number } {
  const range = calendarRange(calendar)
  if (segment === 'year') return { min: range.firstYear, max: range.lastYear }
  if (segment === 'month') return { min: 1, max: 12 }
  const widest = maxDayOfCalendar(calendar)
  const month = known.month ?? null
  const year = known.year ?? null
  if (month === null || !Number.isInteger(month) || month < 1 || month > 12) return { min: 1, max: widest }
  if (year !== null) {
    const exact = daysInMonth(calendar, year, month)
    if (exact !== null) return { min: 1, max: exact }
  }
  // Year unknown (or outside the calendar's data): the longest this month can be. 2024 is a leap year.
  return { min: 1, max: calendar === 'gregory' ? (daysInMonth('gregory', 2024, month) ?? widest) : widest }
}

/**
 * The canonical date of three segments.
 *   - all empty        → `{ ok: true, value: null }`
 *   - some empty       → `incomplete`, with the missing segments named in `details.missing`
 *   - not a real date  → `invalid-month` / `invalid-day` / `day-out-of-month` / `out-of-range`
 * Nothing is adjusted: 30 Safar in a 29-day Safar is an error, not 1 Rabiʻ I.
 */
export function dateFromSegments(segments: DateSegments, calendar: CalendarId = 'gregory'): DateResult<IsoDate | null> {
  const missing = (['day', 'month', 'year'] as const).filter((s) => segments[s] === null || segments[s] === undefined)
  if (missing.length === 3) return ok(null)
  if (missing.length > 0) return fail(dateIssue('incomplete', { missing: missing.join(', ') }))
  return fromCalendarDate({ calendar, year: segments.year as number, month: segments.month as number, day: segments.day as number })
}

/** The segments that show a date in a calendar. `null` gives three empty segments. */
export function dateToSegments(iso: string | null, calendar: CalendarId = 'gregory'): DateResult<DateSegments> {
  if (iso === null) return ok({ year: null, month: null, day: null })
  const d = toCalendarDate(iso, calendar)
  if (!d.ok) return d
  const f: DateFields = d.value
  return ok({ year: f.year, month: f.month, day: f.day })
}
