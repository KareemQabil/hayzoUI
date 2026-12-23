import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  UMALQURA_CONFIDENCE,
  UMALQURA_FIRST_YEAR,
  UMALQURA_LAST_YEAR,
  UMALQURA_MONTH_MASKS,
  UMALQURA_TOTAL_DAYS,
} from '../generated/umalqura'
import { visualOrder } from '../bidi'
import { DATE_FIXTURES, DATE_FIXTURES_CONFIDENCE, type DateFixtureCase } from './generated/date-fixtures'
import {
  addDays,
  addMonths,
  addYears,
  calendarRange,
  clampDate,
  compareDates,
  DateError,
  dateFromSegments,
  dateSegmentLimits,
  dateSegmentOrder,
  dateToSegments,
  daysBetween,
  daysInGregorianMonth,
  daysInMonth,
  daysInYear,
  endOfMonth,
  endOfWeek,
  eraName,
  formatDate,
  formatDateParts,
  fromCalendarDate,
  fromHijri,
  fromHijriTabular,
  fromJulianDay,
  hijriMonthLength,
  hijriYearLength,
  isAfter,
  isBefore,
  isIsoDate,
  isLeapYear,
  isoDate,
  isoFromJsDate,
  isoParts,
  MAX_ISO_DATE,
  maxDate,
  MIN_ISO_DATE,
  minDate,
  monthName,
  monthNames,
  parseDateText,
  parseIsoDate,
  resolveDateLocale,
  startOfMonth,
  startOfWeek,
  toCalendarDate,
  toHijri,
  toHijriTabular,
  toJulianDay,
  tryAddDays,
  tryAddMonths,
  tryFormatDate,
  tryIsoDate,
  UMALQURA_RANGE,
  unwrapDateResult,
  weekday,
  weekdayNames,
  weekdayOffset,
  weekdayOrder,
  WEEKDAYS,
  weekInfo,
  type CalendarId,
  type DateErrorCode,
  type DateLocale,
  type DateNumerals,
  type DateStyle,
  type IsoDate,
  type Weekday,
} from './index'

// ─────────────────────────────────────────────────────────────────────────── helpers

