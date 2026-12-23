const FULL_DATE: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  // A calendar date is held as UTC midnight and must be read back in UTC.
  timeZone: 'UTC',
}

const gregorianFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-arab', FULL_DATE)
const hijriFormat = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', FULL_DATE)

// Used only to read the Hijri year as a number, for the range check.
const hijriYearFormat = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', {
  year: 'numeric',
  timeZone: 'UTC',
})

// The Umm al-Qura tables cover these Hijri years (about 1882 to 2174 CE).
// Outside them, Intl silently switches to an arithmetic approximation.
const FIRST_HIJRI_YEAR = 1300
const LAST_HIJRI_YEAR = 1600

/** UTC midnight of the given day, or null if there is no such day. */
function utcDate(year: number, month: number, day: number): Date | null {
  const date = new Date(0)
  // Unlike Date.UTC, this does not read years 0-99 as 1900-1999.
  date.setUTCFullYear(year, month - 1, day)
  const isSameDay =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  return isSameDay ? date : null
}

/**
 * `iso` is a calendar date, YYYY-MM-DD.
 *
 * Throws RangeError if it is not a real date, or if it falls outside the
 * Umm al-Qura tables, where there is no official Hijri date to show.
 */
export function formatDate(iso: string): { gregorian: string; hijri: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const date = match && utcDate(Number(match[1]), Number(match[2]), Number(match[3]))
  if (!date) {
    throw new RangeError(`Not a calendar date (YYYY-MM-DD): ${iso}`)
  }

  // A runtime without this calendar would fall back to another one.
  if (hijriFormat.resolvedOptions().calendar !== 'islamic-umalqura') {
    throw new Error('This runtime does not support the Umm al-Qura calendar')
  }

  const hijriYear = Number.parseInt(
    hijriYearFormat.formatToParts(date).find((part) => part.type === 'year')?.value ?? '',
    10,
  )
  if (!(hijriYear >= FIRST_HIJRI_YEAR && hijriYear <= LAST_HIJRI_YEAR)) {
    throw new RangeError(`Date is outside the Umm al-Qura calendar: ${iso}`)
  }

  return {
    gregorian: gregorianFormat.format(date),
    hijri: hijriFormat.format(date),
  }
}

// Invisible direction marks that come along with pasted text.
const DIRECTION_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

// Arabic-Indic (U+0660-U+0669) and Extended Arabic-Indic (U+06F0-U+06F9).
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g

// Day, month, four-digit year. The separator is / - . or the Arabic date
// separator (U+060D), and must be the same both times.
const DAY_MONTH_YEAR = /^(\d{1,2})\s*([/.\u060D-])\s*(\d{1,2})\s*\2\s*(\d{4})$/

/** Returns YYYY-MM-DD, or null. The text is a Gregorian day/month/year. */
export function parseDate(text: string): string | null {
  const normalized = text
    .replace(DIRECTION_MARKS, '')
    // The low four bits of both digit blocks are the digit's value.
    .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf))
    .trim()

  const match = DAY_MONTH_YEAR.exec(normalized)
  if (!match) return null

  const [, day, , month, year] = match
  // There is no year 0 on the calendar people write.
  if (Number(year) === 0 || !utcDate(Number(year), Number(month), Number(day))) return null

  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}
