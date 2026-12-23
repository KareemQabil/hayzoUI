/**
 * Columns: what a developer writes, how a canonical value is shown, and what an export writes.
 * Pure functions of their arguments. Parsing and formatting come from @hayzo/arabic; nothing is re-implemented here.
 *
 * Every value is canonical: money is an integer of minor units, a date is `YYYY-MM-DD`, a phone is E.164. Showing it
 * in other digits or another calendar never changes it, and a value that cannot be formatted is shown as it is
 * rather than hidden, corrected or thrown.
 */
import type { ReactNode } from 'react'
import { stripBidiControls, type DisplayNumerals } from '@hayzo/arabic'
import { resolveDateLocale, tryFormatDate, type CalendarId } from '@hayzo/arabic/date'
import { formatMoney, getCurrency, money, MONEY_LOCALES, plainArabicSymbol, toDecimalString, type MoneyLocale } from '@hayzo/arabic/money'
import { formatNumber } from '@hayzo/arabic/number'
import { formatPhone } from '@hayzo/arabic/phone'
import type { ColumnDef } from '@hayzo/headless/table'
import { isArabicLocale } from '../../internal/locale'

/**
 * `text` mixed-script text · `code` an identifier (invoice number, SKU): a left-to-right island, never re-digited ·
 * `number` a number or an exact decimal string · `money` integer minor units · `date` ISO `YYYY-MM-DD` ·
 * `phone` E.164 · `boolean`.
 */
export type DataGridColumnType = 'text' | 'code' | 'number' | 'money' | 'date' | 'phone' | 'boolean'

export interface DataGridCellContext {
  value: unknown
  /** The value as the grid would show it. */
  text: string
  /** Put this on anything focusable you render, so Tab stops at it only while its cell is the active one. */
  tabIndex: 0 | -1
}

export interface DataGridColumn<R> extends Omit<ColumnDef<R>, 'accessor' | 'type' | 'pin'> {
  /** Default: `row[key]`. */
  accessor?: (row: R) => unknown
  /** Default `text`. */
  type?: DataGridColumnType
  /** ISO 4217 code of a `money` column. Default: the scope's currency. */
  currency?: string
  /** Calendar a `date` column is shown in. Default: the scope's. The value stays Gregorian ISO. */
  calendar?: CalendarId
  /** Digits after the decimal mark of a `number` column. Rounds what is shown, never the value. Default: every digit. */
  fractionDigits?: number
  /** Adds the percent sign to a `number` column. The value is shown as it is, not multiplied. */
  percent?: boolean
  /** This column names the row for assistive technology. Default: the first text column. */
  rowHeader?: boolean
  /** Where the column starts out pinned; the user can change it. */
  pin?: 'start' | 'end'
  /** Custom content. Sorting, search and export keep using the value. */
  cell?: (row: R, context: DataGridCellContext) => ReactNode
}

export interface DataGridFormat {
  locale: string
  numerals: DisplayNumerals
  calendar: CalendarId
  /** Currency of money columns that do not state one; undefined when the region has none on record. */
  currency: string | undefined
}

export class DataGridError extends Error {
  readonly name = 'DataGridError'
  constructor(readonly code: 'MISSING_CURRENCY' | 'UNKNOWN_CURRENCY', message: string) {
    super(message)
  }
}

export const isNumericColumn = (column: Pick<DataGridColumn<never>, 'type'>): boolean => column.type === 'number' || column.type === 'money'

const isEmpty = (value: unknown): boolean => value === null || value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value))

export function readCell<R>(column: DataGridColumn<R>, row: R): unknown {
  return column.accessor ? column.accessor(row) : (row as Record<string, unknown> | null)?.[column.key]
}

