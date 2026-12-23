/**
 * arabic.date.hijri — Hijri dates.
 *
 * Umm al-Qura (`islamic-umalqura`) is a table, not a formula: each month is 29 or 30 days because the table
 * says so. The table here is generated from the corpus (ICU's data) and covers 1300–1600 AH
 * (1882-11-12 … 2174-11-25). Outside it this module answers `out-of-range`; it never extrapolates, unlike ICU,
 * which silently switches to arithmetic while still calling the result Umm al-Qura.
 *
 * A separate, labelled arithmetic approximation (`toHijriTabular`) exists for dates the table cannot reach. Its
 * results say `calendar: 'islamic-civil' | 'islamic-tbla'` and `approximate: true`; they are never Umm al-Qura.
 */
import {
  UMALQURA_EPOCH_JDN,
  UMALQURA_FIRST_START_DAY,
  UMALQURA_FIRST_YEAR,
  UMALQURA_GREGORIAN_FROM,
  UMALQURA_GREGORIAN_TO,
  UMALQURA_LAST_YEAR,
  UMALQURA_MONTH_MASKS,
} from '../generated/umalqura'
import { dateIssue, fail, ok, type DateResult } from './errors'
import { MAX_ISO_DATE, toJulianDay, tryFromJulianDay, type IsoDate } from './iso'

export interface HijriDate {
  calendar: 'islamic-umalqura'
  year: number
  /** 1 = Muharram … 12 = Dhu al-Hijjah. */
  month: number
  day: number
}

/** What the Umm al-Qura table covers. Both ends inclusive. */
export const UMALQURA_RANGE = {
  firstYear: UMALQURA_FIRST_YEAR,
  lastYear: UMALQURA_LAST_YEAR,
  from: UMALQURA_GREGORIAN_FROM as IsoDate,
  to: UMALQURA_GREGORIAN_TO as IsoDate,
} as const

const YEARS = UMALQURA_LAST_YEAR - UMALQURA_FIRST_YEAR + 1

/** Month-length mask of a table year (bit 11 = month 1; set = 30 days). */
function maskOf(year: number): number {
  const i = (year - UMALQURA_FIRST_YEAR) * 3
  return Number.parseInt(UMALQURA_MONTH_MASKS.slice(i, i + 3), 16)
}

function lengthFromMask(mask: number, month: number): number {
  return mask & (0x800 >> (month - 1)) ? 30 : 29
}

/** Julian day number of 1 Muharram for each table year, plus one entry past the end. Built once, on first use. */
let yearStarts: number[] | null = null

function starts(): number[] {
  if (yearStarts) return yearStarts
  const out: number[] = []
  let jdn = UMALQURA_EPOCH_JDN + UMALQURA_FIRST_START_DAY
  for (let i = 0; i < YEARS; i++) {
    out.push(jdn)
    const mask = maskOf(UMALQURA_FIRST_YEAR + i)
    for (let m = 1; m <= 12; m++) jdn += lengthFromMask(mask, m)
  }
  out.push(jdn)
  yearStarts = out
  return out
}

function inTable(year: number): boolean {
  return Number.isInteger(year) && year >= UMALQURA_FIRST_YEAR && year <= UMALQURA_LAST_YEAR
}

function outOfRange(extra: Record<string, string | number | null> = {}) {
  return fail(
    dateIssue('out-of-range', {
      calendar: 'islamic-umalqura',
      min: `${UMALQURA_RANGE.firstYear} AH (${UMALQURA_RANGE.from})`,
      max: `${UMALQURA_RANGE.lastYear} AH (${UMALQURA_RANGE.to})`,
      ...extra,
    }),
  )
}

/** Days in an Umm al-Qura month, or `null` when the year is outside the table or the month is not 1…12. */
export function hijriMonthLength(year: number, month: number): number | null {
  if (!inTable(year) || !Number.isInteger(month) || month < 1 || month > 12) return null
  return lengthFromMask(maskOf(year), month)
}

/** Days in an Umm al-Qura year (354 or 355), or `null` outside the table. */
export function hijriYearLength(year: number): number | null {
  if (!inTable(year)) return null
  const s = starts()
  const i = year - UMALQURA_FIRST_YEAR
  return (s[i + 1] as number) - (s[i] as number)
}

/**
 * The Umm al-Qura date of a Gregorian date.
 *
 *   toHijri('2026-11-11') → { ok: true, value: { calendar: 'islamic-umalqura', year: 1448, month: 6, day: 1 } }
 *   toHijri('1850-01-01') → { ok: false, error: { code: 'out-of-range', … } }
 */
export function toHijri(iso: string): DateResult<HijriDate> {
  const jdn = toJulianDay(iso)
  const s = starts()
  if (jdn < (s[0] as number) || jdn >= (s[YEARS] as number)) return outOfRange({ value: iso })
  // Binary search for the last year whose start is ≤ jdn.
  let lo = 0
  let hi = YEARS - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if ((s[mid] as number) <= jdn) lo = mid
    else hi = mid - 1
  }
  const year = UMALQURA_FIRST_YEAR + lo
  const mask = maskOf(year)
  let rest = jdn - (s[lo] as number)
  let month = 1
  for (; month < 12; month++) {
    const len = lengthFromMask(mask, month)
    if (rest < len) break
    rest -= len
  }
  return ok({ calendar: 'islamic-umalqura', year, month, day: rest + 1 })
}

