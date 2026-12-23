/**
 * arabic.date.iso — the calendar date value: a proleptic Gregorian `YYYY-MM-DD` string.
 *
 * It is NOT a JS `Date`: there is no time of day, no time zone and no daylight saving anywhere in this file.
 * Every computation goes through the Julian day number (an integer count of days), so the arithmetic is exact
 * integer arithmetic and the same on every runtime.
 *
 * Range: 0001-01-01 … 9999-12-31 (what four digits can write). Leaving it is an explicit `out-of-range` error.
 */
import { DateError, dateIssue, fail, ok, type DateResult } from './errors'

/**
 * A canonical calendar date: `YYYY-MM-DD`, ASCII digits, proleptic Gregorian, zero-padded.
 *
 * This is what functions RETURN. What they ACCEPT is a plain `string` (a column from a database, a JSON field):
 * it is validated on the way in, and anything that is not a canonical date throws `DateError('invalid-iso')`
 * with the fix. No cast and no wrapper object is needed to call into this module.
 */
export type IsoDate = `${number}-${number}-${number}`

/** Weekday ids as CLDR writes them. Strings on purpose: no "is 0 Sunday or Monday?" question. */
export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat'

/** Sunday-first, so `WEEKDAYS[new Date().getDay()]` is the JS weekday. */
export const WEEKDAYS: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export const MIN_ISO_DATE: IsoDate = '0001-01-01'
export const MAX_ISO_DATE: IsoDate = '9999-12-31'

export interface DateFields {
  year: number
  month: number
  day: number
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const UNIX_EPOCH_JDN = 2440588

// ─────────────────────────────────────────────────────────── integer core (days since 1970-01-01 ↔ civil)

/** Days from 1970-01-01 to the given proleptic Gregorian date. Pure integer arithmetic. */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const mp = month > 2 ? month - 3 : month + 9
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

function civilFromDays(days: number): DateFields {
  const z = days + 719468
  const era = Math.floor(z / 146097)
  const doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp < 10 ? mp + 3 : mp - 9
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day }
}

const MIN_JDN = daysFromCivil(1, 1, 1) + UNIX_EPOCH_JDN
const MAX_JDN = daysFromCivil(9999, 12, 31) + UNIX_EPOCH_JDN

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

/** Days in a Gregorian month; 0 when the month is not 1…12. */
export function daysInGregorianMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return MONTH_DAYS[month - 1] ?? 0
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0')
}

function write(f: DateFields): IsoDate {
  return `${pad(f.year, 4)}-${pad(f.month, 2)}-${pad(f.day, 2)}` as IsoDate
}

function readFields(text: string): DateFields | null {
  const m = ISO_RE.exec(text)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInGregorianMonth(year, month)) return null
  return { year, month, day }
}

function fields(iso: string): DateFields {
  const f = typeof iso === 'string' ? readFields(iso) : null
  if (!f) throw new DateError(dateIssue('invalid-iso', { value: String(iso) }))
  return f
}

function wholeNumber(n: number, name: string): number {
  if (!Number.isInteger(n)) throw new DateError(dateIssue('invalid-argument', { name, value: String(n), expected: 'an integer' }))
  return n
}

// ─────────────────────────────────────────────────────────── parse / validate / build

/** True for a real date written canonically: `2024-02-29` yes; `2025-02-29`, `2026-2-3`, `٢٠٢٦-٠١-٠١` no. */
export function isIsoDate(value: unknown): value is IsoDate {
  return typeof value === 'string' && readFields(value) !== null
}

/**
 * Validates a canonical date string. Use it for stored or transmitted values; for text a person typed use
 * `parseDateText`. Never throws.
 */
export function parseIsoDate(text: string): DateResult<IsoDate> {
  return isIsoDate(text) ? ok(text) : fail(dateIssue('invalid-iso', { value: String(text) }))
}

/** Builds a date from Gregorian year, month, day. Throws `DateError` when the date does not exist. */
export function isoDate(year: number, month: number, day: number): IsoDate {
  const built = tryIsoDate(year, month, day)
  if (!built.ok) throw new DateError(built.error)
  return built.value
}

/** Non-throwing `isoDate`: says which part is wrong. */
export function tryIsoDate(year: number, month: number, day: number): DateResult<IsoDate> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    return fail(dateIssue('out-of-range', { calendar: 'gregory', min: MIN_ISO_DATE, max: MAX_ISO_DATE, year: Number.isFinite(year) ? year : null }))
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) return fail(dateIssue('invalid-month', { month: Number.isFinite(month) ? month : null }))
  if (!Number.isInteger(day) || day < 1 || day > 31) return fail(dateIssue('invalid-day', { day: Number.isFinite(day) ? day : null, max: 31 }))
  const max = daysInGregorianMonth(year, month)
  if (day > max) return fail(dateIssue('day-out-of-month', { year, month, day, max }))
  return ok(write({ year, month, day }))
}

/** Gregorian year, month (1–12) and day of a date. */
export function isoParts(iso: string): DateFields {
  return fields(iso)
}

// ─────────────────────────────────────────────────────────── Julian day number

