/**
 * arabic.date.calendar — the calendar as a VIEW of the canonical date.
 *
 * The stored value is always an `IsoDate`. A calendar turns it into year / month / day fields and back, and
 * defines what "a month later" means. Two calendars are supported: `gregory` and `islamic-umalqura`.
 */
import { DateError, dateIssue, fail, ok, type DateResult } from './errors'
import { fromHijri, hijriMonthLength, hijriYearLength, toHijri, UMALQURA_RANGE } from './hijri'
import {
  daysInGregorianMonth,
  isLeapYear,
  isoParts,
  MAX_ISO_DATE,
  MIN_ISO_DATE,
  tryIsoDate,
  type DateFields,
  type IsoDate,
} from './iso'

export type CalendarId = 'gregory' | 'islamic-umalqura'

export const CALENDARS: readonly CalendarId[] = ['gregory', 'islamic-umalqura']

export interface CalendarDate extends DateFields {
  calendar: CalendarId
}

export interface CalendarRange {
  calendar: CalendarId
  /** First and last representable dates (inclusive). */
  min: IsoDate
  max: IsoDate
  /** First and last year of the calendar's own count (inclusive). */
  firstYear: number
  lastYear: number
}

const RANGES: Record<CalendarId, CalendarRange> = {
  gregory: { calendar: 'gregory', min: MIN_ISO_DATE, max: MAX_ISO_DATE, firstYear: 1, lastYear: 9999 },
  'islamic-umalqura': {
    calendar: 'islamic-umalqura',
    min: UMALQURA_RANGE.from,
    max: UMALQURA_RANGE.to,
    firstYear: UMALQURA_RANGE.firstYear,
    lastYear: UMALQURA_RANGE.lastYear,
  },
}

/** True for the two supported calendar ids. */
export function isCalendarId(value: unknown): value is CalendarId {
  return value === 'gregory' || value === 'islamic-umalqura'
}

function checked(calendar: CalendarId): CalendarId {
  if (!isCalendarId(calendar)) throw new DateError(dateIssue('unsupported-calendar', { value: String(calendar) }))
  return calendar
}

/** The dates and years a calendar can express here. Gregorian: 0001–9999. Umm al-Qura: the table, 1300–1600 AH. */
export function calendarRange(calendar: CalendarId = 'gregory'): CalendarRange {
  // A copy: the table is shared with `addMonths` and every other caller.
  return { ...RANGES[checked(calendar)] }
}

/** Year, month and day of a date in the given calendar. `out-of-range` when the calendar has no data for it. */
export function toCalendarDate(iso: string, calendar: CalendarId = 'gregory'): DateResult<CalendarDate> {
  if (checked(calendar) === 'gregory') return ok({ calendar: 'gregory', ...isoParts(iso) })
  return toHijri(iso)
}

/** The canonical date of calendar fields. Typed errors for a month, day or year that does not exist. */
export function fromCalendarDate(date: { calendar?: CalendarId; year: number; month: number; day: number }): DateResult<IsoDate> {
  const calendar = checked(date.calendar ?? 'gregory')
  return calendar === 'gregory' ? tryIsoDate(date.year, date.month, date.day) : fromHijri(date.year, date.month, date.day)
}

/** Days in a month of a calendar; `null` when the month is not 1…12 or the calendar has no data for that year. */
export function daysInMonth(calendar: CalendarId, year: number, month: number): number | null {
  if (checked(calendar) === 'gregory') {
    if (!Number.isInteger(year) || year < 1 || year > 9999) return null
    return daysInGregorianMonth(year, month) || null
  }
  return hijriMonthLength(year, month)
}

/** Days in a year of a calendar; `null` when the calendar has no data for that year. */
export function daysInYear(calendar: CalendarId, year: number): number | null {
  if (checked(calendar) === 'gregory') {
    if (!Number.isInteger(year) || year < 1 || year > 9999) return null
    return isLeapYear(year) ? 366 : 365
  }
  return hijriYearLength(year)
}

/** The largest day number any month of the calendar can have (31 or 30). */
export function maxDayOfCalendar(calendar: CalendarId): number {
  return checked(calendar) === 'gregory' ? 31 : 30
}

/**
 * What to do when the target month is shorter than the day being carried (31 January + 1 month):
 *
 *   'clamp'     last day of the target month (28 or 29 February). The default.
 *   'overflow'  spill the extra days into the following month (3 or 2 March), as JS `Date` does.
 *   'reject'    fail with `day-out-of-month`.
 */
export type EndOfMonthPolicy = 'clamp' | 'overflow' | 'reject'

