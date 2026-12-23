/**
 * arabic.date.parse — reading a date a person typed.
 *
 * Contract
 *   - Digits: Latin (0-9), Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹), mixed freely.
 *   - Separators: "/", "-", ".", the Arabic comma "،" and spaces (also U+00A0 / U+202F), with optional spaces
 *     around them. Invisible bidi controls are ignored, so text copied from `formatDate` reads back.
 *   - An era mark may follow the date and names the calendar: «هـ» / «هجري» / AH, «م» / «ميلادي» / AD / CE.
 *   - The year has four digits. Two digits are accepted only with an explicit `pivotYear`.
 *   - Day/month order is never guessed. It is pinned by `order`, or by `locale` (ar-EG, ar-SA: day first;
 *     en-US: month first). A four-digit first group is always read as year-month-day. When the order is not
 *     pinned and two readings are real, different dates, the result is `ambiguous-order` with both readings.
 *   - Nothing is corrected: `31/04/2026` is an error (`day-out-of-month`), not 1 May.
 *   - Empty input is `{ ok: true, value: null }`: empty is a value, not an error.
 */
import { normalizeDigits, stripBidiControls } from '../digits'
import { calendarRange, daysInMonth, fromCalendarDate, isCalendarId, maxDayOfCalendar, type CalendarId } from './calendar'
import { DateError, dateIssue, type DateIssue } from './errors'
import { NUMERIC_ORDER_AR } from './generated/calendar-data'
import type { IsoDate } from './iso'
import { assertDateLocale, languageOf, type DateLocale } from './names'

export type DateOrder = 'dmy' | 'mdy' | 'ymd'

export interface ParseDateOptions {
  /** The calendar the typed numbers are in. Default `gregory`, unless the text carries an era mark. */
  calendar?: CalendarId
  /** Pins the field order. Wins over `locale`. */
  order?: DateOrder
  /** Pins the field order to the locale's numeric date order when `order` is not given. */
  locale?: DateLocale
  /**
   * Enables two-digit years: the latest year a two-digit year may mean. The window is the hundred years ending
   * at it — `pivotYear: 2049` reads 26 as 2026 and 50 as 1950. In the calendar being parsed (Hijri: e.g. 1460).
   */
  pivotYear?: number
}

/** One way to read the text. */
export interface DateReading {
  order: DateOrder
  calendar: CalendarId
  /** Year, month and day as typed, in `calendar`. */
  year: number
  month: number
  day: number
  /** The canonical value. */
  iso: IsoDate
}

/** `year-looks-hijri`: read as Gregorian, but the year (1300–1500) is far more likely a Hijri year. */
export type DateHint = 'year-looks-hijri'

export interface ParsedDate extends DateReading {
  /** Every valid reading. More than one only when they name the same day (11/11/2026). */
  readings: readonly DateReading[]
  /** Non-blocking observations. The value is not changed by them. */
  hints: readonly DateHint[]
}

export interface ParseDateIssue extends DateIssue {
  /** `ambiguous-order`: the real dates the text can mean. Empty for other codes. */
  readings: readonly DateReading[]
  /** Valid readings under an order other than the pinned one — "did you mean". Never applied automatically. */
  suggestions: readonly DateReading[]
}

export type ParseDateResult = { ok: true; value: ParsedDate | null } | { ok: false; error: ParseDateIssue }

const SEP = String.raw`(?:\s*[/\-.\u060c]\s*|\s+)`
const BODY = new RegExp(String.raw`^(\d+)${SEP}(\d+)${SEP}(\d+)(?:\s*(\S.*))?$`, 's')
const ALLOWED = /[0-9/\-.\u060c\s]/

const ERA = new Map<string, CalendarId>([
  ['ه', 'islamic-umalqura'],
  ['هجري', 'islamic-umalqura'],
  ['هجرية', 'islamic-umalqura'],
  ['هجريا', 'islamic-umalqura'],
  ['ah', 'islamic-umalqura'],
  ['م', 'gregory'],
  ['ميلادي', 'gregory'],
  ['ميلادية', 'gregory'],
  ['ميلاديا', 'gregory'],
  ['ad', 'gregory'],
  ['ce', 'gregory'],
])

