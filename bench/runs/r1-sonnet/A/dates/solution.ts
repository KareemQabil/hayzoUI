// The calendar and digits are pinned explicitly: the defaults for "ar-SA"
// differ between engines and versions.
function arabicFormatter(calendar: "gregory" | "islamic-umalqura"): Intl.DateTimeFormat {
  const formatter = new Intl.DateTimeFormat(`ar-SA-u-ca-${calendar}-nu-arab`, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    // Dates are built at UTC midnight, so the user's time zone cannot shift the day.
    timeZone: "UTC",
  });
  // An engine without the calendar silently substitutes another one.
  if (formatter.resolvedOptions().calendar !== calendar) {
    throw new Error(`Calendar not supported by this runtime: ${calendar}`);
  }
  return formatter;
}

const gregorianFormatter = arabicFormatter("gregory");
const hijriFormatter = arabicFormatter("islamic-umalqura");

/** UTC midnight of the given day, or null if there is no such day. */
function toUtcDate(year: number, month: number, day: number): Date | null {
  if (year < 1) return null;
  const date = new Date(0);
  // Unlike Date.UTC, setUTCFullYear does not read years 0-99 as 1900-1999.
  date.setUTCFullYear(year, month - 1, day);
  // Out-of-range values roll over (31 April becomes 1 May), so compare back.
  const exists =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return exists ? date : null;
}

/**
 * `iso` is a calendar date, YYYY-MM-DD.
 * Throws RangeError if it is not a real date in that form.
 *
 * Umm al-Qura tables cover roughly 1882-2174 CE (1300-1600 AH). Outside that
 * range the Hijri result is an arithmetical approximation.
 */
export function formatDate(iso: string): { gregorian: string; hijri: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = match && toUtcDate(Number(match[1]), Number(match[2]), Number(match[3]));
  if (!date) throw new RangeError(`Invalid ISO date: ${JSON.stringify(iso)}`);
  return {
    gregorian: gregorianFormatter.format(date),
    hijri: hijriFormatter.format(date),
  };
}

/** Arabic-Indic (U+0660-0669) and Extended Arabic-Indic (U+06F0-06F9) digits to ASCII. */
function toAsciiDigits(text: string): string {
  // In both blocks the low four bits of the code point are the digit's value.
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) & 0xf));
}

/** Invisible direction marks that often come along with copied or typed RTL text. */
const BIDI_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

// Day, month, four-digit year. Both separators must be the same: / - . or
// U+060D (Arabic date separator). Two-digit years are ambiguous and rejected.
const DAY_MONTH_YEAR = /^(\d{1,2})\s*([/.\-\u060D])\s*(\d{1,2})\s*\2\s*(\d{4})$/;

/** Returns YYYY-MM-DD, or null. Input is Gregorian, in day/month/year order. */
export function parseDate(text: string): string | null {
  const cleaned = toAsciiDigits(text.replace(BIDI_MARKS, "")).trim();
  const match = DAY_MONTH_YEAR.exec(cleaned);
  if (!match) return null;
  const date = toUtcDate(Number(match[4]), Number(match[3]), Number(match[1]));
  return date && date.toISOString().slice(0, 10);
}
