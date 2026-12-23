import type { StubAdapter } from '../types'

/**
 * dates (95 cases, needs-review; 91 with an expected value) — STUB, waiting for @hayzo/arabic/date.
 *
 * To wire it: change `kind` to 'ready', import the functions from '@hayzo/arabic/date', and write `run` as a
 * switch over `input.operation`, returning the result in the shape of `expected` for that operation:
 *
 *   toHijri        { date }                         → { 'islamic-umalqura': { year, month, day }, 'islamic-civil': …, 'islamic-tbla': … }
 *                                                     (compare only the calendars the module supports, and say so
 *                                                     in `skip` for the rest)
 *   monthLengths   { calendar, year }               → { months: [{ month, days, starts }] }
 *   validate       { calendar, text }               → { valid } (+ the reason when the expectation states one)
 *   parseTyped     { text }                         → { readings: [{ order, date }] } — an ambiguous day/month order
 *                                                     must come back as two readings, never as one guess
 *   localDateTime  { instant, timeZones }           → { [timeZone]: 'YYYY-MM-DDTHH:mm' }
 *   format         { date, locale }                 → { long, longCodePoints, short, shortCodePoints, … }
 *   weekInfo       { region }                       → { firstDay, weekend } as ISO numbers (1 = Monday … 7 = Sunday);
 *                                                     the regions layer writes the same facts as 'sat', 'fri'
 *
 * Read before wiring: the 74 expectations tagged `source-icu` are what ICU 78.3 / CLDR 48 printed, while the
 * regional facts of the corpus are CLDR 49. Where the two differ, the case shows the difference; it does not
 * decide which is right. Only EG and SA are supported regions: a `weekInfo` or `format` case for another region
 * belongs in `skip` with reason 'needs-module', not in a guess.
 */
export const adapter: StubAdapter = {
  kind: 'stub',
  set: 'dates',
  module: 'date',
  from: '@hayzo/arabic/date',
  needs: [
    'toHijri: ISO date → { year, month, day } per Islamic calendar variant',
    'monthLengths: (calendar, year) → the twelve month lengths and Gregorian start days',
    'validate: (calendar, text) → valid or not',
    'parseTyped: typed text → every possible reading with its field order',
    'localDateTime: (instant, time zone) → local date-time',
    'format: (ISO date, locale tag with -u-ca- and -u-nu-) → long and short strings',
    'weekInfo: region → first day and weekend as ISO weekday numbers',
  ],
  notes: 'Seven operations in one set. ICU-derived expectations are CLDR 48; the corpus facts are CLDR 49.',
}