/** Era text without tatweel, dots, tanween and spaces: «هـ.» → «ه», "A.H." → "ah". */
function eraKey(text: string): string {
  return text.replace(/[\u0640\u064b-\u0652.\s]/g, '').toLowerCase()
}

function localeOrder(locale: DateLocale): DateOrder {
  if (languageOf(assertDateLocale(locale)) === 'en') return 'mdy'
  return NUMERIC_ORDER_AR[0] === 'day' ? 'dmy' : 'mdy'
}

function bad(code: Parameters<typeof dateIssue>[0], details: Record<string, string | number | null>, extra: Partial<ParseDateIssue> = {}): ParseDateResult {
  return { ok: false, error: { ...dateIssue(code, details), readings: [], suggestions: [], ...extra } }
}

interface Attempt {
  reading: DateReading | null
  issue: DateIssue | null
  /** How far validation got: a later failure is the more useful one to report. */
  rank: number
}

function attempt(order: DateOrder, groups: readonly [string, string, string], calendar: CalendarId, pivot: number | null): Attempt {
  const yearText = order === 'ymd' ? groups[0] : groups[2]
  const monthText = order === 'ymd' ? groups[1] : order === 'dmy' ? groups[1] : groups[0]
  const dayText = order === 'ymd' ? groups[2] : order === 'dmy' ? groups[0] : groups[1]
  const no = (rank: number, issue: DateIssue): Attempt => ({ reading: null, issue, rank })

  let year: number
  if (yearText.length === 4) year = Number(yearText)
  else if (yearText.length === 2 && pivot !== null) year = pivot - ((((pivot - Number(yearText)) % 100) + 100) % 100)
  else return no(0, dateIssue('invalid-year', { value: yearText, order }))
  if (monthText.length > 2 || dayText.length > 2) return no(0, dateIssue('invalid-format', { order }))

  const month = Number(monthText)
  const day = Number(dayText)
  if (month < 1 || month > 12) return no(1, dateIssue('invalid-month', { month, order }))
  const dayMax = maxDayOfCalendar(calendar)
  if (day < 1 || day > dayMax) return no(2, dateIssue('invalid-day', { day, max: dayMax, order }))
  const range = calendarRange(calendar)
  const max = daysInMonth(calendar, year, month)
  if (max === null) {
    const hint = calendar === 'islamic-umalqura' && year >= 1800 && year <= 2200 ? 'year-looks-gregorian' : null
    return no(3, dateIssue('out-of-range', { calendar, min: `${range.firstYear} (${range.min})`, max: `${range.lastYear} (${range.max})`, year, order, hint }))
  }
  if (day > max) return no(3, dateIssue('day-out-of-month', { year, month, day, max, order }))
  const iso = fromCalendarDate({ calendar, year, month, day })
  if (!iso.ok) return no(3, { ...iso.error, details: { ...iso.error.details, order } })
  return { reading: { order, calendar, year, month, day, iso: iso.value }, issue: null, rank: 4 }
}

/**
 * Reads a typed date. Never throws for anything a person can type; throws `DateError('invalid-argument')` only
 * for a bad option.
 *
 *   parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' })   → value.iso '2026-04-03'
 *   parseDateText('03/04/2026')                       → error.code 'ambiguous-order', two readings
 *   parseDateText('2026-11-11')                       → value.iso '2026-11-11' (year first is unambiguous)
 *   parseDateText('1/9/1447 هـ', { order: 'dmy' })    → value.iso '2026-02-18', value.calendar 'islamic-umalqura'
 */
