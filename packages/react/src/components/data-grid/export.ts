/**
 * Rows as text for a spreadsheet or another system. Pure, except `downloadDataGridFile`.
 *
 * Default is CANONICAL: Latin digits, plain decimals with no grouping, ISO dates, E.164 phones — what a machine can
 * read back. `values: 'display'` writes what the reader sees instead.
 */
import { canonicalCell, columnUnit, columnCurrency, displayCell, readCell, type DataGridColumn, type DataGridFormat } from './columns'

export interface DataGridExportOptions {
  /** `canonical` (default) for machines, `display` for people. */
  values?: 'canonical' | 'display'
  /** A first line with the column headers. Default: true for CSV, false for copied TSV. */
  headers?: boolean
  /**
   * Start with U+FEFF, without which Excel reads a UTF-8 file in the system's own encoding and Arabic turns into
   * «Ø£Ø­…». Default: true for a downloaded file, false for a string.
   */
  bom?: boolean
  /**
   * Free text that begins with = + - @ is run by Excel as a formula. `guard` (default) writes an apostrophe before
   * it; `keep` writes it untouched, for a file no spreadsheet will open. In a typed column a real number, amount or
   * phone is never touched, only a value that is none of these.
   */
  formulas?: 'guard' | 'keep'
}

export interface DataGridExportSource<R> {
  rows: readonly R[]
  columns: readonly DataGridColumn<R>[]
  format: DataGridFormat
  yes: string
  no: string
}

const BOM = '\ufeff'
const FORMULA = /^[=+\-@\t\r]/
/** «-1234.50», «+201012345678», «-١٬٢٣٤٫٥٪»: begins like a formula and is only a number. */
const PLAIN_NUMBER = /^[+-]?[\p{Nd}\p{Zs}.,٫٬%٪()-]*(?:[eE][+-]?\d+)?$/u

function serialize<R>(source: DataGridExportSource<R>, separator: ',' | '\t', options: DataGridExportOptions, headersByDefault: boolean): string {
  const { rows, columns, format } = source
  const { values = 'canonical', headers = headersByDefault, bom = false, formulas = 'guard' } = options
  const needsQuotes = separator === ',' ? /[",\r\n]/ : /["\t\r\n]/
  const field = (text: string, free: boolean) => {
    const safe = formulas === 'guard' && FORMULA.test(text) && (free || !PLAIN_NUMBER.test(text)) ? `'${text}` : text
    return needsQuotes.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const free = columns.map((column) => column.type === undefined || column.type === 'text' || column.type === 'code')
  const lines: string[] = []
  if (headers) {
    // An amount without its currency is not a value: the code (or the symbol a reader saw) goes in the heading.
    lines.push(columns.map((column) => field(column.type === 'money' ? `${column.header} (${values === 'display' ? columnUnit(column, format) : columnCurrency(column, format)})` : column.header, true)).join(separator))
  }
  for (const row of rows) {
    lines.push(columns.map((column, i) => field(values === 'display' ? displayCell(column, readCell(column, row), format, source) : canonicalCell(column, readCell(column, row), format), free[i]!)).join(separator))
  }
  return (bom ? BOM : '') + lines.join('\r\n')
}

/** RFC 4180 CSV. */
export function dataGridToCsv<R>(source: DataGridExportSource<R>, options: DataGridExportOptions = {}): string {
  return serialize(source, ',', options, true)
}

/** Tab-separated text, as spreadsheets paste it. */
export function dataGridToTsv<R>(source: DataGridExportSource<R>, options: DataGridExportOptions = {}): string {
  return serialize(source, '\t', options, false)
}

/** Hands a CSV to the browser as a file. */
export function downloadDataGridFile(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = /\.csv$/i.test(fileName) ? fileName : `${fileName}.csv`
  link.click()
  // The download has its own reference by the next task; revoking in this one cancels it in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