/**
 * The Gregorian date of an Umm al-Qura date. Typed errors: `out-of-range` (year outside the table),
 * `invalid-month`, `invalid-day`, `day-out-of-month` (day 30 of a 29-day month).
 */
export function fromHijri(year: number, month: number, day: number): DateResult<IsoDate> {
  if (!inTable(year)) return outOfRange({ year: Number.isFinite(year) ? year : null })
  if (!Number.isInteger(month) || month < 1 || month > 12) return fail(dateIssue('invalid-month', { month: Number.isFinite(month) ? month : null }))
  if (!Number.isInteger(day) || day < 1 || day > 30) return fail(dateIssue('invalid-day', { day: Number.isFinite(day) ? day : null, max: 30 }))
  const mask = maskOf(year)
  const max = lengthFromMask(mask, month)
  if (day > max) return fail(dateIssue('day-out-of-month', { year, month, day, max }))
  let jdn = starts()[year - UMALQURA_FIRST_YEAR] as number
  for (let m = 1; m < month; m++) jdn += lengthFromMask(mask, m)
  return tryFromJulianDay(jdn + day - 1)
}

// ─────────────────────────────────────────────────────────── labelled arithmetic approximation

/** `civil`: the tabular calendar with the Friday epoch (16 July 622 Julian). `tbla`: the Thursday (astronomical) epoch. */
export type TabularVariant = 'civil' | 'tbla'

export interface TabularHijriDate {
  /** Never `islamic-umalqura`. */
  calendar: 'islamic-civil' | 'islamic-tbla'
  /** Always true: an arithmetic rule, off by a day or two from observed and Umm al-Qura dates on many days. */
  approximate: true
  year: number
  month: number
  day: number
}

const TABULAR_EPOCH: Record<TabularVariant, number> = { civil: 1948440, tbla: 1948439 }

function tabularLeap(year: number): boolean {
  return (14 + 11 * year) % 30 < 11
}

/** Days from the epoch to 1 Muharram of `year` (year ≥ 1). */
function tabularYearStart(year: number): number {
  return 354 * (year - 1) + Math.floor((3 + 11 * year) / 30)
}

function tabularMonthLength(year: number, month: number): number {
  if (month === 12) return tabularLeap(year) ? 30 : 29
  return month % 2 === 1 ? 30 : 29
}

function variantOf(variant: TabularVariant): TabularVariant {
  return variant === 'tbla' ? 'tbla' : 'civil'
}

/**
 * Arithmetic ("tabular") Hijri date of a Gregorian date: 30-year cycle, months alternate 30/29 days. An
 * approximation for dates outside the Umm al-Qura table. The result is labelled and must be shown as an
 * approximation; do not store it and do not call it Umm al-Qura.
 */
export function toHijriTabular(iso: string, variant: TabularVariant = 'civil'): DateResult<TabularHijriDate> {
  const v = variantOf(variant)
  const days = toJulianDay(iso) - TABULAR_EPOCH[v]
  const calendar = v === 'civil' ? 'islamic-civil' : 'islamic-tbla'
  if (days < 0) return fail(dateIssue('out-of-range', { calendar, min: '1 AH', max: MAX_ISO_DATE, value: iso }))
  let year = Math.floor((30 * days + 10646) / 10631)
  while (tabularYearStart(year) > days) year--
  while (tabularYearStart(year + 1) <= days) year++
  let rest = days - tabularYearStart(year)
  let month = 1
  for (; month < 12; month++) {
    const len = tabularMonthLength(year, month)
    if (rest < len) break
    rest -= len
  }
  return ok({ calendar, approximate: true, year, month, day: rest + 1 })
}

/** The Gregorian date of an arithmetic ("tabular") Hijri date. See `toHijriTabular`. */
export function fromHijriTabular(year: number, month: number, day: number, variant: TabularVariant = 'civil'): DateResult<IsoDate> {
  const v = variantOf(variant)
  const calendar = v === 'civil' ? 'islamic-civil' : 'islamic-tbla'
  if (!Number.isInteger(year) || year < 1) return fail(dateIssue('out-of-range', { calendar, min: '1 AH', max: MAX_ISO_DATE, year: Number.isFinite(year) ? year : null }))
  if (!Number.isInteger(month) || month < 1 || month > 12) return fail(dateIssue('invalid-month', { month: Number.isFinite(month) ? month : null }))
  if (!Number.isInteger(day) || day < 1 || day > 30) return fail(dateIssue('invalid-day', { day: Number.isFinite(day) ? day : null, max: 30 }))
  const max = tabularMonthLength(year, month)
  if (day > max) return fail(dateIssue('day-out-of-month', { year, month, day, max }))
  let days = tabularYearStart(year)
  for (let m = 1; m < month; m++) days += tabularMonthLength(year, m)
  const r = tryFromJulianDay(TABULAR_EPOCH[v] + days + day - 1)
  return r.ok ? r : fail(dateIssue('out-of-range', { calendar, min: '1 AH', max: MAX_ISO_DATE, year }))
}
