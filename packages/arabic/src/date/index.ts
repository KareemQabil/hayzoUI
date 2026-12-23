/**
 * @hayzo/arabic/date — calendar dates that are not JS Dates.
 *
 *   import { formatDate, parseDateText, toHijri } from '@hayzo/arabic/date'
 *
 *   formatDate('2026-11-11')                       // ⁧11 نوفمبر 2026⁩ (isolated, safe in any paragraph)
 *   toHijri('2026-11-11')                          // { ok: true, value: { year: 1448, month: 6, day: 1, … } }
 *   parseDateText('٣/٤/٢٠٢٦', { locale: 'ar-EG' }) // value.iso === '2026-04-03'
 *
 * See README.md for the full API, invariants and limits.
 */
export { DateError, dateIssue, unwrap as unwrapDateResult } from './errors'
export type { DateErrorCode, DateIssue, DateMessage, DateResult } from './errors'
export * from './iso'
export * from './hijri'
export * from './calendar'
export { assertDateLocale, DATE_LOCALES, eraName, monthName, monthNames, resolveDateLocale, weekdayNames } from './names'
export type { DateLocale, MonthNameWidth, WeekdayNameWidth } from './names'
export * from './week'
export * from './format'
export * from './parse'
export * from './segments'