/** Seeded PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (rnd: () => number, min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1))

/** The naive model: a JS Date at UTC midnight. Only used inside tests. */
function utc(iso: IsoDate): Date {
  const { year, month, day } = isoParts(iso)
  const d = new Date(Date.UTC(2000, month - 1, day))
  d.setUTCFullYear(year)
  return d
}
function fromUtc(d: Date): IsoDate {
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}` as IsoDate
}
const MS_DAY = 86400000

const JDN_MIN = toJulianDay(MIN_ISO_DATE)
const JDN_MAX = toJulianDay(MAX_ISO_DATE)
const UQ_FROM = toJulianDay(UMALQURA_RANGE.from)
const UQ_TO = toJulianDay(UMALQURA_RANGE.to)

function thrownCode(fn: () => unknown): DateErrorCode | 'no-throw' | 'other-error' {
  try {
    fn()
  } catch (e) {
    return e instanceof DateError ? e.code : 'other-error'
  }
  return 'no-throw'
}

function intlCalendarSupported(calendar: string): boolean {
  return new Intl.DateTimeFormat(`en-u-ca-${calendar}`).resolvedOptions().calendar === calendar
}
function intlFields(formatter: Intl.DateTimeFormat, iso: IsoDate): { year: number; month: number; day: number } {
  const out = { year: 0, month: 0, day: 0 }
  for (const p of formatter.formatToParts(utc(iso))) {
    if (p.type === 'year' || p.type === 'month' || p.type === 'day') out[p.type] = Number(p.value)
  }
  return out
}
const numericIn = (calendar: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' })

const RLI = '\u2067'
const LRI = '\u2066'
const PDI = '\u2069'
const RLM = '\u200f'
const LRM = '\u200e'

const fixtures = (operation: string): DateFixtureCase[] => DATE_FIXTURES.filter((c) => c.input.operation === operation)

// ─────────────────────────────────────────────────────────────────────────── smallest usage

describe('README', () => {
  test('DT-01 the smallest usage from the README works with zero configuration', () => {
    // import { formatDate } from '@hayzo/arabic/date'
    expect(formatDate('2026-11-11')).toBe(`${RLI}11 نوفمبر 2026${PDI}`)
  })

  test('DT-02 the three-line tour from the README gives the documented results', () => {
    expect(toHijri('2026-11-11')).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year: 1448, month: 6, day: 1 } })
    const typed = parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' })
    expect(typed.ok && typed.value?.iso).toBe('2026-04-03')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(weekInfo('SA')).toMatchObject({ supported: true, firstDay: 'sun', weekend: ['fri', 'sat'] })
  })
})

// ─────────────────────────────────────────────────────────────────────────── ISO core

describe('IsoDate', () => {
  test('DT-03 isIsoDate accepts real canonical dates only', () => {
    for (const good of ['2026-11-11', '2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31', '1600-02-29']) expect(isIsoDate(good), good).toBe(true)
    const bad: unknown[] = [
      '2025-02-29', // not a leap year
      '2100-02-29', // century, not a leap year
      '2026-02-30',
      '2026-04-31',
      '2026-13-01',
      '2026-00-10',
      '2026-11-00',
      '0000-01-01', // year 0 is outside the supported range
      '2026-2-3', // not zero-padded
      '26-02-03',
      '2026/02/03',
      '٢٠٢٦-٠٢-٠٣', // Arabic-Indic digits are input, not canonical storage
      '۲۰۲۶-۰۲-۰۳', // Extended Arabic-Indic
      '2026-02-03T00:00:00Z',
      ' 2026-02-03',
      '2026-02-03\n',
      '',
      null,
      undefined,
      20260203,
      new Date(0),
    ]
    for (const b of bad) expect(isIsoDate(b), String(b)).toBe(false)
  })

  test('DT-04 parseIsoDate returns a typed invalid-iso issue with a message and a fix in Arabic and English', () => {
    expect(parseIsoDate('2024-02-29')).toEqual({ ok: true, value: '2024-02-29' })
    const r = parseIsoDate('2025-02-29')
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.error.code).toBe('invalid-iso')
    expect(r.error.message.en).toContain('2025-02-29')
    expect(r.error.message.ar).toContain('2025-02-29')
    expect(r.error.fix.en.length).toBeGreaterThan(10)
    expect(r.error.fix.ar).toMatch(/[\u0600-\u06ff]/)
  })

  test('DT-05 Julian day numbers match published anchors', () => {
    expect(toJulianDay('1970-01-01')).toBe(2440588)
    expect(toJulianDay('2000-01-01')).toBe(2451545)
    expect(toJulianDay('0001-01-01')).toBe(1721426)
    expect(toJulianDay('9999-12-31')).toBe(5373484)
    expect(toJulianDay('1858-11-17')).toBe(2400001) // Modified Julian Date 0 + 0.5
    expect(fromJulianDay(2440588)).toBe('1970-01-01')
    expect(fromJulianDay(2451545)).toBe('2000-01-01')
  })

  test('DT-06 leap years follow the Gregorian rule (4, not 100, but 400)', () => {
    expect([2024, 2000, 1600, 2400, 4].map(isLeapYear)).toEqual([true, true, true, true, true])
    expect([2025, 1900, 2100, 2200, 1].map(isLeapYear)).toEqual([false, false, false, false, false])
    expect(daysInGregorianMonth(2024, 2)).toBe(29)
    expect(daysInGregorianMonth(2025, 2)).toBe(28)
    expect(daysInGregorianMonth(2100, 2)).toBe(28)
    expect(daysInGregorianMonth(2000, 2)).toBe(29)
    expect([1, 3, 5, 7, 8, 10, 12].map((m) => daysInGregorianMonth(2026, m))).toEqual([31, 31, 31, 31, 31, 31, 31])
    expect([4, 6, 9, 11].map((m) => daysInGregorianMonth(2026, m))).toEqual([30, 30, 30, 30])
    expect(daysInGregorianMonth(2026, 0)).toBe(0)
    expect(daysInGregorianMonth(2026, 13)).toBe(0)
  })

  test('DT-07 weekday of known dates', () => {
    expect(weekday('1970-01-01')).toBe('thu')
    expect(weekday('2000-01-01')).toBe('sat')
    expect(weekday('2024-02-29')).toBe('thu')
    expect(weekday('2026-11-11')).toBe('wed')
    expect(weekday('2026-12-23')).toBe('wed')
    expect(weekday('2026-12-25')).toBe('fri')
    expect(weekday('0001-01-01')).toBe('mon')
  })

  test('DT-08 addDays crosses month, year and leap-day boundaries; daysBetween is its inverse', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01')
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01')
    expect(addDays('2026-11-11', 0)).toBe('2026-11-11')
    expect(addDays('2026-11-11', 365)).toBe('2027-11-11')
    expect(addDays('2023-11-11', 366)).toBe('2024-11-11')
    expect(daysBetween('2026-11-11', '2026-11-11')).toBe(0)
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365)
    expect(daysBetween('2024-01-01', '2025-01-01')).toBe(366)
    expect(daysBetween('2027-01-01', '2026-01-01')).toBe(-365)
  })

  test('DT-09 leaving 0001-01-01 … 9999-12-31 is an explicit out-of-range, never a wrapped date', () => {
    expect(thrownCode(() => addDays('9999-12-31', 1))).toBe('out-of-range')
    expect(thrownCode(() => addDays('0001-01-01', -1))).toBe('out-of-range')
    const r = tryAddDays('9999-12-31', 1)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error.code).toBe('out-of-range')
    expect(tryAddDays('9999-12-30', 1)).toEqual({ ok: true, value: '9999-12-31' })
    expect(thrownCode(() => fromJulianDay(JDN_MAX + 1))).toBe('out-of-range')
    expect(thrownCode(() => fromJulianDay(1.5))).toBe('out-of-range')
  })

  test('DT-10 programming mistakes throw DateError with a code and a fix', () => {
    expect(thrownCode(() => addDays('2026-11-11', 1.5))).toBe('invalid-argument')
    expect(thrownCode(() => addDays('2026-11-11', Number.NaN))).toBe('invalid-argument')
    expect(thrownCode(() => addDays('2026-02-30' as IsoDate, 1))).toBe('invalid-iso')
    expect(thrownCode(() => weekday('٢٠٢٦-٠١-٠١' as unknown as IsoDate))).toBe('invalid-iso')
    expect(thrownCode(() => compareDates('2026-11-11', 'nope' as unknown as IsoDate))).toBe('invalid-iso')
    expect(thrownCode(() => isoDate(2026, 2, 30))).toBe('day-out-of-month')
    try {
      isoDate(2026, 13, 1)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(DateError)
      const err = e as DateError
      expect(err.code).toBe('invalid-month')
      expect(err.fix.en).toContain('1 to 12')
      expect(err.fix.ar).toContain('12')
      expect(err.message).toContain('[invalid-month]')
    }
  })

  test('DT-11 isoDate / tryIsoDate / isoParts build and split a date', () => {
    expect(isoDate(2026, 3, 9)).toBe('2026-03-09')
    expect(isoDate(33, 4, 3)).toBe('0033-04-03')
    expect(isoParts('2026-03-09')).toEqual({ year: 2026, month: 3, day: 9 })
    expect(tryIsoDate(2026, 4, 31)).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { max: 30 } } })
    expect(tryIsoDate(2026, 4, 32)).toMatchObject({ ok: false, error: { code: 'invalid-day' } })
    expect(tryIsoDate(0, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(tryIsoDate(10000, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(tryIsoDate(2026.5, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
  })

  test('DT-12 comparison, min, max and clamp', () => {
    expect(compareDates('2026-11-11', '2026-11-12')).toBe(-1)
    expect(compareDates('2026-11-12', '2026-11-11')).toBe(1)
    expect(compareDates('2026-11-11', '2026-11-11')).toBe(0)
    expect(compareDates('0999-12-31', '1000-01-01')).toBe(-1)
    expect(isBefore('2025-12-31', '2026-01-01')).toBe(true)
    expect(isAfter('2025-12-31', '2026-01-01')).toBe(false)
    expect(minDate('2026-01-02', '2026-01-01')).toBe('2026-01-01')
    expect(maxDate('2026-01-02', '2026-01-01')).toBe('2026-01-02')
    expect(clampDate('2026-05-05', '2026-06-01', '2026-06-30')).toBe('2026-06-01')
    expect(clampDate('2026-07-05', '2026-06-01', '2026-06-30')).toBe('2026-06-30')
    expect(clampDate('2026-06-15', '2026-06-01', '2026-06-30')).toBe('2026-06-15')
    expect(clampDate('2026-06-15', null, null)).toBe('2026-06-15')
    expect(clampDate('2026-06-15')).toBe('2026-06-15')
  })

  test('DT-13 week helpers: order, offset, start and end for any first day', () => {
    expect(WEEKDAYS).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
    expect(weekdayOrder('sat')).toEqual(['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'])
    expect(weekdayOrder('sun')).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
    expect(weekdayOrder('mon')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])
    expect(weekdayOffset('fri', 'sat')).toBe(6)
    expect(weekdayOffset('sat', 'sat')).toBe(0)
    expect(weekdayOffset('sun', 'mon')).toBe(6)
    // 2026-11-11 is a Wednesday.
    expect(startOfWeek('2026-11-11', 'sat')).toBe('2026-11-07')
    expect(endOfWeek('2026-11-11', 'sat')).toBe('2026-11-13')
    expect(startOfWeek('2026-11-11', 'sun')).toBe('2026-11-08')
    expect(endOfWeek('2026-11-11', 'sun')).toBe('2026-11-14')
    expect(startOfWeek('2026-11-11', 'wed')).toBe('2026-11-11')
    expect(endOfWeek('2026-11-11', 'thu')).toBe('2026-11-11')
    expect(thrownCode(() => weekdayOffset('funday' as Weekday, 'sat'))).toBe('invalid-argument')
  })

  test('DT-14 isoFromJsDate reads a Date in an explicit zone and never reads the clock', () => {
    expect(isoFromJsDate(new Date(2026, 10, 11, 23, 30))).toBe('2026-11-11')
    expect(isoFromJsDate(new Date(2026, 10, 11, 0, 0), 'local')).toBe('2026-11-11')
    expect(isoFromJsDate(new Date(Date.UTC(2026, 10, 11, 23, 59)), 'utc')).toBe('2026-11-11')
    expect(isoFromJsDate(new Date(Date.UTC(2026, 10, 12, 0, 0)), 'utc')).toBe('2026-11-12')
    expect(thrownCode(() => isoFromJsDate(new Date(Number.NaN)))).toBe('invalid-argument')
  })

  test('DT-15 property, seed 20261223: 3000 random dates agree with a UTC-Date model on weekday, addDays and daysBetween', () => {
    const rnd = mulberry32(20261223)
    for (let i = 0; i < 3000; i++) {
      const jdn = int(rnd, JDN_MIN, JDN_MAX)
      const iso = fromJulianDay(jdn)
      expect(toJulianDay(iso)).toBe(jdn)
      expect(isIsoDate(iso)).toBe(true)
      const model = utc(iso)
      expect(fromUtc(model)).toBe(iso)
      expect(weekday(iso)).toBe(WEEKDAYS[model.getUTCDay()])
      const n = int(rnd, -5000, 5000)
      if (jdn + n < JDN_MIN || jdn + n > JDN_MAX) continue
      const moved = addDays(iso, n)
      expect(moved).toBe(fromUtc(new Date(model.getTime() + n * MS_DAY)))
      expect(daysBetween(iso, moved)).toBe(n)
      expect(daysBetween(moved, iso)).toBe(-n)
      expect(compareDates(iso, moved)).toBe(Math.sign(-n) as -1 | 0 | 1)
    }
  })

  test('DT-16 every day from 0001-01-01 to 0010-12-31 and from 1890-01-01 to 2110-12-31 follows its predecessor by a naive rule', () => {
    const walk = (from: IsoDate, to: IsoDate): number => {
      let prev = isoParts(from)
      let count = 1
      for (let jdn = toJulianDay(from) + 1; jdn <= toJulianDay(to); jdn++) {
        const cur = isoParts(fromJulianDay(jdn))
        const naiveLeap = prev.year % 400 === 0 || (prev.year % 4 === 0 && prev.year % 100 !== 0)
        const naiveLength = [31, naiveLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][prev.month - 1] as number
        const expected =
          prev.day < naiveLength
            ? { year: prev.year, month: prev.month, day: prev.day + 1 }
            : prev.month < 12
              ? { year: prev.year, month: prev.month + 1, day: 1 }
              : { year: prev.year + 1, month: 1, day: 1 }
        expect(cur).toEqual(expected)
        prev = cur
        count++
      }
      return count
    }
    expect(walk('0001-01-01', '0010-12-31')).toBe(3652) // 10 × 365 + leap days of years 4 and 8
    // 221 years with 53 leap days (1892 … 2108 every fourth year, without 1900 and 2100); the UTC model agrees.
    expect(walk('1890-01-01', '2110-12-31')).toBe(221 * 365 + 53)
    expect((utc('2110-12-31').getTime() - utc('1890-01-01').getTime()) / MS_DAY + 1).toBe(221 * 365 + 53)
  })
})

// ─────────────────────────────────────────────────────────────────────────── month arithmetic

describe('months and years', () => {
  test('DT-17 addMonths has an explicit end-of-month policy: clamp (default), overflow, reject', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2026-01-31', 1, { endOfMonth: 'clamp' })).toBe('2026-02-28')
    expect(addMonths('2026-01-31', 1, { endOfMonth: 'overflow' })).toBe('2026-03-03')
    expect(addMonths('2024-01-31', 1, { endOfMonth: 'overflow' })).toBe('2024-03-02')
    expect(addMonths('2026-03-31', 1, { endOfMonth: 'overflow' })).toBe('2026-05-01')
    expect(thrownCode(() => addMonths('2026-01-31', 1, { endOfMonth: 'reject' }))).toBe('day-out-of-month')
    expect(tryAddMonths('2026-01-31', 1, { endOfMonth: 'reject' })).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { max: 28 } } })
    expect(addMonths('2026-01-28', 1, { endOfMonth: 'reject' })).toBe('2026-02-28') // the day exists: nothing to reject
  })

  test('DT-18 addMonths crosses years in both directions and keeps the day when it exists', () => {
    expect(addMonths('2026-11-11', 2)).toBe('2027-01-11')
    expect(addMonths('2026-01-11', -1)).toBe('2025-12-11')
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonths('2026-11-11', 0)).toBe('2026-11-11')
    expect(addMonths('2026-11-11', 14)).toBe('2028-01-11')
    expect(addMonths('2026-11-11', -23)).toBe('2024-12-11')
    expect(thrownCode(() => addMonths('9999-12-01', 1))).toBe('out-of-range')
    expect(thrownCode(() => addMonths('0001-01-31', -1))).toBe('out-of-range')
    expect(thrownCode(() => addMonths('2026-01-01', 0.5))).toBe('invalid-argument')
    expect(thrownCode(() => addMonths('2026-01-01', 1, { endOfMonth: 'snap' as never }))).toBe('invalid-argument')
  })

  test('DT-19 addYears applies the same policy to 29 February', () => {
    expect(addYears('2024-02-29', 1)).toBe('2025-02-28')
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29')
    expect(addYears('2024-02-29', 1, { endOfMonth: 'overflow' })).toBe('2025-03-01')
    expect(thrownCode(() => addYears('2024-02-29', 1, { endOfMonth: 'reject' }))).toBe('day-out-of-month')
    expect(addYears('2026-11-11', -26)).toBe('2000-11-11')
  })

  test('DT-20 months are counted in the view calendar: Hijri months through the Umm al-Qura table', () => {
    // 1 Ramadan 1447 = 2026-02-18 (30 days) → 1 Shawwal 1447 = 2026-03-20.
    expect(addMonths('2026-02-18', 1, { calendar: 'islamic-umalqura' })).toBe('2026-03-20')
    expect(addMonths('2026-03-20', -1, { calendar: 'islamic-umalqura' })).toBe('2026-02-18')
    // 30 Muharram 1447 (2025-07-25) + 1 month: Safar 1447 has 29 days → 29 Safar (2025-08-23).
    expect(unwrapDateResult(fromHijri(1447, 1, 30))).toBe('2025-07-25')
    expect(addMonths('2025-07-25', 1, { calendar: 'islamic-umalqura' })).toBe('2025-08-23')
    expect(addMonths('2025-07-25', 1, { calendar: 'islamic-umalqura', endOfMonth: 'overflow' })).toBe('2025-08-24') // 1 Rabiʻ I
    expect(thrownCode(() => addMonths('2025-07-25', 1, { calendar: 'islamic-umalqura', endOfMonth: 'reject' }))).toBe('day-out-of-month')
    // 12 Hijri months later is the same Hijri day a year on, about eleven days earlier in the Gregorian year.
    expect(addYears('2026-02-18', 1, { calendar: 'islamic-umalqura' })).toBe('2027-02-08')
    // The table ends: an explicit result, never an extrapolated date.
    expect(tryAddMonths(UMALQURA_RANGE.to, 1, { calendar: 'islamic-umalqura' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(tryAddMonths('1850-01-01', 1, { calendar: 'islamic-umalqura' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
  })

  test('DT-21 property, seed 7411: 2000 random month shifts agree with a naive year/month model and are reversible when no day is clamped', () => {
    const rnd = mulberry32(7411)
    for (let i = 0; i < 2000; i++) {
      const year = int(rnd, 1800, 2200)
      const month = int(rnd, 1, 12)
      const day = int(rnd, 1, daysInGregorianMonth(year, month))
      const n = int(rnd, -400, 400)
      const iso = isoDate(year, month, day)
      const total = year * 12 + (month - 1) + n
      const ty = Math.floor(total / 12)
      const tm = (total % 12) + 1
      const naiveLength = new Date(Date.UTC(ty, tm, 0)).getUTCDate()
      const got = addMonths(iso, n)
      expect(got).toBe(isoDate(ty, tm, Math.min(day, naiveLength)))
      if (day <= 28) expect(addMonths(got, -n)).toBe(iso)
      // overflow is what a JS Date does
      const js = new Date(Date.UTC(year, month - 1, day))
      js.setUTCMonth(js.getUTCMonth() + n)
      expect(addMonths(iso, n, { endOfMonth: 'overflow' })).toBe(fromUtc(js))
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── Hijri (Umm al-Qura)

describe('Umm al-Qura', () => {
  test('DT-22 the generated table has the documented shape, range and provenance header', () => {
    expect(UMALQURA_FIRST_YEAR).toBe(1300)
    expect(UMALQURA_LAST_YEAR).toBe(1600)
    expect(UMALQURA_MONTH_MASKS).toMatch(/^[0-9a-f]{903}$/)
    expect(UMALQURA_TOTAL_DAYS).toBe(106665)
    expect(UMALQURA_CONFIDENCE).toBe('verified')
    expect(UMALQURA_RANGE).toEqual({ firstYear: 1300, lastYear: 1600, from: '1882-11-12', to: '2174-11-25' })
    expect(daysBetween(UMALQURA_RANGE.from, UMALQURA_RANGE.to) + 1).toBe(106665)
    for (const file of ['../generated/umalqura.ts', 'generated/calendar-data.ts', 'generated/date-fixtures.ts']) {
      const head = fs.readFileSync(path.join(import.meta.dirname, file), 'utf8').slice(0, 1200)
      expect(head, file).toContain('GENERATED FILE')
      expect(head, file).toContain('Generator: knowledge/compile/calendar.mjs')
      expect(head, file).toContain('Corpus commit: b833d48')
      expect(head, file).toMatch(/confidence: (verified|needs-review)/)
    }
  })

  test('DT-23 known conversions in both directions', () => {
    const cases: [IsoDate, number, number, number][] = [
      ['1882-11-12', 1300, 1, 1],
      ['2174-11-25', 1600, 12, 30],
      ['2026-11-11', 1448, 6, 1],
      ['2026-02-18', 1447, 9, 1], // 1 Ramadan 1447
      ['2026-03-20', 1447, 10, 1], // 1 Shawwal 1447
      ['2025-06-26', 1447, 1, 1],
      ['2026-06-16', 1448, 1, 1],
      ['2000-01-01', 1420, 9, 24],
      ['2024-02-29', 1445, 8, 19],
    ]
    for (const [iso, year, month, day] of cases) {
      expect(toHijri(iso), iso).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year, month, day } })
      expect(fromHijri(year, month, day), iso).toEqual({ ok: true, value: iso })
    }
  })

  test('DT-24 outside the table the answer is an explicit out-of-range with the supported range and a fix', () => {
    for (const iso of ['1882-11-11', '2174-11-26', '0622-07-19', '1850-01-01', '2200-01-01', MIN_ISO_DATE, MAX_ISO_DATE] as IsoDate[]) {
      const r = toHijri(iso)
      expect(r.ok, iso).toBe(false)
      if (r.ok) continue
      expect(r.error.code).toBe('out-of-range')
      expect(r.error.details.calendar).toBe('islamic-umalqura')
      expect(r.error.message.en).toContain('1300 AH')
      expect(r.error.message.en).toContain('1600 AH')
      expect(r.error.fix.en).toContain('toHijriTabular')
      expect(r.error.fix.ar).toContain('أم القرى')
    }
    for (const year of [1299, 1601, 1, 0, -5, 1447.5, Number.NaN]) {
      expect(fromHijri(year, 1, 1), String(year)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
      expect(hijriMonthLength(year, 1)).toBeNull()
      expect(hijriYearLength(year)).toBeNull()
    }
  })

  test('DT-25 fromHijri reports a month or day that does not exist; day 30 exists only where the table says so', () => {
    expect(fromHijri(1447, 13, 1)).toMatchObject({ ok: false, error: { code: 'invalid-month' } })
    expect(fromHijri(1447, 0, 1)).toMatchObject({ ok: false, error: { code: 'invalid-month' } })
    expect(fromHijri(1447, 1, 31)).toMatchObject({ ok: false, error: { code: 'invalid-day', details: { max: 30 } } })
    expect(fromHijri(1447, 1, 0)).toMatchObject({ ok: false, error: { code: 'invalid-day' } })
    expect(hijriMonthLength(1447, 1)).toBe(30)
    expect(hijriMonthLength(1447, 2)).toBe(29)
    expect(fromHijri(1447, 1, 30).ok).toBe(true)
    expect(fromHijri(1447, 2, 30)).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { year: 1447, month: 2, day: 30, max: 29 } } })
    expect(hijriMonthLength(1447, 13)).toBeNull()
    expect(hijriYearLength(1447)).toBe(355)
    expect(hijriYearLength(1446)).toBe(354)
  })

  test('DT-26 round trip over the whole table: iso → hijri → iso is the identity on all 106,665 days, and days follow each other', () => {
    let prev: { year: number; month: number; day: number } | null = null
    let days = 0
    const yearLengths = new Map<number, number>()
    for (let jdn = UQ_FROM; jdn <= UQ_TO; jdn++) {
      const iso = fromJulianDay(jdn)
      const h = toHijri(iso)
      if (!h.ok) throw new Error(`no Hijri date for ${iso}`)
      const back = fromHijri(h.value.year, h.value.month, h.value.day)
      if (!back.ok || back.value !== iso) throw new Error(`round trip failed at ${iso}`)
      const cur = h.value
      if (prev !== null) {
        // Naive successor: next day, else first of next month (after 29 or 30 days), else first of next year.
        const sameMonth = cur.year === prev.year && cur.month === prev.month && cur.day === prev.day + 1
        const nextMonth = cur.day === 1 && (prev.day === 29 || prev.day === 30) && ((cur.year === prev.year && cur.month === prev.month + 1) || (cur.year === prev.year + 1 && cur.month === 1 && prev.month === 12))
        if (!sameMonth && !nextMonth) throw new Error(`broken succession at ${iso}`)
      }
      yearLengths.set(cur.year, (yearLengths.get(cur.year) ?? 0) + 1)
      prev = cur
      days++
    }
    expect(days).toBe(106665)
    expect(yearLengths.size).toBe(301)
    const counts = { 354: 0, 355: 0, other: 0 }
    for (const [year, length] of yearLengths) {
      if (length === 354) counts[354]++
      else if (length === 355) counts[355]++
      else counts.other++
      expect(hijriYearLength(year)).toBe(length)
    }
    expect(counts).toEqual({ 354: 190, 355: 111, other: 0 }) // the corpus totals
  })

  test('DT-27 Hijri year boundaries: the last day of every year is followed by 1 Muharram of the next, for all 300 boundaries', () => {
    for (let year = 1300; year < 1600; year++) {
      const lastLength = hijriMonthLength(year, 12) as number
      const last = unwrapDateResult(fromHijri(year, 12, lastLength))
      const first = unwrapDateResult(fromHijri(year + 1, 1, 1))
      expect(daysBetween(last, first), String(year)).toBe(1)
      expect(toHijri(addDays(last, 1))).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year: year + 1, month: 1, day: 1 } })
      expect(toHijri(addDays(first, -1))).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year, month: 12, day: lastLength } })
      let sum = 0
      for (let m = 1; m <= 12; m++) sum += hijriMonthLength(year, m) as number
      expect(sum).toBe(hijriYearLength(year))
      expect(daysBetween(unwrapDateResult(fromHijri(year, 1, 1)), first)).toBe(sum)
    }
  })

  test('DT-28 the runtime Intl knows islamic-umalqura, islamic-civil and islamic-tbla (precondition of the cross-checks)', () => {
    expect(intlCalendarSupported('islamic-umalqura')).toBe(true)
    expect(intlCalendarSupported('islamic-civil')).toBe(true)
    expect(intlCalendarSupported('islamic-tbla')).toBe(true)
  })

  test('DT-29 cross-check with Intl (en-u-ca-islamic-umalqura): every month start and month end in the table, 7,224 dates', () => {
    if (!intlCalendarSupported('islamic-umalqura')) return // DT-28 fails loudly in that case
    const intl = numericIn('islamic-umalqura')
    let compared = 0
    for (let year = 1300; year <= 1600; year++) {
      for (let month = 1; month <= 12; month++) {
        const length = hijriMonthLength(year, month) as number
        const start = unwrapDateResult(fromHijri(year, month, 1))
        const end = unwrapDateResult(fromHijri(year, month, length))
        const a = intlFields(intl, start)
        const b = intlFields(intl, end)
        if (a.year !== year || a.month !== month || a.day !== 1) throw new Error(`month start ${year}-${month}: Intl says ${JSON.stringify(a)} for ${start}`)
        if (b.year !== year || b.month !== month || b.day !== length) throw new Error(`month end ${year}-${month}: Intl says ${JSON.stringify(b)} for ${end}`)
        compared += 2
      }
    }
    expect(compared).toBe(7224)
  })

  test('DT-30 cross-check with Intl, seed 1448: 2000 random days inside the table convert to the same Hijri date', () => {
    if (!intlCalendarSupported('islamic-umalqura')) return
    const intl = numericIn('islamic-umalqura')
    const rnd = mulberry32(1448)
    for (let i = 0; i < 2000; i++) {
      const iso = fromJulianDay(int(rnd, UQ_FROM, UQ_TO))
      const h = toHijri(iso)
      expect(h.ok && { year: h.value.year, month: h.value.month, day: h.value.day }, iso).toEqual(intlFields(intl, iso))
    }
  })
})

describe('tabular approximation', () => {
  test('DT-31 toHijriTabular is labelled approximate and never calls itself Umm al-Qura', () => {
    const civil = toHijriTabular('2000-01-01')
    expect(civil).toEqual({ ok: true, value: { calendar: 'islamic-civil', approximate: true, year: 1420, month: 9, day: 24 } })
    const tbla = toHijriTabular('2000-01-01', 'tbla')
    expect(tbla).toEqual({ ok: true, value: { calendar: 'islamic-tbla', approximate: true, year: 1420, month: 9, day: 25 } })
    // Works where the table cannot: before 1300 AH and after 1600 AH.
    const early = toHijriTabular('1850-01-01')
    expect(early.ok && early.value.approximate).toBe(true)
    expect(early.ok && early.value.calendar).toBe('islamic-civil')
    const late = toHijriTabular('2300-01-01')
    expect(late.ok && late.value.calendar).not.toBe('islamic-umalqura')
    // The epoch itself, and the day before it.
    expect(toHijriTabular('0622-07-19')).toMatchObject({ ok: true, value: { year: 1, month: 1, day: 1 } })
    expect(toHijriTabular('0622-07-18')).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(toHijriTabular('0622-07-18', 'tbla')).toMatchObject({ ok: true, value: { year: 1, month: 1, day: 1 } })
    expect(fromHijriTabular(1, 1, 1)).toEqual({ ok: true, value: '0622-07-19' })
    expect(fromHijriTabular(0, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(fromHijriTabular(1447, 13, 1)).toMatchObject({ ok: false, error: { code: 'invalid-month' } })
    expect(fromHijriTabular(1447, 2, 30)).toMatchObject({ ok: false, error: { code: 'day-out-of-month' } })
    expect(fromHijriTabular(99999, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
  })

  test('DT-32 property, seed 622: 1500 random dates round-trip through the tabular calendar and match Intl islamic-civil / islamic-tbla', () => {
    const rnd = mulberry32(622)
    const civil = numericIn('islamic-civil')
    const tbla = numericIn('islamic-tbla')
    const check = intlCalendarSupported('islamic-civil') && intlCalendarSupported('islamic-tbla')
    const from = toJulianDay('0700-01-01')
    const to = toJulianDay('2500-12-31')
    for (let i = 0; i < 1500; i++) {
      const iso = fromJulianDay(int(rnd, from, to))
      for (const variant of ['civil', 'tbla'] as const) {
        const h = toHijriTabular(iso, variant)
        if (!h.ok) throw new Error(`no tabular date for ${iso}`)
        expect(fromHijriTabular(h.value.year, h.value.month, h.value.day, variant)).toEqual({ ok: true, value: iso })
        expect(h.value.day).toBeGreaterThanOrEqual(1)
        expect(h.value.day).toBeLessThanOrEqual(30)
        if (check) expect({ year: h.value.year, month: h.value.month, day: h.value.day }, `${iso} ${variant}`).toEqual(intlFields(variant === 'civil' ? civil : tbla, iso))
      }
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── calendar view

describe('calendar view', () => {
  test('DT-33 toCalendarDate / fromCalendarDate are inverse views of the same canonical value', () => {
    expect(toCalendarDate('2026-11-11')).toEqual({ ok: true, value: { calendar: 'gregory', year: 2026, month: 11, day: 11 } })
    expect(toCalendarDate('2026-11-11', 'islamic-umalqura')).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year: 1448, month: 6, day: 1 } })
    expect(fromCalendarDate({ year: 2026, month: 11, day: 11 })).toEqual({ ok: true, value: '2026-11-11' })
    expect(fromCalendarDate({ calendar: 'islamic-umalqura', year: 1448, month: 6, day: 1 })).toEqual({ ok: true, value: '2026-11-11' })
    expect(toCalendarDate('1800-01-01', 'islamic-umalqura')).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(startOfMonth('2026-11-11')).toEqual({ ok: true, value: '2026-11-01' })
    expect(endOfMonth('2024-02-10')).toEqual({ ok: true, value: '2024-02-29' })
    expect(startOfMonth('2026-11-11', 'islamic-umalqura')).toEqual({ ok: true, value: '2026-11-11' })
    expect(endOfMonth('2026-02-18', 'islamic-umalqura')).toEqual({ ok: true, value: '2026-03-19' })
  })

  test('DT-34 month and year lengths and ranges per calendar; an unknown calendar is an explicit error', () => {
    expect(daysInMonth('gregory', 2024, 2)).toBe(29)
    expect(daysInMonth('gregory', 2026, 13)).toBeNull()
    expect(daysInMonth('gregory', 0, 1)).toBeNull()
    expect(daysInMonth('islamic-umalqura', 1447, 9)).toBe(30)
    expect(daysInMonth('islamic-umalqura', 1700, 1)).toBeNull()
    expect(daysInYear('gregory', 2024)).toBe(366)
    expect(daysInYear('gregory', 2026)).toBe(365)
    expect(daysInYear('islamic-umalqura', 1447)).toBe(355)
    expect(daysInYear('islamic-umalqura', 1299)).toBeNull()
    expect(calendarRange('gregory')).toEqual({ calendar: 'gregory', min: '0001-01-01', max: '9999-12-31', firstYear: 1, lastYear: 9999 })
    expect(calendarRange('islamic-umalqura')).toEqual({ calendar: 'islamic-umalqura', min: '1882-11-12', max: '2174-11-25', firstYear: 1300, lastYear: 1600 })
    for (const other of ['islamic', 'islamic-civil', 'coptic', 'persian', '']) {
      expect(thrownCode(() => toCalendarDate('2026-11-11', other as CalendarId)), other).toBe('unsupported-calendar')
      expect(thrownCode(() => daysInMonth(other as CalendarId, 2026, 1)), other).toBe('unsupported-calendar')
      expect(thrownCode(() => formatDate('2026-11-11', { calendar: other as CalendarId })), other).toBe('unsupported-calendar')
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── names and week facts

describe('names', () => {
  test('DT-35 Egypt and Saudi Arabia share the English-derived Gregorian month names; no Levantine names leak in', () => {
    const expected = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
    expect(monthNames()).toEqual(expected)
    expect(monthNames('gregory', 'ar-EG')).toEqual(expected)
    expect(monthNames('gregory', 'ar-SA')).toEqual(expected)
    expect(monthNames('gregory', 'ar-EG', 'abbreviated')).toEqual(expected)
    expect(monthNames('gregory', 'ar-EG', 'narrow')).toEqual(['ي', 'ف', 'م', 'أ', 'و', 'ن', 'ل', 'غ', 'س', 'ك', 'ب', 'د'])
    for (const levantine of ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول']) {
      expect(monthNames('gregory', 'ar-EG')).not.toContain(levantine)
      expect(monthNames('gregory', 'ar-SA')).not.toContain(levantine)
    }
    expect(monthNames('gregory', 'en-US')).toEqual(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])
    expect(monthNames('gregory', 'en-US', 'abbreviated')[8]).toBe('Sep')
    expect(monthNames('gregory', 'en-US', 'narrow')).toEqual(['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'])
    expect(monthName(11)).toBe('نوفمبر')
    expect(monthName(9, 'islamic-umalqura', 'ar-SA')).toBe('رمضان')
    expect(thrownCode(() => monthName(13))).toBe('invalid-month')
    expect(thrownCode(() => monthName(0))).toBe('invalid-month')
  })

  test('DT-36 Hijri month names in Arabic and English, with hamza and madda exactly as CLDR writes them', () => {
    expect(monthNames('islamic-umalqura', 'ar-SA')).toEqual([
      'محرم',
      'صفر',
      'ربيع الأول',
      'ربيع الآخر',
      'جمادى الأولى',
      'جمادى الآخرة',
      'رجب',
      'شعبان',
      'رمضان',
      'شوال',
      'ذو القعدة',
      'ذو الحجة',
    ])
    expect(monthNames('islamic-umalqura', 'ar-EG')).toEqual(monthNames('islamic-umalqura', 'ar-SA'))
    const en = monthNames('islamic-umalqura', 'en-US')
    expect(en[0]).toBe('Muharram')
    expect(en[8]).toBe('Ramadan')
    expect(en[2]).toBe('Rabi\u02bb I') // modifier letter turned comma, not an apostrophe
    expect(monthNames('islamic-umalqura', 'en-US', 'abbreviated')[8]).toBe('Ram.')
    // No tashkeel, no tatweel and no invisible characters in any Arabic name.
    for (const name of [...monthNames('islamic-umalqura', 'ar-SA'), ...monthNames('gregory', 'ar-EG'), ...Object.values(weekdayNames('ar-EG'))]) {
      expect(name).not.toMatch(/[\u064b-\u0652\u0640\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/)
    }
    expect(eraName('islamic-umalqura', 'ar-SA')).toBe('هـ') // heh + tatweel: the tatweel is part of the era mark
    expect(eraName('islamic-umalqura', 'en-US')).toBe('AH')
    expect(eraName('gregory', 'ar-EG')).toBe('م')
    expect(eraName()).toBe('م')
  })

  test('DT-37 weekday names in three widths', () => {
    expect(weekdayNames()).toEqual({ sun: 'الأحد', mon: 'الاثنين', tue: 'الثلاثاء', wed: 'الأربعاء', thu: 'الخميس', fri: 'الجمعة', sat: 'السبت' })
    expect(weekdayNames('ar-SA')).toEqual(weekdayNames('ar-EG'))
    expect(weekdayNames('ar-EG', 'short').mon).toBe('إثنين')
    expect(weekdayNames('ar-EG', 'narrow')).toEqual({ sun: 'ح', mon: 'ن', tue: 'ث', wed: 'ر', thu: 'خ', fri: 'ج', sat: 'س' })
    expect(weekdayNames('en-US').wed).toBe('Wednesday')
    expect(weekdayNames('en-US', 'short').wed).toBe('Wed')
    expect(weekdayNames('en-US', 'narrow').thu).toBe('T')
    expect(thrownCode(() => weekdayNames('ar-EG', 'tiny' as never))).toBe('invalid-argument')
  })

  test('DT-38 any other locale is reported unsupported, never given another region’s names', () => {
    expect(resolveDateLocale('ar-EG')).toEqual({ ok: true, value: 'ar-EG' })
    expect(resolveDateLocale('AR-eg')).toEqual({ ok: true, value: 'ar-EG' })
    expect(resolveDateLocale('ar_SA')).toEqual({ ok: true, value: 'ar-SA' })
    expect(resolveDateLocale('en-us')).toEqual({ ok: true, value: 'en-US' })
    for (const tag of ['ar', 'ar-JO', 'ar-MA', 'ar-AE', 'ar-KW', 'ar-IQ', 'en', 'en-GB', 'fr-FR', 'fa-IR', '', 'ar-EG-u-nu-arab']) {
      const r = resolveDateLocale(tag)
      expect(r.ok, tag).toBe(false)
      expect(!r.ok && r.error.code).toBe('unsupported-locale')
      expect(thrownCode(() => monthNames('gregory', tag as DateLocale)), tag).toBe('unsupported-locale')
      expect(thrownCode(() => weekdayNames(tag as DateLocale)), tag).toBe('unsupported-locale')
      expect(thrownCode(() => formatDate('2026-11-11', { locale: tag as DateLocale })), tag).toBe('unsupported-locale')
      expect(thrownCode(() => dateSegmentOrder(tag as DateLocale)), tag).toBe('unsupported-locale')
    }
  })

  test('DT-39 cross-check with Intl on this runtime: month and weekday names for ar-EG, ar-SA and en-US', () => {
    const month = (locale: string, calendar: string, m: number): string => {
      // A day in the middle of month m: Gregorian directly, Hijri through the table.
      const iso = calendar === 'gregory' ? isoDate(2026, m, 15) : unwrapDateResult(fromHijri(1447, m, 15))
      const parts = new Intl.DateTimeFormat(`${locale}-u-ca-${calendar}-nu-latn`, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(utc(iso))
      return parts.find((p) => p.type === 'month')?.value ?? ''
    }
    for (const locale of ['ar-EG', 'ar-SA', 'en-US'] as const) {
      for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
        expect(monthNames(calendar, locale), `${locale} ${calendar}`).toEqual(Array.from({ length: 12 }, (_, i) => month(locale, calendar, i + 1)))
      }
      const names = weekdayNames(locale)
      for (let d = 0; d < 7; d++) {
        const iso = addDays('2026-11-08', d) // a Sunday
        expect(names[weekday(iso)], `${locale} ${iso}`).toBe(new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(utc(iso)))
      }
    }
  })
})

describe('week', () => {
  test('DT-40 week facts for EG and SA come from the corpus and carry their confidence', () => {
    const eg = weekInfo('EG')
    expect(eg).toEqual({
      supported: true,
      region: 'EG',
      firstDay: 'sat',
      weekend: ['fri', 'sat'],
      minimalDays: 1,
      confidence: 'verified',
      fileConfidence: 'needs-review',
      worldDefaults: ['minDaysInFirstWeek'],
      source: 'regions/EG.json (Unicode CLDR 49.0.0)',
    })
    const sa = weekInfo('SA')
    expect(sa).toMatchObject({ supported: true, region: 'SA', firstDay: 'sun', weekend: ['fri', 'sat'], confidence: 'verified', fileConfidence: 'needs-review' })
    expect(weekInfo('ar-SA')).toEqual(sa)
    expect(weekInfo('ar-EG')).toEqual(eg)
    expect(weekInfo('eg')).toEqual(eg)
    expect(weekInfo('ar_EG')).toEqual(eg)
    expect(weekInfo('ar-Arab-SA-u-nu-latn')).toEqual(sa)
  })

  test('DT-41 any other region is unsupported with a code and a fix — the week start is never guessed', () => {
    for (const region of ['AE', 'KW', 'JO', 'MA', 'US', 'GB', 'ar', 'en-US', 'ar-AE', '', 'EGY', 'constructor', '__proto__']) {
      const r = weekInfo(region)
      expect(r.supported, region).toBe(false)
      if (r.supported) continue
      expect(r.error.code).toBe('unsupported-region')
      expect(r.error.fix.en).toContain('EG and SA')
      expect(r).not.toHaveProperty('firstDay')
    }
    expect(weekInfo('AE')).toMatchObject({ supported: false, region: 'AE' })
    expect(weekInfo('')).toMatchObject({ supported: false, region: null })
  })
})

// ─────────────────────────────────────────────────────────────────────────── formatting

describe('formatDate', () => {
  test('DT-42 the default is Arabic (Egypt), Gregorian, Latin digits, long style, isolated right-to-left', () => {
    const text = formatDate('2026-11-11')
    expect(text.charAt(0)).toBe(RLI)
    expect(text.charAt(text.length - 1)).toBe(PDI)
    expect(text.slice(1, -1)).toBe('11 نوفمبر 2026')
    expect(formatDate('2026-11-11', { isolate: false })).toBe('11 نوفمبر 2026')
    const en = formatDate('2026-11-11', { locale: 'en-US' })
    expect(en).toBe(`${LRI}November 11, 2026${PDI}`)
  })

  test('DT-43 Arabic Gregorian styles are the CLDR patterns, with U+200F before each slash in the numeric ones', () => {
    const f = (style: DateStyle, numerals: DateNumerals = 'latn') => formatDate('2026-03-05', { style, numerals, isolate: false })
    expect(f('full')).toBe('الخميس، 5 مارس 2026')
    expect(f('long')).toBe('5 مارس 2026')
    expect(f('medium')).toBe(`05${RLM}/03${RLM}/2026`)
    expect(f('short')).toBe(`5${RLM}/3${RLM}/2026`)
    expect([...f('short')].map((c) => c.codePointAt(0)?.toString(16))).toEqual(['35', '200f', '2f', '33', '200f', '2f', '32', '30', '32', '36'])
    expect(f('long', 'arab')).toBe('٥ مارس ٢٠٢٦')
    expect(f('short', 'arab')).toBe(`٥${RLM}/٣${RLM}/٢٠٢٦`)
    expect(f('medium', 'arabext')).toBe(`۰۵${RLM}/۰۳${RLM}/۲۰۲۶`)
    expect(formatDate('2026-03-05', { locale: 'ar-SA', isolate: false })).toBe(f('long'))
  })

  test('DT-44 the Hijri view formats the same stored value with Hijri fields and the era mark', () => {
    const f = (style: DateStyle, numerals: DateNumerals = 'latn', locale: DateLocale = 'ar-SA') =>
      formatDate('2026-11-11', { calendar: 'islamic-umalqura', style, numerals, locale, isolate: false })
    expect(f('full')).toBe('الأربعاء، 1 جمادى الآخرة 1448 هـ')
    expect(f('long')).toBe('1 جمادى الآخرة 1448 هـ')
    expect(f('medium')).toBe('1 جمادى الآخرة 1448 هـ')
    expect(f('short')).toBe(`1${RLM}/6${RLM}/1448 هـ`)
    expect(f('long', 'arab')).toBe('١ جمادى الآخرة ١٤٤٨ هـ')
    expect(f('long', 'latn', 'ar-EG')).toBe(f('long'))
    expect(f('full', 'latn', 'en-US')).toBe('Wednesday, Jumada II 1, 1448 AH')
    expect(f('long', 'latn', 'en-US')).toBe('Jumada II 1, 1448 AH')
    expect(f('medium', 'latn', 'en-US')).toBe('Jum. II 1, 1448 AH')
    expect(f('short', 'latn', 'en-US')).toBe('6/1/1448 AH')
  })

  test('DT-45 English styles; short keeps the four-digit year on purpose', () => {
    const f = (style: DateStyle) => formatDate('2026-03-05', { locale: 'en-US', style, isolate: false })
    expect(f('full')).toBe('Thursday, March 5, 2026')
    expect(f('long')).toBe('March 5, 2026')
    expect(f('medium')).toBe('Mar 5, 2026')
    expect(f('short')).toBe('3/5/2026')
  })

  test('DT-46 a Hijri view of a date outside the table is an explicit out-of-range, not an extrapolated date', () => {
    const r = tryFormatDate('1850-01-01', { calendar: 'islamic-umalqura' })
    expect(r).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(thrownCode(() => formatDate('1850-01-01', { calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(thrownCode(() => formatDate('2200-01-01', { calendar: 'islamic-umalqura' }))).toBe('out-of-range')
    expect(tryFormatDate('1850-01-01')).toEqual({ ok: true, value: `${RLI}1 يناير 1850${PDI}` })
    expect(formatDateParts('2200-01-01', { calendar: 'islamic-umalqura' }).ok).toBe(false)
    expect(thrownCode(() => formatDate('2026-11-11', { style: 'tiny' as never }))).toBe('invalid-argument')
    expect(thrownCode(() => formatDate('2026-11-11', { numerals: 'roman' as never }))).toBe('invalid-argument')
    expect(thrownCode(() => formatDate('2026-11-31' as IsoDate))).toBe('invalid-iso')
  })

  test('DT-47 formatDateParts gives typed parts in reading order whose values join to the unisolated text', () => {
    const parts = unwrapDateResult(formatDateParts('2026-11-11', { calendar: 'islamic-umalqura', style: 'full', numerals: 'arab' }))
    expect(parts).toEqual([
      { type: 'weekday', value: 'الأربعاء' },
      { type: 'literal', value: '، ' },
      { type: 'day', value: '١' },
      { type: 'literal', value: ' ' },
      { type: 'month', value: 'جمادى الآخرة' },
      { type: 'literal', value: ' ' },
      { type: 'year', value: '١٤٤٨' },
      { type: 'literal', value: ' ' },
      { type: 'era', value: 'هـ' },
    ])
    expect(parts.map((p) => p.value).join('')).toBe(formatDate('2026-11-11', { calendar: 'islamic-umalqura', style: 'full', numerals: 'arab', isolate: false }))
    const short = unwrapDateResult(formatDateParts('2026-03-05', { style: 'short' }))
    expect(short.map((p) => p.type)).toEqual(['day', 'literal', 'month', 'literal', 'year'])
    expect(short.filter((p) => p.type !== 'literal').map((p) => p.value)).toEqual(['5', '3', '2026'])
  })

  test('DT-48 bidi safety, seed 99: 1200 random outputs are one balanced isolate, hold no other embedding control and never put an ASCII space between two digit groups', () => {
    const rnd = mulberry32(99)
    const locales: DateLocale[] = ['ar-EG', 'ar-SA', 'en-US']
    const calendars: CalendarId[] = ['gregory', 'islamic-umalqura']
    const styles: DateStyle[] = ['full', 'long', 'medium', 'short']
    const numeralsList: DateNumerals[] = ['latn', 'arab', 'arabext']
    const DIGIT = '[0-9\u0660-\u0669\u06f0-\u06f9]'
    const spacedDigits = new RegExp(`${DIGIT} +${DIGIT}`)
    for (let i = 0; i < 1200; i++) {
      const iso = fromJulianDay(int(rnd, UQ_FROM, UQ_TO))
      const locale = locales[int(rnd, 0, 2)] as DateLocale
      const options = { locale, calendar: calendars[int(rnd, 0, 1)], style: styles[int(rnd, 0, 3)], numerals: numeralsList[int(rnd, 0, 2)] }
      const text = formatDate(iso, options)
      expect(text.charAt(0)).toBe(locale === 'en-US' ? LRI : RLI)
      expect(text.charAt(text.length - 1)).toBe(PDI)
      const inner = text.slice(1, -1)
      expect(inner).toBe(formatDate(iso, { ...options, isolate: false }))
      // The one mark that is allowed, and then required: English worded styles with Arabic-Indic digits carry a
      // single U+200E between «day, » and the year, so the two numbers are not drawn in swapped order (DT-78).
      const guarded = locale === 'en-US' && options.numerals === 'arab' && options.style !== 'short'
      expect(inner.split(LRM).length - 1, text).toBe(guarded ? 1 : 0)
      if (guarded) expect(inner).toMatch(/[\u0660-\u0669], \u200e[\u0660-\u0669]/)
      expect(inner.replace(LRM, '')).not.toMatch(/[\u202a-\u202e\u2066-\u2069\u200e\u061c]/)
      expect(inner).not.toMatch(spacedDigits)
      expect(inner.trim()).toBe(inner)
    }
  })

  test('DT-49 cross-check with Intl dateStyle, seed 4849: 400 random dates × ar-EG, ar-SA, en-US × both calendars × latn, arab × four styles', () => {
    if (!intlCalendarSupported('islamic-umalqura')) return
    // The probe pins the runtime to the corpus record first: if this runtime's CLDR formats differently (versions
    // can differ), the test fails here with one clear line instead of somewhere inside the loop.
    const probe = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', dateStyle: 'short' }).format(utc('2026-11-11'))
    expect(probe).toBe(`1${RLM}/6${RLM}/1448 هـ`)
    const rnd = mulberry32(4849)
    const formatters = new Map<string, Intl.DateTimeFormat>()
    let compared = 0
    for (let i = 0; i < 400; i++) {
      const iso = fromJulianDay(int(rnd, UQ_FROM, UQ_TO))
      for (const locale of ['ar-EG', 'ar-SA', 'en-US'] as const) {
        for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
          for (const numerals of ['latn', 'arab'] as const) {
            for (const style of ['full', 'long', 'medium', 'short'] as const) {
              // The one deliberate difference: English Gregorian short keeps four year digits (Intl prints two).
              if (locale === 'en-US' && calendar === 'gregory' && style === 'short') continue
              const key = `${locale}-u-ca-${calendar}-nu-${numerals}|${style}`
              let formatter = formatters.get(key)
              if (!formatter) {
                formatter = new Intl.DateTimeFormat(`${locale}-u-ca-${calendar}-nu-${numerals}`, { timeZone: 'UTC', dateStyle: style })
                formatters.set(key, formatter)
              }
              let want = formatter.format(utc(iso))
              // The second deliberate difference: English worded styles with Arabic-Indic digits. ICU prints
              // «١٢, ٢٠٥٠», which is drawn with the two numbers swapped; ours is the same text with one U+200E
              // before the year (DT-78 proves the drawn order). The expected text is ICU's plus exactly that mark.
              if (locale === 'en-US' && numerals === 'arab' && style !== 'short') {
                const marked = want.replace(/([\u0660-\u0669], )([\u0660-\u0669])/, `$1${LRM}$2`)
                if (marked === want) throw new Error(`${iso} ${locale} ${calendar} ${numerals} ${style}: Intl text has no «day, year» to mark: ${JSON.stringify(want)}`)
                want = marked
              }
              const got = formatDate(iso, { locale, calendar, numerals, style, isolate: false })
              if (got !== want) throw new Error(`${iso} ${locale} ${calendar} ${numerals} ${style}: ${JSON.stringify(got)} ≠ Intl ${JSON.stringify(want)}`)
              compared++
            }
          }
        }
      }
    }
    expect(compared).toBe(400 * (3 * 2 * 2 * 4 - 2))
  })
})

// ─────────────────────────────────────────────────────────────────────────── parsing typed text

const iso = (r: ReturnType<typeof parseDateText>): IsoDate | null | DateErrorCode => (r.ok ? (r.value?.iso ?? null) : r.error.code)

describe('parseDateText', () => {
  test('DT-50 reads Latin, Arabic-Indic and Extended Arabic-Indic digits, also mixed in one date', () => {
    const o = { order: 'dmy' } as const
    expect(iso(parseDateText('3/4/2026', o))).toBe('2026-04-03')
    expect(iso(parseDateText('٣/٤/٢٠٢٦', o))).toBe('2026-04-03')
    expect(iso(parseDateText('۳/۴/۲۰۲۶', o))).toBe('2026-04-03')
    expect(iso(parseDateText('٣/4/۲۰۲۶', o))).toBe('2026-04-03')
    expect(iso(parseDateText('٠٣/٠٤/٢٠٢٦', o))).toBe('2026-04-03')
    expect(iso(parseDateText('٢٠٢٦-٠٤-٠٣'))).toBe('2026-04-03')
  })

  test('DT-51 accepts the separators people type: slash, dash, dot, Arabic comma, spaces, no-break spaces, with spaces around', () => {
    const o = { order: 'dmy' } as const
    for (const text of [
      '3/4/2026',
      '3-4-2026',
      '3.4.2026',
      '3،4،2026',
      '3 4 2026',
      '3\u00a04\u00a02026',
      '3\u202f4\u202f2026',
      '3 / 4 / 2026',
      '3 - 4 - 2026',
      '  3/4/2026  ',
      '3/4-2026',
      '٣ ، ٤ ، ٢٠٢٦',
      '3\t4\t2026',
    ]) {
      expect(iso(parseDateText(text, o)), JSON.stringify(text)).toBe('2026-04-03')
    }
  })

  test('DT-52 without a pinned order, two real readings are an explicit ambiguity with both dates — never a guess', () => {
    const r = parseDateText('03/04/2026')
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.error.code).toBe('ambiguous-order')
    expect(r.error.readings).toEqual([
      { order: 'dmy', calendar: 'gregory', year: 2026, month: 4, day: 3, iso: '2026-04-03' },
      { order: 'mdy', calendar: 'gregory', year: 2026, month: 3, day: 4, iso: '2026-03-04' },
    ])
    expect(r.error.fix.en).toContain('order')
    expect(r.error.fix.ar).toMatch(/[\u0600-\u06ff]/)
    // The value forces the order, or the order does not matter.
    expect(parseDateText('13/04/2026')).toMatchObject({ ok: true, value: { iso: '2026-04-13', order: 'dmy' } })
    expect(parseDateText('04/13/2026')).toMatchObject({ ok: true, value: { iso: '2026-04-13', order: 'mdy' } })
    const same = parseDateText('11/11/2026')
    expect(same.ok && same.value?.iso).toBe('2026-11-11')
    expect(same.ok && same.value?.readings.map((x) => x.order)).toEqual(['dmy', 'mdy'])
  })

  test('DT-53 order is pinned by `order` or by `locale`; a pinned order is never overridden by the value', () => {
    expect(iso(parseDateText('03/04/2026', { order: 'dmy' }))).toBe('2026-04-03')
    expect(iso(parseDateText('03/04/2026', { order: 'mdy' }))).toBe('2026-03-04')
    expect(iso(parseDateText('03/04/2026', { locale: 'ar-EG' }))).toBe('2026-04-03')
    expect(iso(parseDateText('03/04/2026', { locale: 'ar-SA' }))).toBe('2026-04-03')
    expect(iso(parseDateText('03/04/2026', { locale: 'en-US' }))).toBe('2026-03-04')
    expect(iso(parseDateText('03/04/2026', { locale: 'en-US', order: 'dmy' }))).toBe('2026-04-03') // order wins
    // Pinned day-first, typed month-first: an error with a suggestion, not a silent switch.
    const r = parseDateText('04/13/2026', { order: 'dmy' })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.error.code).toBe('invalid-month')
    expect(r.error.details).toMatchObject({ month: 13, order: 'dmy' })
    expect(r.error.suggestions).toEqual([{ order: 'mdy', calendar: 'gregory', year: 2026, month: 4, day: 13, iso: '2026-04-13' }])
    expect(r.error.readings).toEqual([])
  })

  test('DT-54 a four-digit first group is always year-month-day, whatever order is pinned', () => {
    expect(parseDateText('2026/11/12')).toMatchObject({ ok: true, value: { iso: '2026-11-12', order: 'ymd' } })
    expect(parseDateText('2026-03-04', { order: 'dmy' })).toMatchObject({ ok: true, value: { iso: '2026-03-04', order: 'ymd' } })
    expect(parseDateText('2026-03-04', { locale: 'en-US' })).toMatchObject({ ok: true, value: { iso: '2026-03-04', order: 'ymd' } })
    expect(parseDateText('٢٠٢٦/٣/٤')).toMatchObject({ ok: true, value: { iso: '2026-03-04' } })
    expect(iso(parseDateText('2026-13-04'))).toBe('invalid-month')
    expect(iso(parseDateText('2026-02-30'))).toBe('day-out-of-month')
    // Pinned year-first but typed year-last: the day/month order is still unknown.
    expect(iso(parseDateText('03/04/2026', { order: 'ymd' }))).toBe('ambiguous-order')
    expect(iso(parseDateText('13/04/2026', { order: 'ymd' }))).toBe('2026-04-13')
  })

  test('DT-55 two-digit years are an error unless a pivot is given; the pivot defines the hundred-year window', () => {
    const r = parseDateText('3-4-26', { order: 'dmy' })
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.error.code).toBe('two-digit-year')
    expect(r.error.details.value).toBe('26')
    expect(r.error.fix.en).toContain('pivotYear')
    expect(iso(parseDateText('3-4-26'))).toBe('two-digit-year')
    expect(iso(parseDateText('3-4-26', { order: 'dmy', pivotYear: 2049 }))).toBe('2026-04-03')
    expect(iso(parseDateText('3-4-49', { order: 'dmy', pivotYear: 2049 }))).toBe('2049-04-03')
    expect(iso(parseDateText('3-4-50', { order: 'dmy', pivotYear: 2049 }))).toBe('1950-04-03')
    expect(iso(parseDateText('3-4-00', { order: 'dmy', pivotYear: 2049 }))).toBe('2000-04-03')
    expect(iso(parseDateText('٣-٤-٢٦', { order: 'dmy', pivotYear: 2026 }))).toBe('2026-04-03')
    expect(iso(parseDateText('3-4-27', { order: 'dmy', pivotYear: 2026 }))).toBe('1927-04-03')
    expect(iso(parseDateText('26-4-3', { order: 'ymd', pivotYear: 2049 }))).toBe('2026-04-03')
    // Hijri: the pivot is a Hijri year.
    expect(iso(parseDateText('1/9/47', { order: 'dmy', calendar: 'islamic-umalqura', pivotYear: 1460 }))).toBe('2026-02-18')
    // A pivot does not pin the order: three two-digit groups can still be ambiguous.
    expect(iso(parseDateText('3-4-26', { pivotYear: 2049 }))).toBe('ambiguous-order')
    // A one-digit year is not a year.
    expect(iso(parseDateText('3-4-6', { order: 'dmy', pivotYear: 2049 }))).toBe('invalid-year')
    expect(thrownCode(() => parseDateText('3-4-26', { pivotYear: 49 }))).toBe('invalid-argument')
    expect(thrownCode(() => parseDateText('3-4-26', { pivotYear: 2049.5 }))).toBe('invalid-argument')
  })

  test('DT-56 an era mark names the calendar: هـ / هجري / AH and م / ميلادي / AD, with tatweel, dots and tashkeel tolerated', () => {
    const o = { order: 'dmy' } as const
    for (const text of ['1/9/1447 هـ', '1/9/1447هـ', '1/9/1447 ه', '1/9/1447 هـ.', '١/٩/١٤٤٧ هـ', '1/9/1447 هجري', '1/9/1447 هجرية', '1/9/1447 هجريًّا', '1/9/1447 AH', '1/9/1447 ah', '1/9/1447 A.H.']) {
      const r = parseDateText(text, o)
      expect(r.ok && r.value?.iso, text).toBe('2026-02-18')
      expect(r.ok && r.value?.calendar, text).toBe('islamic-umalqura')
      expect(r.ok && r.value && [r.value.year, r.value.month, r.value.day]).toEqual([1447, 9, 1])
    }
    for (const text of ['18/2/2026 م', '18/2/2026م', '18/2/2026 م.', '18/2/2026 ميلادي', '18/2/2026 ميلادية', '18/2/2026 AD', '18/2/2026 CE']) {
      const r = parseDateText(text, o)
      expect(r.ok && r.value?.iso, text).toBe('2026-02-18')
      expect(r.ok && r.value?.calendar, text).toBe('gregory')
    }
    // The mark contradicts the field: an explicit mismatch, not a conversion.
    expect(parseDateText('1/9/1447 هـ', { order: 'dmy', calendar: 'gregory' })).toMatchObject({ ok: false, error: { code: 'calendar-mismatch', details: { typed: 'islamic-umalqura', expected: 'gregory' } } })
    expect(iso(parseDateText('18/2/2026 م', { order: 'dmy', calendar: 'islamic-umalqura' }))).toBe('calendar-mismatch')
    expect(iso(parseDateText('1/9/1447 هـ', { order: 'dmy', calendar: 'islamic-umalqura' }))).toBe('2026-02-18')
  })

  test('DT-57 typed Hijri dates are checked against the table: day 30 only where the month has it, years only inside 1300–1600', () => {
    const h = { order: 'dmy', calendar: 'islamic-umalqura' } as const
    expect(iso(parseDateText('30/01/1447', h))).toBe('2025-07-25') // Muharram 1447 has 30 days
    const r = parseDateText('30/02/1447', h) // Safar 1447 has 29
    expect(r).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { year: 1447, month: 2, day: 30, max: 29 } } })
    expect(iso(parseDateText('31/01/1447', h))).toBe('invalid-day')
    expect(iso(parseDateText('1/13/1447', h))).toBe('invalid-month')
    expect(iso(parseDateText('1/1/1299', h))).toBe('out-of-range')
    expect(iso(parseDateText('1/1/1601', h))).toBe('out-of-range')
    const greg = parseDateText('11/11/2026', h)
    expect(greg).toMatchObject({ ok: false, error: { code: 'out-of-range', details: { hint: 'year-looks-gregorian' } } })
    expect(iso(parseDateText('1447/09/01', { calendar: 'islamic-umalqura' }))).toBe('2026-02-18')
  })

  test('DT-58 a Hijri-looking year read as Gregorian is flagged with a hint, and the value is left alone', () => {
    const r = parseDateText('1447/09/01')
    expect(r).toMatchObject({ ok: true, value: { iso: '1447-09-01', calendar: 'gregory', hints: ['year-looks-hijri'] } })
    expect(parseDateText('01/09/2026', { order: 'dmy' })).toMatchObject({ ok: true, value: { hints: [] } })
    expect(parseDateText('1447/09/01 م')).toMatchObject({ ok: true, value: { iso: '1447-09-01', hints: [] } }) // the user said Gregorian
  })

  test('DT-59 nothing is corrected: impossible dates are errors, not the nearest real date', () => {
    const o = { order: 'dmy' } as const
    expect(iso(parseDateText('31/04/2026', o))).toBe('day-out-of-month')
    expect(iso(parseDateText('29/02/2025', o))).toBe('day-out-of-month')
    expect(iso(parseDateText('29/02/2024', o))).toBe('2024-02-29')
    expect(iso(parseDateText('29/02/2100', o))).toBe('day-out-of-month')
    expect(iso(parseDateText('00/04/2026', o))).toBe('invalid-day')
    expect(iso(parseDateText('32/04/2026', o))).toBe('invalid-day')
    expect(iso(parseDateText('03/00/2026', o))).toBe('invalid-month')
    expect(iso(parseDateText('03/13/2026', o))).toBe('invalid-month')
    expect(iso(parseDateText('03/04/0000', o))).toBe('out-of-range')
    // Unpinned and no reading is real: the error of the reading that got furthest.
    expect(parseDateText('31/02/2026')).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { order: 'dmy' } } })
    expect(iso(parseDateText('32/13/2026'))).toBe('invalid-month')
  })

  test('DT-60 empty input is a value (null), not an error; invisible bidi controls are ignored', () => {
    expect(parseDateText('')).toEqual({ ok: true, value: null })
    expect(parseDateText('   ')).toEqual({ ok: true, value: null })
    expect(parseDateText('\u200f\u200e')).toEqual({ ok: true, value: null })
    expect(parseDateText('\u2067\u2069')).toEqual({ ok: true, value: null })
    expect(iso(parseDateText(`\u2067٣${RLM}/٤${RLM}/٢٠٢٦\u2069`, { order: 'dmy' }))).toBe('2026-04-03')
    expect(iso(parseDateText('\u202b3/4/2026\u202c', { order: 'dmy' }))).toBe('2026-04-03')
  })

  test('DT-61 text that is not a date gets a typed reason: stranger character or wrong shape', () => {
    const o = { order: 'dmy' } as const
    const code = (text: string) => iso(parseDateText(text, o))
    expect(code('3/4')).toBe('invalid-format')
    expect(code('3/4/2026/5')).toBe('invalid-format')
    expect(code('3//4/2026')).toBe('invalid-format')
    expect(code('3/2026/4')).toBe('invalid-format') // year in the middle
    expect(code('2026/2026/4')).toBe('invalid-format')
    expect(code('03042026')).toBe('invalid-format') // no separators: 2-2-4 or 4-2-2 is not guessed
    expect(code('3/4/2026.')).toBe('invalid-format')
    expect(code('3/4/026')).toBe('invalid-year')
    expect(code('3/4/20266')).toBe('invalid-year')
    expect(code('003/4/2026')).toBe('invalid-year')
    expect(parseDateText('3/4/2026x', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: 'x' } } })
    expect(parseDateText('abc', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: 'a' } } })
    expect(parseDateText('٣ أبريل ٢٠٢٦', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: 'أ' } } }) // month names are not parsed
    expect(parseDateText('3/4/2026 constructor', o)).toMatchObject({ ok: false, error: { code: 'invalid-character' } })
    expect(parseDateText('3/4/2026 __proto__', o)).toMatchObject({ ok: false, error: { code: 'invalid-character' } })
    expect(parseDateText('٣ـ٤ـ٢٠٢٦', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: 'ـ' } } }) // tatweel is not a separator
    expect(parseDateText('٣\u064b/٤/٢٠٢٦', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: '\u064b' } } }) // tashkeel on a digit
    expect(parseDateText('3/4/2026 هـ م', o)).toMatchObject({ ok: false, error: { code: 'invalid-character' } })
    expect(parseDateText('-3/4/2026', o)).toMatchObject({ ok: false, error: { code: 'invalid-format' } })
    expect(parseDateText('3٫4٫2026', o)).toMatchObject({ ok: false, error: { code: 'invalid-character', details: { char: '٫' } } }) // the Arabic decimal mark is not a date separator
  })

  test('DT-62 bad options are programming mistakes and throw with a code', () => {
    expect(thrownCode(() => parseDateText('3/4/2026', { order: 'ydm' as never }))).toBe('invalid-argument')
    expect(thrownCode(() => parseDateText('3/4/2026', { calendar: 'coptic' as never }))).toBe('unsupported-calendar')
    expect(thrownCode(() => parseDateText('3/4/2026', { locale: 'ar-JO' as never }))).toBe('unsupported-locale')
  })

  test('DT-63 property, seed 31337: 1500 dates formatted numerically read back to the same value in any numerals, calendar and Arabic locale', () => {
    const rnd = mulberry32(31337)
    const numeralsList: DateNumerals[] = ['latn', 'arab', 'arabext']
    for (let i = 0; i < 1500; i++) {
      const jdn = int(rnd, UQ_FROM, UQ_TO)
      const value = fromJulianDay(jdn)
      const calendar: CalendarId = rnd() < 0.5 ? 'gregory' : 'islamic-umalqura'
      const locale: DateLocale = (['ar-EG', 'ar-SA', 'en-US'] as const)[int(rnd, 0, 2)] as DateLocale
      const numerals = numeralsList[int(rnd, 0, 2)] as DateNumerals
      const style: DateStyle = rnd() < 0.5 ? 'short' : calendar === 'gregory' && locale !== 'en-US' ? 'medium' : 'short'
      const text = formatDate(value, { calendar, locale, numerals, style, isolate: rnd() < 0.5 })
      // The Hijri text carries its era mark; the Gregorian one relies on the default calendar.
      const back = parseDateText(text, { locale })
      if (!back.ok || back.value === null) throw new Error(`could not read back ${JSON.stringify(text)}: ${back.ok ? 'empty' : back.error.code}`)
      expect(back.value.iso, text).toBe(value)
      expect(back.value.calendar).toBe(calendar)
      expect(back.value.order).toBe(locale === 'en-US' ? 'mdy' : 'dmy')
    }
  })

  test('DT-64 property, seed 2718: for 1500 random day/month/year triples the unpinned result is exactly what a naive two-reading model predicts', () => {
    const rnd = mulberry32(2718)
    const naive = (y: number, m: number, d: number): IsoDate | null => {
      const js = new Date(Date.UTC(y, m - 1, d))
      return m >= 1 && m <= 12 && d >= 1 && js.getUTCMonth() === m - 1 && js.getUTCDate() === d ? fromUtc(js) : null
    }
    const seps = ['/', '-', '.', ' ', '،']
    for (let i = 0; i < 1500; i++) {
      const a = int(rnd, 0, 33)
      const b = int(rnd, 0, 33)
      const y = int(rnd, 1900, 2100)
      const sep = seps[int(rnd, 0, seps.length - 1)] as string
      const pad = rnd() < 0.5
      const g = (n: number) => (pad ? String(n).padStart(2, '0') : String(n))
      const text = `${g(a)}${sep}${g(b)}${sep}${y}`
      const dmy = naive(y, b, a)
      const mdy = naive(y, a, b)
      const r = parseDateText(text)
      if (dmy !== null && mdy !== null && dmy !== mdy) {
        expect(!r.ok && r.error.code, text).toBe('ambiguous-order')
        expect(!r.ok && r.error.readings.map((x) => x.iso)).toEqual([dmy, mdy])
      } else if (dmy !== null || mdy !== null) {
        expect(r.ok && r.value?.iso, text).toBe(dmy ?? mdy)
      } else {
        expect(r.ok, text).toBe(false)
        expect(!r.ok && r.error.code).not.toBe('ambiguous-order')
      }
      // Pinned: exactly the pinned reading or an error — never the other one.
      const pinned = parseDateText(text, { order: 'dmy' })
      if (dmy !== null) expect(pinned.ok && pinned.value?.iso, text).toBe(dmy)
      else expect(pinned.ok, text).toBe(false)
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────── segments

describe('segments', () => {
  test('DT-65 segment order per locale: day-month-year for ar-EG and ar-SA, month-day-year for en-US', () => {
    expect(dateSegmentOrder()).toEqual(['day', 'month', 'year'])
    expect(dateSegmentOrder('ar-EG')).toEqual(['day', 'month', 'year'])
    expect(dateSegmentOrder('ar-SA')).toEqual(['day', 'month', 'year'])
    expect(dateSegmentOrder('en-US')).toEqual(['month', 'day', 'year'])
  })

  test('DT-66 segment limits depend on the other segments and on the calendar', () => {
    expect(dateSegmentLimits('day', { year: 2024, month: 2 })).toEqual({ min: 1, max: 29 })
    expect(dateSegmentLimits('day', { year: 2025, month: 2 })).toEqual({ min: 1, max: 28 })
    expect(dateSegmentLimits('day', { month: 2 })).toEqual({ min: 1, max: 29 }) // year unknown: the longest February
    expect(dateSegmentLimits('day', { year: 2026, month: 4 })).toEqual({ min: 1, max: 30 })
    expect(dateSegmentLimits('day', { year: 2026, month: null })).toEqual({ min: 1, max: 31 })
    expect(dateSegmentLimits('day', {})).toEqual({ min: 1, max: 31 })
    expect(dateSegmentLimits('day')).toEqual({ min: 1, max: 31 })
    expect(dateSegmentLimits('day', { year: 2026, month: 14 })).toEqual({ min: 1, max: 31 })
    expect(dateSegmentLimits('month', {})).toEqual({ min: 1, max: 12 })
    expect(dateSegmentLimits('year', {})).toEqual({ min: 1, max: 9999 })
    // Hijri: by table.
    expect(dateSegmentLimits('day', { year: 1447, month: 1 }, 'islamic-umalqura')).toEqual({ min: 1, max: 30 })
    expect(dateSegmentLimits('day', { year: 1447, month: 2 }, 'islamic-umalqura')).toEqual({ min: 1, max: 29 })
    expect(dateSegmentLimits('day', { month: 2 }, 'islamic-umalqura')).toEqual({ min: 1, max: 30 })
    expect(dateSegmentLimits('day', { year: 1700, month: 2 }, 'islamic-umalqura')).toEqual({ min: 1, max: 30 })
    expect(dateSegmentLimits('day', {}, 'islamic-umalqura')).toEqual({ min: 1, max: 30 })
    expect(dateSegmentLimits('month', {}, 'islamic-umalqura')).toEqual({ min: 1, max: 12 })
    expect(dateSegmentLimits('year', {}, 'islamic-umalqura')).toEqual({ min: 1300, max: 1600 })
  })

  test('DT-67 segments ↔ canonical date: empty is null, partial is incomplete, impossible is a typed error', () => {
    expect(dateFromSegments({ year: null, month: null, day: null })).toEqual({ ok: true, value: null })
    expect(dateFromSegments({ year: 2026, month: 11, day: 11 })).toEqual({ ok: true, value: '2026-11-11' })
    expect(dateFromSegments({ year: 1448, month: 6, day: 1 }, 'islamic-umalqura')).toEqual({ ok: true, value: '2026-11-11' })
    expect(dateFromSegments({ year: 2026, month: null, day: 11 })).toMatchObject({ ok: false, error: { code: 'incomplete', details: { missing: 'month' } } })
    expect(dateFromSegments({ year: null, month: null, day: 11 })).toMatchObject({ ok: false, error: { code: 'incomplete', details: { missing: 'month, year' } } })
    expect(dateFromSegments({ year: 2026, month: 2, day: 30 })).toMatchObject({ ok: false, error: { code: 'day-out-of-month' } })
    expect(dateFromSegments({ year: 1447, month: 2, day: 30 }, 'islamic-umalqura')).toMatchObject({ ok: false, error: { code: 'day-out-of-month' } })
    expect(dateFromSegments({ year: 2026, month: 2, day: 30 }, 'islamic-umalqura')).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(dateToSegments(null)).toEqual({ ok: true, value: { year: null, month: null, day: null } })
    expect(dateToSegments('2026-11-11')).toEqual({ ok: true, value: { year: 2026, month: 11, day: 11 } })
    expect(dateToSegments('2026-11-11', 'islamic-umalqura')).toEqual({ ok: true, value: { year: 1448, month: 6, day: 1 } })
    expect(dateToSegments('1800-01-01', 'islamic-umalqura')).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
  })
})

// ─────────────────────────────────────────────────────────────────────────── corpus fixtures

describe('corpus date fixtures (needs-review in the corpus)', () => {
  test('DT-68 fixture accounting: 95 cases — 89 exercised below, 6 time-zone cases outside this module', () => {
    expect(DATE_FIXTURES_CONFIDENCE).toBe('needs-review')
    const count = (op: string) => fixtures(op).length
    expect(DATE_FIXTURES.length).toBe(95)
    expect({
      toHijri: count('toHijri'),
      monthLengths: count('monthLengths'),
      validate: count('validate'),
      parseTyped: count('parseTyped'),
      format: count('format'),
      weekInfo: count('weekInfo'),
      localDateTime: count('localDateTime'),
    }).toEqual({ toHijri: 25, monthLengths: 2, validate: 9, parseTyped: 10, format: 24, weekInfo: 19, localDateTime: 6 })
    expect(DATE_FIXTURES.filter((c) => c.expected === null).map((c) => c.id)).toEqual(['DT-typed-07', 'DT-typed-08', 'DT-typed-09', 'DT-typed-10'])
  })

  test('DT-69 toHijri fixtures: all 25 dates in Umm al-Qura, islamic-civil and islamic-tbla (75 conversions)', () => {
    let compared = 0
    for (const c of fixtures('toHijri')) {
      const date = c.input.date as IsoDate
      const expected = c.expected as Record<string, { year: number; month: number; day: number }>
      const uq = toHijri(date)
      expect(uq.ok && { year: uq.value.year, month: uq.value.month, day: uq.value.day }, c.id).toEqual(expected['islamic-umalqura'])
      const civil = toHijriTabular(date, 'civil')
      expect(civil.ok && { year: civil.value.year, month: civil.value.month, day: civil.value.day }, c.id).toEqual(expected['islamic-civil'])
      const tbla = toHijriTabular(date, 'tbla')
      expect(tbla.ok && { year: tbla.value.year, month: tbla.value.month, day: tbla.value.day }, c.id).toEqual(expected['islamic-tbla'])
      compared += 3
    }
    expect(compared).toBe(75)
  })

  test('DT-70 monthLengths fixtures: Umm al-Qura 1447 and 1448, every month length, month start and the year length', () => {
    for (const c of fixtures('monthLengths')) {
      const year = c.input.year as number
      const expected = c.expected as { months: { month: number; days: number; starts: IsoDate }[]; daysInYear: number }
      expect(expected.months.length).toBe(12)
      for (const m of expected.months) {
        expect(hijriMonthLength(year, m.month), `${c.id} month ${m.month}`).toBe(m.days)
        expect(fromHijri(year, m.month, 1), `${c.id} month ${m.month}`).toEqual({ ok: true, value: m.starts })
      }
      expect(hijriYearLength(year)).toBe(expected.daysInYear)
    }
  })

  test('DT-71 validate fixtures: all 9 Gregorian strings', () => {
    for (const c of fixtures('validate')) {
      expect(c.input.calendar).toBe('gregory')
      expect(isIsoDate(c.input.text), c.id).toBe((c.expected as { valid: boolean }).valid)
      expect(parseIsoDate(c.input.text as string).ok, c.id).toBe((c.expected as { valid: boolean }).valid)
    }
  })

  test('DT-72 parseTyped fixtures: the 6 cases with expected readings give exactly those readings when the order is not pinned', () => {
    let compared = 0
    for (const c of fixtures('parseTyped')) {
      if (c.expected === null) continue
      const expected = (c.expected as { readings: { order: string; date: IsoDate }[] }).readings
      const r = parseDateText(c.input.text as string)
      const readings = r.ok ? (r.value?.readings ?? []) : r.error.readings
      expect(readings.map((x) => ({ order: x.order, date: x.iso })), c.id).toEqual(expected)
      const distinct = new Set(expected.map((x) => x.date)).size
      expect(r.ok, c.id).toBe(distinct === 1)
      compared++
    }
    expect(compared).toBe(6)
  })

  test('DT-73 parseTyped fixtures without an expected value (needs-expected): each gets an explicit, documented answer — none is guessed', () => {
    const text = (id: string) => DATE_FIXTURES.find((c) => c.id === id)?.input.text as string
    // DT-typed-07 "3-4-26": two-digit year → error until a pivot is given.
    expect(iso(parseDateText(text('DT-typed-07')))).toBe('two-digit-year')
    // DT-typed-08 "1447/09/01": year-first; Gregorian by default with a hint, Hijri when the field says so.
    expect(parseDateText(text('DT-typed-08'))).toMatchObject({ ok: true, value: { iso: '1447-09-01', hints: ['year-looks-hijri'] } })
    expect(iso(parseDateText(text('DT-typed-08'), { calendar: 'islamic-umalqura' }))).toBe('2026-02-18')
    // DT-typed-09 "01/09/1447": order unknown → ambiguous in either calendar.
    expect(iso(parseDateText(text('DT-typed-09')))).toBe('ambiguous-order')
    expect(iso(parseDateText(text('DT-typed-09'), { calendar: 'islamic-umalqura' }))).toBe('ambiguous-order')
    expect(iso(parseDateText(text('DT-typed-09'), { calendar: 'islamic-umalqura', order: 'dmy' }))).toBe('2026-02-18')
    // DT-typed-10 "30/02/1447": Safar 1447 has 29 days in Umm al-Qura → day-out-of-month.
    expect(iso(parseDateText(text('DT-typed-10'), { calendar: 'islamic-umalqura' }))).toBe('day-out-of-month')
  })

  test('DT-74 format fixtures: the 8 ar-EG / ar-SA cases match ICU’s long and short text exactly; the 16 cases of other locales are reported unsupported', () => {
    let matched = 0
    let unsupported = 0
    for (const c of fixtures('format')) {
      const tag = c.input.locale as string
      const m = /^(.+?)-u-ca-([a-z-]+?)-nu-([a-z]+)$/.exec(tag)
      if (!m) throw new Error(`unreadable locale ${tag}`)
      const locale = resolveDateLocale(m[1] as string)
      const expected = c.expected as { long: string; short: string }
      if (!locale.ok) {
        expect(locale.error.code, c.id).toBe('unsupported-locale')
        unsupported++
        continue
      }
      const options = { locale: locale.value, calendar: m[2] as CalendarId, numerals: m[3] as DateNumerals, isolate: false }
      expect(formatDate(c.input.date as IsoDate, { ...options, style: 'long' }), c.id).toBe(expected.long)
      expect(formatDate(c.input.date as IsoDate, { ...options, style: 'short' }), c.id).toBe(expected.short)
      matched++
    }
    expect({ matched, unsupported }).toEqual({ matched: 8, unsupported: 16 })
  })

  test('DT-75 weekInfo fixtures: EG and SA agree with ICU’s record; the other 17 regions are reported unsupported', () => {
    const fromIsoNumber = (n: number): Weekday => (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const)[n - 1] as Weekday
    let matched = 0
    let unsupported = 0
    for (const c of fixtures('weekInfo')) {
      const expected = c.expected as { firstDay: number; weekend: number[] }
      const info = weekInfo(c.input.region as string)
      if (!info.supported) {
        expect(info.error.code, c.id).toBe('unsupported-region')
        unsupported++
        continue
      }
      expect(info.firstDay, c.id).toBe(fromIsoNumber(expected.firstDay))
      expect([...info.weekend], c.id).toEqual(expected.weekend.map(fromIsoNumber))
      matched++
    }
    expect({ matched, unsupported }).toEqual({ matched: 2, unsupported: 17 })
  })
})

// ─────────────────────────────────────────────────────────────────────────── purity and budgets

describe('purity and budgets', () => {
  test('DT-76 runtime sources use no clock, no Intl, no DOM and no timers, and import nothing outside the package', () => {
    const dir = import.meta.dirname
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    expect(files.sort()).toEqual(['calendar.ts', 'errors.ts', 'format.ts', 'hijri.ts', 'index.ts', 'iso.ts', 'names.ts', 'parse.ts', 'segments.ts', 'week.ts'])
    for (const file of [...files, 'generated/calendar-data.ts', '../generated/umalqura.ts']) {
      const code = fs
        .readFileSync(path.join(dir, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      expect(code, file).not.toMatch(/\bIntl\b|Date\.now|new Date\(|\bwindow\b|\bdocument\b|setTimeout|setInterval|\bfetch\(|\brequire\(/)
      for (const m of code.matchAll(/from '([^']+)'/g)) expect(m[1], file).toMatch(/^\.{1,2}\//)
      expect(code, file).not.toMatch(/date-fixtures/) // test data never reaches runtime code
    }
  })

  test('DT-77 budget: 200,000 conversions and 200,000 day additions well under 5 s', () => {
    const t0 = performance.now()
    let checksum = 0
    for (let i = 0; i < 200000; i++) {
      const iso = fromJulianDay(UQ_FROM + (i % 106665))
      const h = toHijri(iso)
      if (h.ok) checksum += h.value.day
    }
    for (let i = 0; i < 200000; i++) checksum += addDays('2026-11-11', (i % 2000) - 1000).length
    const elapsed = performance.now() - t0
    expect(checksum).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(5000)
  })
})

// ─────────────────────────────────────────────────────────────────────────── review: adversarial cases

describe('adversarial review', () => {
  const digitGroups = (text: string): string[] => text.match(/[0-9\u0660-\u0669\u06f0-\u06f9]+/g) ?? []

  test('DT-78 drawn order, by this package’s UAX #9 resolver: for every locale × calendar × numerals × style, in an LTR and in an RTL paragraph, the digit groups are drawn in reading order', () => {
    const paragraphs = [
      ['ltr', 'Due: ', ' (final)'],
      ['rtl', 'الموعد: ', ' (نهائي)'],
    ] as const
    let checked = 0
    for (const locale of ['ar-EG', 'ar-SA', 'en-US'] as const) {
      for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
        for (const numerals of ['latn', 'arab', 'arabext'] as const) {
          for (const style of ['full', 'long', 'medium', 'short'] as const) {
            // Dates whose day, month and year are all different numbers in both calendars.
            for (const iso of ['2026-02-03', '2024-02-29', '1999-12-31'] as const) {
              const text = formatDate(iso, { locale, calendar, numerals, style })
              const logical = digitGroups(text)
              expect(logical.length, text).toBeGreaterThanOrEqual(2)
              expect(new Set(logical).size, text).toBe(logical.length)
              // English reads left to right; Arabic reads right to left, so drawn left to right it is reversed.
              const reading = locale === 'en-US' ? logical : [...logical].reverse()
              for (const [dir, before, after] of paragraphs) {
                const drawn = visualOrder(before + text + after, dir)
                expect(digitGroups(drawn), `${locale} ${calendar} ${numerals} ${style} in ${dir}: ${drawn}`).toEqual(reading)
                checked++
              }
            }
          }
        }
      }
    }
    expect(checked).toBe(3 * 2 * 3 * 4 * 3 * 2)
    // Negative control: the same English text without the U+200E guard is drawn with day and year swapped —
    // which is what ICU's own string does, and why this module differs from it by one mark.
    const guarded = formatDate('2026-02-03', { locale: 'en-US', numerals: 'arab' })
    expect(guarded).toBe(`${LRI}February ٣, ${LRM}٢٠٢٦${PDI}`)
    expect(visualOrder(guarded, 'ltr')).toBe('February ٣, ٢٠٢٦')
    expect(visualOrder(guarded.replace(LRM, ''), 'ltr')).toBe('February ٢٠٢٦ ,٣')
    // The parts carry the mark in the literal, so a renderer that joins them is safe too; Latin digits get none.
    const parts = unwrapDateResult(formatDateParts('2026-02-03', { locale: 'en-US', numerals: 'arab' }))
    expect(parts.map((p) => p.value)).toEqual(['February', ' ', '٣', `, ${LRM}`, '٢٠٢٦'])
    expect(formatDate('2026-02-03', { locale: 'en-US' })).toBe(`${LRI}February 3, 2026${PDI}`)
    expect(formatDate('2026-02-03', { locale: 'en-US', numerals: 'arabext' })).toBe(`${LRI}February ۳, ۲۰۲۶${PDI}`)
    expect(formatDate('2026-02-03', { locale: 'en-US', numerals: 'arab', style: 'short' })).toBe(`${LRI}٢/٣/٢٠٢٦${PDI}`)
  })

  test('DT-79 a locale tag in another letter case or with an underscore formats exactly like its canonical form, isolate included', () => {
    const cases: [string, DateLocale][] = [
      ['en-us', 'en-US'],
      ['EN-US', 'en-US'],
      ['en_US', 'en-US'],
      [' en-US ', 'en-US'],
      ['AR-eg', 'ar-EG'],
      ['ar_sa', 'ar-SA'],
    ]
    for (const [tag, canonical] of cases) {
      for (const style of ['full', 'short'] as const) {
        for (const numerals of ['latn', 'arab'] as const) {
          const got = formatDate('2026-02-03', { locale: tag as DateLocale, style, numerals })
          expect(got, tag).toBe(formatDate('2026-02-03', { locale: canonical, style, numerals }))
          expect(got.charAt(0), tag).toBe(canonical === 'en-US' ? LRI : RLI)
        }
      }
      expect(parseDateText('3/4/2026', { locale: tag as DateLocale })).toEqual(parseDateText('3/4/2026', { locale: canonical }))
      expect(dateSegmentOrder(tag as DateLocale)).toEqual(dateSegmentOrder(canonical))
    }
  })

  test('DT-80 an option value named like an Object.prototype member is a typed error, never a lookup that half works', () => {
    for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', '']) {
      expect(thrownCode(() => formatDate('2026-11-11', { numerals: name as never })), name).toBe('invalid-argument')
      expect(thrownCode(() => formatDate('2026-11-11', { style: name as never })), name).toBe('invalid-argument')
      expect(thrownCode(() => formatDate('2026-11-11', { calendar: name as never })), name).toBe('unsupported-calendar')
      expect(thrownCode(() => formatDate('2026-11-11', { locale: name as never })), name).toBe('unsupported-locale')
      expect(thrownCode(() => monthNames('gregory', 'ar-EG', name as never)), name).toBe('invalid-argument')
      expect(thrownCode(() => monthNames('islamic-umalqura', 'en-US', name as never)), name).toBe('invalid-argument')
      expect(thrownCode(() => monthName(1, 'gregory', 'ar-EG', name as never)), name).toBe('invalid-argument')
      expect(thrownCode(() => weekdayNames('ar-EG', name as never)), name).toBe('invalid-argument')
      expect(thrownCode(() => weekdayNames('en-US', name as never)), name).toBe('invalid-argument')
      expect(thrownCode(() => addMonths('2026-01-31', 1, { endOfMonth: name as never })), name).toBe('invalid-argument')
      expect(thrownCode(() => parseDateText('1/2/2026', { order: name as never })), name).toBe('invalid-argument')
      expect(thrownCode(() => weekdayOffset(name as never, 'sat')), name).toBe('invalid-argument')
      expect(weekInfo(name).supported, name).toBe(false)
      expect(resolveDateLocale(name).ok, name).toBe(false)
    }
    // No output ever carries a NUL or a replacement character.
    for (const numerals of ['latn', 'arab', 'arabext'] as const) {
      expect(formatDate('2026-11-11', { numerals, style: 'full' })).not.toMatch(/[\u0000-\u001f\ufffd]/)
    }
  })

  test('DT-81 answers are fresh objects: writing into one never changes a later answer or a formatted date', () => {
    const months = monthNames() as string[]
    months.reverse()
    months[0] = 'X'
    expect(monthNames()[0]).toBe('يناير')
    expect(formatDate('2026-01-05', { isolate: false })).toBe('5 يناير 2026')
    for (const [calendar, locale, width, first] of [
      ['islamic-umalqura', 'ar-SA', 'wide', 'محرم'],
      ['islamic-umalqura', 'en-US', 'abbreviated', 'Muh.'],
      ['gregory', 'en-US', 'wide', 'January'],
      ['gregory', 'en-US', 'abbreviated', 'Jan'],
      ['gregory', 'ar-EG', 'narrow', 'ي'],
    ] as const) {
      const list = monthNames(calendar, locale, width) as string[]
      list.fill('X')
      expect(monthNames(calendar, locale, width)[0]).toBe(first)
    }
    for (const locale of ['ar-EG', 'en-US'] as const) {
      const days = weekdayNames(locale) as Record<Weekday, string>
      const friday = days.fri
      days.fri = 'X'
      expect(weekdayNames(locale).fri).toBe(friday)
    }
    expect(formatDate('2026-11-13', { style: 'full', isolate: false })).toBe('الجمعة، 13 نوفمبر 2026')

    const eg = weekInfo('EG')
    if (!eg.supported) throw new Error('EG must be supported')
    ;(eg.weekend as Weekday[]).push('sun')
    ;(eg.worldDefaults as string[]).length = 0
    ;(eg as { firstDay: Weekday }).firstDay = 'mon'
    expect(weekInfo('EG')).toMatchObject({ firstDay: 'sat', weekend: ['fri', 'sat'], worldDefaults: ['minDaysInFirstWeek'] })

    const range = calendarRange('gregory') as { firstYear: number; lastYear: number }
    range.firstYear = 5000
    range.lastYear = 5001
    expect(calendarRange('gregory')).toMatchObject({ firstYear: 1, lastYear: 9999 })
    expect(dateSegmentLimits('year')).toEqual({ min: 1, max: 9999 })
    const hijriRange = calendarRange('islamic-umalqura') as { firstYear: number }
    hijriRange.firstYear = 1
    expect(dateSegmentLimits('year', {}, 'islamic-umalqura')).toEqual({ min: 1300, max: 1600 })

    const h = unwrapDateResult(toHijri('2026-11-11'))
    h.year = 1
    expect(unwrapDateResult(toHijri('2026-11-11')).year).toBe(1448)
    const parsed = parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' })
    if (!parsed.ok || parsed.value === null) throw new Error('must parse')
    ;(parsed.value.readings as unknown[]).length = 0
    expect(parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' })).toMatchObject({ ok: true, value: { iso: '2026-04-03', readings: [{ iso: '2026-04-03' }] } })
  })

  test('DT-82 weekInfo reads the region only from the region position of a tag: extension keys and values that look like EG or SA are not countries', () => {
    for (const tag of ['ar-u-nu-latn', 'en-u-sa-eg', 'hi-t-sa', 'en-x-eg', 'ar-x-sa', 'ar-u-ca-islamic-umalqura', 'ar-u-rg-sazzzz', 'de-u-fw-sat', 'ar-Arab-u-nu-arab', 'ar-001', 'ar-Arab', 'ar--EG', 'EG-']) {
      const r = weekInfo(tag)
      expect(r.supported, tag).toBe(false)
      expect(r, tag).toMatchObject({ supported: false, region: null, error: { code: 'unsupported-region' } })
    }
    const eg = weekInfo('EG')
    const sa = weekInfo('SA')
    for (const tag of ['ar-EG', 'ar-EG-u-nu-arab', 'ar-Arab-EG', 'ar-Arab-EG-u-ca-gregory', 'arz-EG', 'AR_eg', ' eg ', 'ar-EG-x-sa']) expect(weekInfo(tag), tag).toEqual(eg)
    for (const tag of ['ar-SA', 'ar-SA-u-nu-latn', 'ar-Arab-SA', 'en-SA', 'sa', 'ar-SA-x-eg']) expect(weekInfo(tag), tag).toEqual(sa)
    for (const value of [null, undefined, 20, {}, ['EG']]) expect(weekInfo(value as never).supported).toBe(false)
  })

  test('DT-83 typed text: invisible joiners, tashkeel and tatweel inside a number, other scripts’ digits and astral characters are named as the stranger — never dropped, never read as digits', () => {
    const stranger = (input: string): string | DateErrorCode | null => {
      const r = parseDateText(input, { order: 'dmy' })
      if (r.ok) return r.value?.iso ?? null
      return r.error.code === 'invalid-character' ? `char:${String(r.error.details.char)}` : r.error.code
    }
    expect(stranger('١\u064e١/١١/٢٠٢٦')).toBe('char:\u064e') // fatha between two digits
    expect(stranger('١\u0651١/١١/٢٠٢٦')).toBe('char:\u0651') // shadda
    expect(stranger('١١\u0640/١١/٢٠٢٦')).toBe('char:\u0640') // tatweel
    expect(stranger('١١/١١/٢٠\u0640٢٦')).toBe('char:\u0640')
    expect(stranger('11/11/2026\u200b')).toBe('char:\u200b') // zero-width space
    expect(stranger('11\u200d/11/2026')).toBe('char:\u200d') // zero-width joiner
    expect(stranger('11/\u200c11/2026')).toBe('char:\u200c') // zero-width non-joiner
    expect(stranger('11/11/2026\u0000')).toBe('char:\u0000')
    expect(stranger('１１/11/2026')).toBe('char:１') // fullwidth
    expect(stranger('११/11/2026')).toBe('char:१') // Devanagari
    expect(stranger('߁߁/11/2026')).toBe('char:߁') // NKo
    // Astral characters come back whole, not as half a surrogate pair.
    for (const astral of ['𝟏', '😀', '𞥑', '🯱']) {
      const got = stranger(`${astral}1/11/2026`)
      expect(got, astral).toBe(`char:${astral}`)
      expect(stranger(`11/11/2026 ${astral}`), astral).toBe(`char:${astral}`)
    }
    expect(stranger('11/11/2026 \ud83d')).toBe('char:\ud83d') // a lone surrogate is reported, not thrown on
    // Number syntax that is not a date field.
    for (const input of ['+11/11/2026', '1e1/11/2026', '0x1/11/2026', '11/11/2026٪', '١١٫٥/١١/٢٠٢٦', '11\\11\\2026', '11:11:2026']) {
      expect(stranger(input), input).toMatch(/^char:/)
    }
    for (const input of ['-11/11/2026', '11/-11/2026', '1.5/11/2026', '11//11/2026', '11/11/2026/', '11/11/2026 .', '11/11/2026 12']) {
      expect(stranger(input), input).toBe('invalid-format')
    }
    // Mixed digit systems inside one number are one number.
    expect(stranger('٠۳/0٤/٢۰2٦')).toBe('2026-04-03')
    expect(stranger('\u2067\u200f٣\u200f/\u061c٤/\u200e٢٠٢٦\u2069')).toBe('2026-04-03')
    // Era marks tolerate tashkeel, tatweel and dots, in any mix; a stranger after the mark is still a stranger.
    for (const era of ['هـ', 'ه', 'هـ.', 'هــــ', 'هِجْرِيّ', 'هجريًّا', 'A.H.', 'ah', 'Ah']) {
      expect(parseDateText(`1/9/1447 ${era}`, { order: 'dmy' }), era).toMatchObject({ ok: true, value: { iso: '2026-02-18', calendar: 'islamic-umalqura' } })
    }
    expect(stranger('1/9/1447 هـ!')).toBe('char:ه')
    expect(stranger('1/9/1447 هجري قمري')).toBe('char:ه')
  })

  test('DT-84 empty, whitespace-only and non-string input: null for nothing typed, a typed error for anything else, never a throw', () => {
    for (const blank of ['', ' ', '\t\n\r', '\u00a0', '\u202f', '\u3000', '\ufeff', '\u200f\u200e', '\u2067\u2069', ' \u200f \u061c ', null, undefined]) {
      expect(parseDateText(blank as never), JSON.stringify(blank)).toEqual({ ok: true, value: null })
    }
    for (const value of [0, 20261111, 3.5, true, {}, [11, 11, 2026], Symbol.iterator.toString()]) {
      const r = parseDateText(value as never)
      expect(r.ok, String(value)).toBe(false)
      expect(!r.ok && ['invalid-format', 'invalid-character'].includes(r.error.code), String(value)).toBe(true)
    }
    for (const value of ['', ' ', '2026-11-11 ', ' 2026-11-11', '2026-11-11\n', '٢٠٢٦-١١-١١', '2026/11/11', '+2026-11-11', '02026-11-11', null, undefined, 20261111, {}]) {
      expect(isIsoDate(value), JSON.stringify(value)).toBe(false)
      expect(parseIsoDate(value as never).ok).toBe(false)
      expect(thrownCode(() => weekday(value as never))).toBe('invalid-iso')
      expect(thrownCode(() => formatDate(value as never))).toBe('invalid-iso')
      expect(thrownCode(() => toHijri(value as never))).toBe('invalid-iso')
    }
    expect(dateToSegments(null)).toEqual({ ok: true, value: { year: null, month: null, day: null } })
    expect(dateFromSegments({ year: null, month: null, day: null })).toEqual({ ok: true, value: null })
    // Zero is a typed value, not "empty".
    expect(dateFromSegments({ year: 2026, month: 0, day: 1 })).toMatchObject({ ok: false, error: { code: 'invalid-month' } })
    expect(dateFromSegments({ year: 0, month: 1, day: 1 })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(dateFromSegments({ year: 2026, month: 1, day: 0 })).toMatchObject({ ok: false, error: { code: 'invalid-day' } })
  })

  test('DT-85 extreme lengths: 100,000-character inputs get a typed answer in linear time (all nine shapes well under 2 s)', () => {
    const n = 100000
    const shapes: [string, DateErrorCode | IsoDate][] = [
      ['9'.repeat(n), 'invalid-format'],
      [`1/1/${'9'.repeat(n)}`, 'invalid-year'],
      [`${'0'.repeat(n)}1/1/2026`, 'invalid-year'],
      [`1${' '.repeat(n)}2`, 'invalid-format'],
      [`1${' '.repeat(n)}/${' '.repeat(n)}2${' '.repeat(n)}x`, 'invalid-character'],
      ['1/'.repeat(n / 2), 'invalid-format'],
      ['1 '.repeat(n / 2), 'invalid-format'],
      [`1/1/2026 ${'هـ'.repeat(n / 2)}`, 'invalid-character'],
      [`${' '.repeat(n)}1${' '.repeat(n)}/${' '.repeat(n)}2${' '.repeat(n)}/${' '.repeat(n)}2026${' '.repeat(n)}`, '2026-02-01'],
    ]
    const t0 = performance.now()
    for (const [input, expected] of shapes) {
      const r = parseDateText(input, { order: 'dmy' })
      expect(r.ok ? r.value?.iso : r.error.code, `${input.length} characters`).toBe(expected)
    }
    expect(isIsoDate('2'.repeat(n))).toBe(false)
    expect(isIsoDate(`2026-11-11${' '.repeat(n)}`)).toBe(false)
    expect(weekInfo('E'.repeat(n)).supported).toBe(false)
    expect(resolveDateLocale('ar-'.repeat(n / 4)).ok).toBe(false)
    expect(performance.now() - t0).toBeLessThan(2000)
  })

  test('DT-86 boundary dates and amounts: the first and last day of each calendar, one day outside, and absurd amounts all give the documented answer', () => {
    expect(weekday(MIN_ISO_DATE)).toBe('mon')
    expect(weekday(MAX_ISO_DATE)).toBe('fri')
    expect(daysBetween(MIN_ISO_DATE, MAX_ISO_DATE)).toBe(3652058)
    expect(addDays(MIN_ISO_DATE, 3652058)).toBe(MAX_ISO_DATE)
    expect(addDays(MAX_ISO_DATE, -3652058)).toBe(MIN_ISO_DATE)
    expect(addMonths('9999-11-30', 1)).toBe('9999-12-30')
    expect(addMonths('0001-02-01', -1)).toBe('0001-01-01')
    expect(addYears(MIN_ISO_DATE, 9998)).toBe('9999-01-01')
    expect(addMonths('9999-10-31', 1, { endOfMonth: 'overflow' })).toBe('9999-12-01')
    for (const policy of ['clamp', 'overflow', 'reject'] as const) {
      expect(tryAddMonths(MAX_ISO_DATE, 1, { endOfMonth: policy })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
      expect(tryAddMonths(MIN_ISO_DATE, -1, { endOfMonth: policy })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    }
    // Overflow that would spill past the last representable day is out-of-range, not a wrapped date.
    expect(tryAddMonths('9999-12-31', 2, { endOfMonth: 'overflow' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    for (const amount of [1e9, -1e9, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 1e300, -1e300]) {
      for (const calendar of ['gregory', 'islamic-umalqura'] as const) {
        expect(tryAddMonths('2026-11-11', amount, { calendar }), String(amount)).toMatchObject({ ok: false, error: { code: 'out-of-range', details: { calendar } } })
      }
      expect(tryAddDays('2026-11-11', amount), String(amount)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
      expect(thrownCode(() => addDays('2026-11-11', amount)), String(amount)).toBe('out-of-range')
    }
    for (const amount of [0.5, -0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '1' as never, null as never]) {
      expect(thrownCode(() => addDays('2026-11-11', amount)), String(amount)).toBe('invalid-argument')
      expect(thrownCode(() => tryAddMonths('2026-11-11', amount)), String(amount)).toBe('invalid-argument')
      expect(thrownCode(() => addYears('2026-11-11', amount)), String(amount)).toBe('invalid-argument')
    }
    expect(addDays('2026-11-11', -0)).toBe('2026-11-11')
    expect(addMonths('2026-11-11', -0)).toBe('2026-11-11')

    // Umm al-Qura: the table's first and last day, and the days just outside.
    const { from, to } = UMALQURA_RANGE
    expect(toHijri(from)).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year: 1300, month: 1, day: 1 } })
    expect(toHijri(to)).toEqual({ ok: true, value: { calendar: 'islamic-umalqura', year: 1600, month: 12, day: 30 } })
    expect(toHijri(addDays(from, -1))).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(toHijri(addDays(to, 1))).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(fromHijri(1299, 12, 29)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(fromHijri(1601, 1, 1)).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(fromHijri(1600, 12, 31)).toMatchObject({ ok: false, error: { code: 'invalid-day' } })
    for (const policy of ['clamp', 'overflow', 'reject'] as const) {
      expect(tryAddMonths(to, 1, { calendar: 'islamic-umalqura', endOfMonth: policy })).toMatchObject({ ok: false, error: { code: 'out-of-range', details: { calendar: 'islamic-umalqura' } } })
      expect(tryAddMonths(from, -1, { calendar: 'islamic-umalqura', endOfMonth: policy })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
      expect(tryFormatDate(addDays(to, 1), { calendar: 'islamic-umalqura' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    }
    expect(addMonths(to, -3611, { calendar: 'islamic-umalqura' })).toBe(unwrapDateResult(fromHijri(1300, 1, 30)))
    // End-of-month policy in the Hijri view: 30 Muharram 1447 → Safar 1447 has 29 days.
    const muharram30 = unwrapDateResult(fromHijri(1447, 1, 30))
    expect(muharram30).toBe('2025-07-25')
    expect(unwrapDateResult(toHijri(addMonths(muharram30, 1, { calendar: 'islamic-umalqura' })))).toMatchObject({ year: 1447, month: 2, day: 29 })
    expect(unwrapDateResult(toHijri(addMonths(muharram30, 1, { calendar: 'islamic-umalqura', endOfMonth: 'overflow' })))).toMatchObject({ year: 1447, month: 3, day: 1 })
    expect(tryAddMonths(muharram30, 1, { calendar: 'islamic-umalqura', endOfMonth: 'reject' })).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { year: 1447, month: 2, day: 30, max: 29 } } })
    // The same shift counted in the Gregorian calendar keeps the Gregorian day instead.
    expect(addMonths(muharram30, 1)).toBe('2025-08-25')
    // Typed dates at the edges.
    expect(parseDateText('31/12/9999', { order: 'dmy' })).toMatchObject({ ok: true, value: { iso: MAX_ISO_DATE } })
    expect(parseDateText('1/1/0001', { order: 'dmy' })).toMatchObject({ ok: true, value: { iso: MIN_ISO_DATE } })
    expect(parseDateText('1/1/0000', { order: 'dmy' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
    expect(parseDateText('30/12/1600 هـ', { order: 'dmy' })).toMatchObject({ ok: true, value: { iso: to } })
    expect(parseDateText('1/1/1300 هـ', { order: 'dmy' })).toMatchObject({ ok: true, value: { iso: from } })
    expect(parseDateText('1/1/1601 هـ', { order: 'dmy' })).toMatchObject({ ok: false, error: { code: 'out-of-range' } })
  })

  test('DT-87 repeated and idempotent operations, seed 9090: 600 dates — formatting twice, parsing twice and re-parsing a re-formatted value never drift', () => {
    const rnd = mulberry32(9090)
    for (let i = 0; i < 600; i++) {
      const iso = fromJulianDay(int(rnd, UQ_FROM, UQ_TO))
      const calendar = (['gregory', 'islamic-umalqura'] as const)[int(rnd, 0, 1)] as CalendarId
      const numerals = (['latn', 'arab', 'arabext'] as const)[int(rnd, 0, 2)] as DateNumerals
      const locale = (['ar-EG', 'ar-SA', 'en-US'] as const)[int(rnd, 0, 2)] as DateLocale
      const options = { calendar, numerals, locale, style: 'short' as const }
      const text = formatDate(iso, options)
      expect(formatDate(iso, options)).toBe(text)
      const first = parseDateText(text, { locale })
      expect(parseDateText(text, { locale })).toEqual(first)
      if (!first.ok || first.value === null) throw new Error(`${text} did not read back`)
      expect(first.value.iso).toBe(iso)
      expect(first.value.calendar).toBe(calendar)
      // Wrapping the text in more isolates and marks changes nothing; formatting the parsed value gives the same text.
      expect(parseDateText(`${RLI}${RLM}${text}${PDI}\u200e`, { locale })).toEqual(first)
      expect(formatDate(first.value.iso, options)).toBe(text)
      // Calendar views are inverse and repeatable.
      const view = unwrapDateResult(toCalendarDate(iso, calendar))
      expect(unwrapDateResult(toCalendarDate(unwrapDateResult(fromCalendarDate(view)), calendar))).toEqual(view)
      expect(unwrapDateResult(dateFromSegments(unwrapDateResult(dateToSegments(iso, calendar)), calendar))).toBe(iso)
      // Clamping and week edges are idempotent.
      const lo = fromJulianDay(int(rnd, UQ_FROM, UQ_TO))
      const hi = addDays(lo, int(rnd, 0, 5000))
      const clamped = clampDate(iso, lo, hi)
      expect(clampDate(clamped, lo, hi)).toBe(clamped)
      const first7 = WEEKDAYS[int(rnd, 0, 6)] as Weekday
      expect(startOfWeek(startOfWeek(iso, first7), first7)).toBe(startOfWeek(iso, first7))
      expect(endOfWeek(endOfWeek(iso, first7), first7)).toBe(endOfWeek(iso, first7))
      expect(unwrapDateResult(startOfMonth(unwrapDateResult(startOfMonth(iso, calendar)), calendar))).toBe(unwrapDateResult(startOfMonth(iso, calendar)))
      expect(unwrapDateResult(endOfMonth(unwrapDateResult(endOfMonth(iso, calendar)), calendar))).toBe(unwrapDateResult(endOfMonth(iso, calendar)))
    }
  })

  test('DT-88 tabular years: day 30 of Dhu al-Hijjah exists in exactly the eleven leap years of each 30-year cycle (2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29), for years 1–1800 in both variants', () => {
    const leapPositions = new Set([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29])
    const civil = intlCalendarSupported('islamic-civil') ? numericIn('islamic-civil') : null
    let leapYears = 0
    for (const variant of ['civil', 'tbla'] as const) {
      for (let year = 1; year <= 1800; year++) {
        const leap = leapPositions.has(year % 30)
        const start = unwrapDateResult(fromHijriTabular(year, 1, 1, variant))
        const next = unwrapDateResult(fromHijriTabular(year + 1, 1, 1, variant))
        expect(daysBetween(start, next), `${variant} ${year}`).toBe(leap ? 355 : 354)
        const day29 = unwrapDateResult(fromHijriTabular(year, 12, 29, variant))
        const day30 = fromHijriTabular(year, 12, 30, variant)
        if (leap) {
          leapYears++
          expect(day30, `${variant} ${year}`).toEqual({ ok: true, value: addDays(next, -1) })
          expect(toHijriTabular(addDays(next, -1), variant)).toMatchObject({ ok: true, value: { year, month: 12, day: 30, approximate: true } })
          // Second opinion where the runtime has one: ICU's islamic-civil agrees on the day.
          if (variant === 'civil' && civil !== null && year >= 1300) expect(intlFields(civil, addDays(next, -1)), `Intl ${year}`).toEqual({ year, month: 12, day: 30 })
        } else {
          expect(day30, `${variant} ${year}`).toMatchObject({ ok: false, error: { code: 'day-out-of-month', details: { year, month: 12, day: 30, max: 29 } } })
          expect(addDays(day29, 1)).toBe(next)
        }
        // No month other than the twelfth ever changes length: odd months 30 days, even months 29.
        expect(fromHijriTabular(year, 2, 30, variant).ok).toBe(false)
        expect(fromHijriTabular(year, 11, 30, variant).ok).toBe(true)
      }
    }
    expect(leapYears).toBe(2 * 660) // 1800 years = 60 cycles × 11
  })
})