export function columnCurrency(column: Pick<DataGridColumn<never>, 'key' | 'currency'>, format: Pick<DataGridFormat, 'currency'>): string {
  const code = column.currency ?? format.currency
  if (code === undefined) {
    throw new DataGridError('MISSING_CURRENCY', `DataGrid: money column "${column.key}" has no currency, and the region of this scope has none on record. Add currency: 'EGP' (an ISO 4217 code) to the column. — عمود المبالغ «${column.key}» بلا عملة: أضف currency إلى العمود.`)
  }
  if (!getCurrency(code)) {
    throw new DataGridError('UNKNOWN_CURRENCY', `DataGrid: currency "${code}" of column "${column.key}" is not in the currency table, so its minor digits are unknown. Use a code from @hayzo/arabic/money. — العملة «${code}» غير معروفة.`)
  }
  return code
}

/** The unit written once in the header instead of in every cell: «ج.م», «EGP». */
export function columnUnit<R>(column: DataGridColumn<R>, format: DataGridFormat): string | null {
  if (column.type !== 'money') return null
  const record = getCurrency(columnCurrency(column, format))!
  return isArabicLocale(format.locale) ? plainArabicSymbol(record.symbol.ar) : record.symbol.en
}

export interface DataGridText {
  text: string
  /** Direction of the island the text sits in; null for free text, which carries its own runs. */
  dir: 'ltr' | 'rtl' | null
}

const ALM = '\u061c'

/**
 * A formatted value and its direction. Arabic-Indic numbers in Arabic keep their sign on the right, as formatMoney
 * writes it, so an amount and a plain number in neighbouring columns agree; Latin numbers are left-to-right.
 */
export function formatCell<R>(column: DataGridColumn<R>, value: unknown, format: DataGridFormat): DataGridText {
  if (isEmpty(value)) return { text: '', dir: null }
  const { numerals, locale } = format
  const arabicNumber = numerals === 'arab' && isArabicLocale(locale)
  const numberDir = arabicNumber ? 'rtl' : 'ltr'
  try {
    switch (column.type) {
      case 'money': {
        const amount = money(typeof value === 'string' ? BigInt(value) : (value as number | bigint), columnCurrency(column, format))
        if ((MONEY_LOCALES as readonly string[]).includes(locale)) return { text: formatMoney(amount, { locale: locale as MoneyLocale, numerals, symbol: 'none' }), dir: numberDir }
        return signed(formatNumber(toDecimalString(amount), { numerals }), numberDir)
      }
      case 'number': {
        const digits = column.fractionDigits
        const options = { numerals, percent: column.percent }
        return signed(formatNumber(value as number | string, digits === undefined ? options : { ...options, minFractionDigits: digits, maxFractionDigits: digits, rounding: 'halfExpand' as const }), numberDir)
      }
      case 'date': {
        const known = resolveDateLocale(locale)
        const shown = known.ok ? tryFormatDate(String(value), { calendar: column.calendar ?? format.calendar, locale: known.value, numerals, style: 'medium', isolate: false }) : null
        // No regional pattern on record: the ISO date itself, never a guessed one.
        return shown?.ok ? { text: shown.value, dir: isArabicLocale(locale) ? 'rtl' : 'ltr' } : { text: String(value), dir: 'ltr' }
      }
      case 'phone':
        return { text: formatPhone(String(value), { numerals }), dir: 'ltr' }
      case 'code':
        return { text: String(value), dir: 'ltr' }
      default:
        return { text: String(value), dir: null }
    }
  } catch (error) {
    if (error instanceof DataGridError) throw error
    return { text: String(value), dir: 'ltr' }
  }
}

const signed = (text: string, dir: 'ltr' | 'rtl'): DataGridText => ({ text: dir === 'rtl' && text.startsWith('-') ? ALM + text : text, dir })

/** The value an export writes: Latin digits, plain decimals, ISO dates, E.164. Empty is an empty string. */
export function canonicalCell<R>(column: DataGridColumn<R>, value: unknown, format: Pick<DataGridFormat, 'currency'>): string {
  if (isEmpty(value)) return ''
  if (column.type === 'money') {
    const currency = columnCurrency(column, format)
    try {
      return toDecimalString(money(typeof value === 'string' ? BigInt(value) : (value as number | bigint), currency))
    } catch {
      return String(value)
    }
  }
  if (column.type === 'number') {
    try {
      return formatNumber(value as number | string, { grouping: false })
    } catch {
      return String(value)
    }
  }
  return String(value)
}

