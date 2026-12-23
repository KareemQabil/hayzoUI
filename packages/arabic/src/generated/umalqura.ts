/**
 * GENERATED FILE — do not edit by hand. Umm al-Qura (islamic-umalqura) month lengths.
 *
 * Generator: knowledge/compile/calendar.mjs
 * Corpus commit: b833d48
 * Source files (relative to the corpus data root):
 *   - calendar/tables/islamic-umalqura.json — confidence: verified; upstream: ICU4C release-78.3, @internationalized/date 3.12.4
 *
 * The table is ICU's (ICU4C release-78.3; @internationalized/date 3.12.4), not the official Umm al-Qura announcement: a published
 * date can differ by a day. Corpus verification record: compared day by day with
 * Intl.DateTimeFormat (106665 days, 0 mismatches, ICU 78.3).
 * Outside the table there is no Umm al-Qura data; callers must report "out of range".
 */
/** Confidence of the source record in the corpus. */
export const UMALQURA_CONFIDENCE = "verified" as const
/** First and last Hijri year in the table (inclusive). */
export const UMALQURA_FIRST_YEAR = 1300
export const UMALQURA_LAST_YEAR = 1600
/** Julian day number of day 0 of the count the table uses. */
export const UMALQURA_EPOCH_JDN = 1948440
/** Days from the epoch to 1 Muharram of UMALQURA_FIRST_YEAR. */
export const UMALQURA_FIRST_START_DAY = 460322
/** Gregorian dates of the first and last day in the table (ISO 8601). */
export const UMALQURA_GREGORIAN_FROM = "1882-11-12"
export const UMALQURA_GREGORIAN_TO = "2174-11-25"
/** Number of days the table covers. */
export const UMALQURA_TOTAL_DAYS = 106665
/**
 * One 12-bit mask per year as three hex digits, years in order. Bit 11 (0x800) is month 1 … bit 0 is month 12;
 * a set bit means 30 days, a clear bit 29 (the ICU encoding).
 */
export const UMALQURA_MONTH_MASKS =
  'aaad54ec96d46ea36caad5556a9792ba95d4ada55cd2d69574ab54b6a5ad4aea4f51768b6a5ad52d695b49da4d' +
  'd26d955ac9b62baa5b52ba956caae92f49762b6956acaba4bd25d92dc96d54daa5b52ba55b49b655729754b6a3' +
  '752b6556aaab52bc95d4ada55caad69574ab94baa5b52b6a5752768b745b5555a95b49da4dd26e936aaad54db2' +
  '5d52da95b4aba55b49b64b715b4ab5a55d25e92ec96d4ae996b4aba93d49da4db2ab94baa5b52ba95b2ab5555c' +
  '4bd23d91da95b4ab5a56d2b693b49b6556a9754b6a56caad555b29b92ba95d4ada55aaab595749764baa5b52b6' +
  'a56e4db25b52b6a5ad2ae92f49764b6a56acad655d49da4dd16d955aa5b52da95b4ad5956ca6e4aea4f52b6956' +
  'aaab54bd25d92ea96d4ada95b4aba55b29b54d6a97547693749b5556aa6b52ba8bd46da35caad64db26b94baa5' +
  'b52b695751768b725b52b5655b49da4ed16d8b6aa6d52da95d4ada95b4ab653729762ba95b2ab5555b25d92ec9' +
  '6d2ae956b4aba55d29d54daa9b54baa3b49ba4daaaad52da95d45ea2ec9ad556b26b94baa5d52da95b52ba8bb4' +
  '5b92da95ab4ada4ed16e8b6a56d535695d4ada8dd46da55b29d62bb15b4ab955aaaae92ec8f5276956aaad655d' +
  '29d'
