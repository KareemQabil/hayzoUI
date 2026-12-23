/**
 * arabic.date.format — a canonical date as text, in a calendar, a locale and a numbering system.
 *
 * The Arabic patterns are CLDR's (from the generated corpus table); the numeric ones carry U+200F before each
 * "/" so the fields read right-to-left (day on the right), as CLDR intends. That only works when the surrounding
 * paragraph is right-to-left: dropped into a left-to-right line, «11 نوفمبر 2026» is drawn as «11 2026 نوفمبر».
 * So by default the whole date is wrapped in a directional isolate (U+2067 … U+2069 for Arabic, U+2066 … U+2069
 * for English): it lays out the same in any paragraph and cannot reorder its neighbours. Pass `isolate: false`
 * when the text goes into an element that already sets its own direction (`<bdi>`, `dir="rtl"`), or use
 * `formatDateParts` and build the markup yourself.
 *
 * English patterns are not in the corpus; the four below are written by hand (see README).
 *
 * One deliberate difference from ICU: English text with Arabic-Indic digits (`locale: 'en-US', numerals: 'arab'`)
 * carries one U+200E between the day and the year in the worded styles, because without it the two numbers are
 * drawn in swapped order (see `keepDigitGroupsInOrder`).
 */
import { toCalendarDate, type CalendarDate, type CalendarId } from './calendar'
import { DateError, dateIssue, ok, type DateResult } from './errors'
import { DATE_PATTERNS_AR } from './generated/calendar-data'
import { weekday } from './iso'
import { assertDateLocale, eraName, languageOf, monthNames, weekdayNames, type DateLocale } from './names'

export type DateStyle = 'full' | 'long' | 'medium' | 'short'
/** Digits to draw: Latin 0-9, Arabic-Indic ٠-٩ or Extended Arabic-Indic ۰-۹. */
export type DateNumerals = 'latn' | 'arab' | 'arabext'

export interface FormatDateOptions {
  /** The calendar to show the date in. The value itself never changes. Default `gregory`. */
  calendar?: CalendarId
  /** Default `ar-EG`. */
  locale?: DateLocale
  /** Default `latn`. (CLDR's own default for ar-EG and ar-SA is `arab`; this repo treats numerals as a display preference.) */
  numerals?: DateNumerals
  /** `long` (default): 11 نوفمبر 2026. `full` adds the weekday. `short` and `medium` are numeric in Arabic. */
  style?: DateStyle
  /** Wrap the result in a directional isolate so it is stable in any paragraph. Default `true`. */
  isolate?: boolean
}

export interface DatePart {
  type: 'weekday' | 'day' | 'month' | 'year' | 'era' | 'literal'
  value: string
}

/** English patterns: written by hand, not from the corpus. `short` keeps the four-digit year on purpose. */
const DATE_PATTERNS_EN: Record<CalendarId, Record<DateStyle, string>> = {
  gregory: { full: 'EEEE, MMMM d, y', long: 'MMMM d, y', medium: 'MMM d, y', short: 'M/d/y' },
  'islamic-umalqura': { full: 'EEEE, MMMM d, y G', long: 'MMMM d, y G', medium: 'MMM d, y G', short: 'M/d/y G' },
}

const RLI = '\u2067'
const LRI = '\u2066'
const PDI = '\u2069'
const LRM = '\u200e'

const ZERO: Record<DateNumerals, number> = { latn: 0x30, arab: 0x0660, arabext: 0x06f0 }

function digits(text: string, numerals: DateNumerals): string {
  if (numerals === 'latn') return text
  const zero = ZERO[numerals]
  let out = ''
  for (let i = 0; i < text.length; i++) out += String.fromCharCode(zero + text.charCodeAt(i) - 0x30)
  return out
}

const PATTERN_LETTERS = 'dMyGE'

function render(pattern: string, date: CalendarDate, iso: string, locale: DateLocale, numerals: DateNumerals): DatePart[] {
  const parts: DatePart[] = []
  const literal = (value: string) => {
    const last = parts[parts.length - 1]
    if (last && last.type === 'literal') last.value += value
    else parts.push({ type: 'literal', value })
  }
  let i = 0
  while (i < pattern.length) {
    const ch = pattern.charAt(i)
    if (!PATTERN_LETTERS.includes(ch)) {
      literal(ch)
      i++
      continue
    }
    let n = 1
    while (pattern.charAt(i + n) === ch) n++
    i += n
    if (ch === 'd') parts.push({ type: 'day', value: digits(String(date.day).padStart(n, '0'), numerals) })
    else if (ch === 'y') parts.push({ type: 'year', value: digits(String(date.year), numerals) })
    else if (ch === 'G') parts.push({ type: 'era', value: eraName(date.calendar, locale) })
    else if (ch === 'E') parts.push({ type: 'weekday', value: weekdayNames(locale, n >= 4 ? 'wide' : 'short')[weekday(iso)] })
    else if (n <= 2) parts.push({ type: 'month', value: digits(String(date.month).padStart(n, '0'), numerals) })
    else parts.push({ type: 'month', value: monthNames(date.calendar, locale, n === 3 ? 'abbreviated' : 'wide')[date.month - 1] as string })
  }
  return parts
}