export interface AddMonthsOptions {
  /** The calendar whose months are counted. Default `gregory`. */
  calendar?: CalendarId
  /** Default `clamp`. */
  endOfMonth?: EndOfMonthPolicy
}

function shift(iso: string, months: number, options: AddMonthsOptions): DateResult<IsoDate> {
  if (!Number.isInteger(months)) {
    throw new DateError(dateIssue('invalid-argument', { name: 'months', value: String(months), expected: 'an integer' }))
  }
  const calendar = checked(options.calendar ?? 'gregory')
  const policy = options.endOfMonth ?? 'clamp'
  if (policy !== 'clamp' && policy !== 'overflow' && policy !== 'reject') {
    throw new DateError(dateIssue('invalid-argument', { name: 'endOfMonth', value: String(policy), expected: 'clamp | overflow | reject' }))
  }
  const from = toCalendarDate(iso, calendar)
  if (!from.ok) return from
  const index = from.value.year * 12 + (from.value.month - 1) + months
  const year = Math.floor(index / 12)
  const month = index - year * 12 + 1
  const range = RANGES[calendar]
  const max = daysInMonth(calendar, year, month)
  if (max === null) {
    return fail(dateIssue('out-of-range', { calendar, min: range.min, max: range.max, year, month }))
  }
  const day = from.value.day
  if (day <= max) return fromCalendarDate({ calendar, year, month, day })
  if (policy === 'reject') return fail(dateIssue('day-out-of-month', { year, month, day, max }))
  if (policy === 'clamp') return fromCalendarDate({ calendar, year, month, day: max })
  // overflow: the days past the end of the target month land in the month after it.
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
  return fromCalendarDate({ calendar, year: next.year, month: next.month, day: day - max })
}

/**
 * The same day `months` months later (earlier when negative), counted in `options.calendar`.
 * Never throws for data reasons: `out-of-range` and (with `endOfMonth: 'reject'`) `day-out-of-month` come back
 * as a result.
 */
export function tryAddMonths(iso: string, months: number, options: AddMonthsOptions = {}): DateResult<IsoDate> {
  return shift(iso, months, options)
}

/**
 * The same day `months` months later. End-of-month policy is explicit and defaults to `clamp`:
 *
 *   addMonths('2026-01-31', 1)                             → '2026-02-28'
 *   addMonths('2026-01-31', 1, { endOfMonth: 'overflow' }) → '2026-03-03'
 *   addMonths('2026-01-31', 1, { endOfMonth: 'reject' })   → throws DateError 'day-out-of-month'
 *   addMonths('2026-02-18', 1, { calendar: 'islamic-umalqura' })  // 1 Ramadan 1447 → 1 Shawwal 1447
 *
 * Throws `DateError` (`out-of-range`, `day-out-of-month`); use `tryAddMonths` to get a result instead.
 */
export function addMonths(iso: string, months: number, options: AddMonthsOptions = {}): IsoDate {
  const r = shift(iso, months, options)
  if (!r.ok) throw new DateError(r.error)
  return r.value
}

/** `tryAddMonths(iso, years × 12, options)`: 29 February + 1 year follows the same end-of-month policy. */
export function tryAddYears(iso: string, years: number, options: AddMonthsOptions = {}): DateResult<IsoDate> {
  if (!Number.isInteger(years)) {
    throw new DateError(dateIssue('invalid-argument', { name: 'years', value: String(years), expected: 'an integer' }))
  }
  return shift(iso, years * 12, options)
}

/** The same month and day `years` years later, in `options.calendar`. Throws like `addMonths`. */
export function addYears(iso: string, years: number, options: AddMonthsOptions = {}): IsoDate {
  const r = tryAddYears(iso, years, options)
  if (!r.ok) throw new DateError(r.error)
  return r.value
}

/** First day of the calendar month that holds `iso`. */
export function startOfMonth(iso: string, calendar: CalendarId = 'gregory'): DateResult<IsoDate> {
  const d = toCalendarDate(iso, calendar)
  if (!d.ok) return d
  return fromCalendarDate({ calendar, year: d.value.year, month: d.value.month, day: 1 })
}

/** Last day of the calendar month that holds `iso`. */
export function endOfMonth(iso: string, calendar: CalendarId = 'gregory'): DateResult<IsoDate> {
  const d = toCalendarDate(iso, calendar)
  if (!d.ok) return d
  const max = daysInMonth(calendar, d.value.year, d.value.month) as number
  return fromCalendarDate({ calendar, year: d.value.year, month: d.value.month, day: max })
}