export function parseDateText(input: string, options: ParseDateOptions = {}): ParseDateResult {
  if (options.order !== undefined && options.order !== 'dmy' && options.order !== 'mdy' && options.order !== 'ymd') {
    throw new DateError(dateIssue('invalid-argument', { name: 'order', value: String(options.order), expected: 'dmy | mdy | ymd' }))
  }
  if (options.calendar !== undefined && !isCalendarId(options.calendar)) {
    throw new DateError(dateIssue('unsupported-calendar', { value: String(options.calendar) }))
  }
  const pivot = options.pivotYear ?? null
  if (pivot !== null && (!Number.isInteger(pivot) || pivot < 100 || pivot > 9999)) {
    throw new DateError(dateIssue('invalid-argument', { name: 'pivotYear', value: String(pivot), expected: 'a four-digit year such as 2049 or 1460' }))
  }
  const pinned = options.order ?? (options.locale !== undefined ? localeOrder(options.locale) : null)

  const text = normalizeDigits(stripBidiControls(String(input ?? '')).text).text.trim()
  if (text === '') return { ok: true, value: null }

  const m = BODY.exec(text)
  const eraText = m?.[4] ?? null
  const eraCalendar = eraText === null ? null : (ERA.get(eraKey(eraText)) ?? null)
  if (!m || (eraText !== null && eraCalendar === null)) {
    // Say which character is the stranger, if there is one; otherwise the shape is wrong.
    const scan = m && eraText !== null ? eraText : text
    for (const ch of scan) if (!ALLOWED.test(ch)) return bad('invalid-character', { char: ch })
    return bad('invalid-format', {})
  }
  const groups = [m[1] as string, m[2] as string, m[3] as string] as const

  if (eraCalendar !== null && options.calendar !== undefined && options.calendar !== eraCalendar) {
    return bad('calendar-mismatch', { typed: eraCalendar, expected: options.calendar })
  }
  const calendar = options.calendar ?? eraCalendar ?? 'gregory'

  const odd = groups.find((g) => g.length === 3 || g.length > 4)
  if (odd !== undefined) return bad('invalid-year', { value: odd })
  const four = groups.map((g, i) => (g.length === 4 ? i : -1)).filter((i) => i >= 0)
  if (four.length > 1 || four[0] === 1) return bad('invalid-format', {})

  let candidates: DateOrder[]
  let others: DateOrder[] = []
  if (four[0] === 0) {
    candidates = ['ymd']
  } else if (four[0] === 2) {
    candidates = pinned === 'dmy' || pinned === 'mdy' ? [pinned] : ['dmy', 'mdy']
    others = pinned === 'dmy' ? ['mdy'] : pinned === 'mdy' ? ['dmy'] : []
  } else {
    if (pivot === null) {
      const yearGroup = pinned === 'ymd' ? groups[0] : pinned !== null ? groups[2] : text
      return bad('two-digit-year', { value: yearGroup })
    }
    candidates = pinned !== null ? [pinned] : ['dmy', 'mdy', 'ymd']
    others = pinned !== null ? (['dmy', 'mdy', 'ymd'] as DateOrder[]).filter((o) => o !== pinned) : []
  }

  const attempts = candidates.map((order) => attempt(order, groups, calendar, pivot))
  const readings = attempts.flatMap((a) => (a.reading ? [a.reading] : []))
  const distinct = new Set(readings.map((r) => r.iso))

  if (distinct.size > 1) return bad('ambiguous-order', {}, { readings })

  const first = readings[0]
  if (first !== undefined) {
    const hints: DateHint[] = eraCalendar === null && calendar === 'gregory' && first.year >= 1300 && first.year <= 1500 ? ['year-looks-hijri'] : []
    return { ok: true, value: { ...first, readings, hints } }
  }

  // No valid reading: report the attempt that got furthest, and offer what the other orders would give.
  let worst = attempts[0] as Attempt
  for (const a of attempts) if (a.rank > worst.rank) worst = a
  const suggestions = others.flatMap((order) => {
    const r = attempt(order, groups, calendar, pivot).reading
    return r ? [r] : []
  })
  return { ok: false, error: { ...(worst.issue as DateIssue), readings: [], suggestions } }
}