const ARABIC_INDIC_NUMBER = /^[\u0660-\u0669]+$/
/** One separator of bidi class CS between two numbers joins them into a single run (UAX #9, W4): no mark needed. */
const JOINING_SEPARATOR = /^[/.,:\u00a0\u202f]$/

/**
 * English text drawn with Arabic-Indic digits: «February ٣, ٢٠٢٦». Those digits are bidi class AN, and UAX #9
 * (rule N1) resolves the ", " between two AN runs as right-to-left, so the day and the year swap places on
 * screen — «February ٢٠٢٦ ,٣» — in any paragraph and inside any isolate. One U+200E at the end of such a literal
 * keeps it left-to-right and the fields in reading order. Latin and Extended Arabic-Indic digits (class EN) do
 * not need it, and neither does Arabic text, whose fields are meant to run right-to-left.
 */
function keepDigitGroupsInOrder(parts: DatePart[]): void {
  for (let i = 1; i < parts.length - 1; i++) {
    const part = parts[i] as DatePart
    if (part.type !== 'literal' || JOINING_SEPARATOR.test(part.value)) continue
    if (ARABIC_INDIC_NUMBER.test((parts[i - 1] as DatePart).value) && ARABIC_INDIC_NUMBER.test((parts[i + 1] as DatePart).value)) part.value += LRM
  }
}

function settings(options: FormatDateOptions) {
  const locale = assertDateLocale(options.locale ?? 'ar-EG')
  const calendar = options.calendar ?? 'gregory'
  const style = options.style ?? 'long'
  const numerals = options.numerals ?? 'latn'
  if (style !== 'full' && style !== 'long' && style !== 'medium' && style !== 'short') {
    throw new DateError(dateIssue('invalid-argument', { name: 'style', value: String(style), expected: 'full | long | medium | short' }))
  }
  if (numerals !== 'latn' && numerals !== 'arab' && numerals !== 'arabext') {
    throw new DateError(dateIssue('invalid-argument', { name: 'numerals', value: String(numerals), expected: 'latn | arab | arabext' }))
  }
  return { locale, calendar, style, numerals }
}

/**
 * The typed pieces of a formatted date, in logical (reading) order and without isolates — for a renderer that
 * wants one element per field. `out-of-range` when the calendar has no data for the date.
 */
export function formatDateParts(iso: string, options: FormatDateOptions = {}): DateResult<DatePart[]> {
  const { locale, calendar, style, numerals } = settings(options)
  const date = toCalendarDate(iso, calendar)
  if (!date.ok) return date
  const pattern = languageOf(locale) === 'ar' ? DATE_PATTERNS_AR[calendar][style] : DATE_PATTERNS_EN[calendar][style]
  const parts = render(pattern, date.value, iso, locale, numerals)
  if (languageOf(locale) === 'en' && numerals === 'arab') keepDigitGroupsInOrder(parts)
  return ok(parts)
}

/**
 * Non-throwing `formatDate`: the only data-dependent failure is `out-of-range` (a Hijri view of a date the
 * Umm al-Qura table does not cover).
 */
export function tryFormatDate(iso: string, options: FormatDateOptions = {}): DateResult<string> {
  const parts = formatDateParts(iso, options)
  if (!parts.ok) return parts
  let text = ''
  for (const p of parts.value) text += p.value
  if (options.isolate === false) return ok(text)
  // The resolved locale, not the tag as passed: 'en-us' and 'en_US' are en-US and must get the LTR isolate too.
  return ok((languageOf(assertDateLocale(options.locale ?? 'ar-EG')) === 'ar' ? RLI : LRI) + text + PDI)
}

/**
 * A date as display text. Zero configuration gives Arabic (Egypt), Gregorian, Latin digits, long style, wrapped
 * in a directional isolate:
 *
 *   formatDate('2026-11-11')                                              → ⁧11 نوفمبر 2026⁩
 *   formatDate('2026-11-11', { calendar: 'islamic-umalqura', numerals: 'arab' })  → ⁧١ جمادى الآخرة ١٤٤٨ هـ⁩
 *   formatDate('2026-11-11', { locale: 'en-US', style: 'full' })           → ⁦Wednesday, November 11, 2026⁩
 *
 * Throws `DateError` for an invalid date, an unsupported locale or calendar, and `out-of-range` when the Hijri
 * view cannot express the date. Use `tryFormatDate` where the date may fall outside 1300–1600 AH.
 */
export function formatDate(iso: string, options: FormatDateOptions = {}): string {
  const r = tryFormatDate(iso, options)
  if (!r.ok) throw new DateError(r.error)
  return r.value
}