/** What a reader sees, as plain text: the isolates and marks the grid adds for the screen never reach a file. */
export function displayCell<R>(column: DataGridColumn<R>, value: unknown, format: DataGridFormat, yesNo: { yes: string; no: string }): string {
  if (isEmpty(value)) return ''
  if (column.type === 'boolean') return typeof value === 'boolean' ? (value ? yesNo.yes : yesNo.no) : String(value)
  const { text, dir } = formatCell(column, value, format)
  return dir === null ? text : stripBidiControls(text).text
}

/**
 * How wide a numeric column's numbers get, in digits. The recipe gives every number of the column this width and
 * sets it flush right inside it, so the column sits at the inline end and units still line up under units — in RTL
 * too, where the inline end is the left and flushing there would break the place values.
 */
export function numericWidth<R>(column: DataGridColumn<R>, rows: readonly R[], format: DataGridFormat): { digits: number; negative: boolean } {
  let integer = 1
  let fraction = 0
  let negative = false
  for (const row of rows) {
    const value = readCell(column, row)
    if (isEmpty(value)) continue
    const text = String(value)
    const minus = text.charCodeAt(0) === 0x2d
    if (minus) negative = true
    const point = text.indexOf('.')
    const whole = (point < 0 ? text.length : point) - (minus ? 1 : 0)
    if (whole > integer) integer = whole
    if (point >= 0 && text.length - point - 1 > fraction) fraction = text.length - point - 1
  }
  if (column.type === 'money') {
    fraction = getCurrency(columnCurrency(column, format))!.minorDigits
    integer = Math.max(1, integer - fraction)
  } else if (column.fractionDigits !== undefined) fraction = column.fractionDigits
  const digits = integer + Math.floor((integer - 1) / 3) + (fraction > 0 ? fraction + 1 : 0) + (negative ? 1 : 0) + (column.percent ? 1 : 0)
  return { digits: Math.min(digits, 32), negative }
}

/**
 * A total as a value of some column: a count is a plain number whatever it counts, an average of plain numbers is
 * shown to two places, and the noise of binary addition (0.1 + 0.2) is not part of a total.
 */
export function totalCell<R>(column: DataGridColumn<R>, total: number): { column: DataGridColumn<R>; value: number } {
  if (column.aggregate === 'count') return { column: { key: column.key, header: column.header, type: 'number' }, value: total }
  if (column.type === 'money') return { column, value: total }
  return { column: column.aggregate === 'avg' ? { ...column, fractionDigits: column.fractionDigits ?? 2 } : column, value: Number(total.toPrecision(15)) }
}

/** The engine's column: phones and codes are text to it, so the global search reads them (and matches by digits). */
export function engineColumn<R>(column: DataGridColumn<R>, { pin = null, hidden = false, scale = 1, resized = false }: { pin?: 'start' | 'end' | null; hidden?: boolean; scale?: number; resized?: boolean } = {}): ColumnDef<R> {
  const { type = 'text', width, flex, minWidth } = column
  const { cell: _cell, currency: _currency, calendar: _calendar, fractionDigits: _fractionDigits, percent: _percent, rowHeader: _rowHeader, ...rest } = column
  const least = minWidth ?? (width === undefined && !resized ? Math.round(MIN_WIDTH[type] * scale) : undefined)
  const def: ColumnDef<R> = { ...rest, type: type === 'phone' || type === 'code' ? 'text' : type, accessor: (row) => readCell(column, row) }
  // No width stated: a share of the space there is, and never narrower than such a value usually needs.
  if (width === undefined && flex === undefined) def.flex = 1
  if (least !== undefined) def.minWidth = least
  if (pin) def.pin = pin
  else delete def.pin
  // A match in a column nobody sees looks like a wrong result.
  if (hidden) def.filterable = false
  return def
}

const MIN_WIDTH: Readonly<Record<DataGridColumnType, number>> = { text: 160, code: 160, number: 110, money: 160, date: 130, phone: 180, boolean: 100 }