/** Julian day number of a date (the integer day count astronomers use; 1970-01-01 is 2440588). */
export function toJulianDay(iso: string): number {
  const f = fields(iso)
  return daysFromCivil(f.year, f.month, f.day) + UNIX_EPOCH_JDN
}

/** The date of a Julian day number. Throws `out-of-range` outside 0001-01-01 … 9999-12-31. */
export function fromJulianDay(jdn: number): IsoDate {
  const r = tryFromJulianDay(jdn)
  if (!r.ok) throw new DateError(r.error)
  return r.value
}

export function tryFromJulianDay(jdn: number): DateResult<IsoDate> {
  if (!Number.isInteger(jdn) || jdn < MIN_JDN || jdn > MAX_JDN) {
    return fail(dateIssue('out-of-range', { calendar: 'gregory', min: MIN_ISO_DATE, max: MAX_ISO_DATE }))
  }
  return ok(write(civilFromDays(jdn - UNIX_EPOCH_JDN)))
}

// ─────────────────────────────────────────────────────────── comparison

/** -1 when a is earlier, 1 when later, 0 when the same day. */
export function compareDates(a: string, b: string): -1 | 0 | 1 {
  fields(a)
  fields(b)
  // Canonical zero-padded strings sort like the dates they name.
  return a < b ? -1 : a > b ? 1 : 0
}

export function isBefore(a: string, b: string): boolean {
  return compareDates(a, b) < 0
}

export function isAfter(a: string, b: string): boolean {
  return compareDates(a, b) > 0
}

export function minDate(a: string, b: string): IsoDate {
  return (compareDates(a, b) <= 0 ? a : b) as IsoDate
}

export function maxDate(a: string, b: string): IsoDate {
  return (compareDates(a, b) >= 0 ? a : b) as IsoDate
}

/** The date itself when inside [min, max], else the nearer bound. A `null` bound is open. */
export function clampDate(iso: string, min: string | null = null, max: string | null = null): IsoDate {
  fields(iso)
  if (min !== null && compareDates(iso, min) < 0) return min as IsoDate
  if (max !== null && compareDates(iso, max) > 0) return max as IsoDate
  return iso as IsoDate
}

// ─────────────────────────────────────────────────────────── day arithmetic

/** The date `days` days later (earlier when negative). Throws `out-of-range` past year 9999 or before year 1. */
export function addDays(iso: string, days: number): IsoDate {
  return fromJulianDay(toJulianDay(iso) + wholeNumber(days, 'days'))
}

/** Non-throwing `addDays`. */
export function tryAddDays(iso: string, days: number): DateResult<IsoDate> {
  return tryFromJulianDay(toJulianDay(iso) + wholeNumber(days, 'days'))
}

/** Whole days from `from` to `to`: positive when `to` is later. `daysBetween(a, addDays(a, n)) === n`. */
export function daysBetween(from: string, to: string): number {
  return toJulianDay(to) - toJulianDay(from)
}

// ─────────────────────────────────────────────────────────── weekdays

/** The weekday of a date. The same day everywhere: a calendar date has no time zone. */
export function weekday(iso: string): Weekday {
  return WEEKDAYS[(toJulianDay(iso) + 1) % 7] as Weekday
}

/** Position of a weekday in a week that starts on `firstDay`: 0 … 6. */
export function weekdayOffset(day: Weekday, firstDay: Weekday): number {
  const a = WEEKDAYS.indexOf(day)
  const b = WEEKDAYS.indexOf(firstDay)
  if (a < 0 || b < 0) {
    throw new DateError(dateIssue('invalid-argument', { name: 'weekday', value: String(a < 0 ? day : firstDay), expected: WEEKDAYS.join(' | ') }))
  }
  return (a - b + 7) % 7
}

/** The seven weekday ids in the order a week that starts on `firstDay` shows them. */
export function weekdayOrder(firstDay: Weekday): Weekday[] {
  const start = weekdayOffset(firstDay, 'sun')
  return WEEKDAYS.map((_, i) => WEEKDAYS[(start + i) % 7] as Weekday)
}

/** First day of the week that holds `iso`, for a week starting on `firstDay`. */
export function startOfWeek(iso: string, firstDay: Weekday): IsoDate {
  return addDays(iso, -weekdayOffset(weekday(iso), firstDay))
}

/** Last day of the week that holds `iso`, for a week starting on `firstDay`. */
export function endOfWeek(iso: string, firstDay: Weekday): IsoDate {
  return addDays(iso, 6 - weekdayOffset(weekday(iso), firstDay))
}

// ─────────────────────────────────────────────────────────── bridge from JS Date (explicit zone, no clock)

/**
 * The calendar date a JS `Date` shows, read either in the machine's local zone or in UTC. This is the only
 * place a `Date` is accepted, and the caller supplies it: this module never reads the clock.
 *
 *   isoFromJsDate(new Date())          // "today" for the person at this machine
 *   isoFromJsDate(new Date(), 'utc')   // the UTC calendar day of the same instant (can be a different day)
 */
export function isoFromJsDate(date: Date, zone: 'local' | 'utc' = 'local'): IsoDate {
  const time = date.getTime()
  if (time !== time) throw new DateError(dateIssue('invalid-argument', { name: 'date', value: 'Invalid Date', expected: 'a valid Date' }))
  return zone === 'utc'
    ? isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
    : isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}
