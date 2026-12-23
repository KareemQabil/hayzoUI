// A receipt as lines of fixed width for a printer in text mode.
import { MoneyError, amountInWords, formatMoney, hasAmountWords, isZero, negate, type Money } from '../money'
import { decimal, formatNumber } from '../number'
import { isolate } from '../bidi'
import type { DisplayNumerals } from '../digits'
import { ReceiptError } from './errors'
import { RECEIPT_LABELS, type ReceiptLabels } from './labels'
import { cellWidth, cleanText, composeLine, mixedCell, prepareLetters, wrapText, type Cell, type CellText, type LineDirection, type LineOptions } from './layout'
import { formatRate, lineTotals, receiptTotals, settlement, type ReceiptDocument } from './receipt'

/** Characters per line: 32 is usual on 58 mm paper, 42 or 48 on 80 mm. The printer's manual has the number. */
export type ReceiptColumns = 32 | 42 | 48
export const RECEIPT_COLUMNS: readonly ReceiptColumns[] = [32, 42, 48]

export interface RenderReceiptOptions {
  /** Default 48. */
  columns?: ReceiptColumns
  /** Join the letters here, for a printer that does not. Default true. */
  shaping?: boolean
  /** Order each line here as it is seen from left to right, for a printer that does not. Default true. */
  visualOrder?: boolean
  /** Digits of the amounts. Text you wrote keeps its own digits. Default 'latn': windows-1256 has no Arabic-Indic digits. */
  numerals?: DisplayNumerals
  /** Default 'ar'. It sets the labels, the money format and the direction of the page. */
  language?: 'ar' | 'en'
  labels?: Partial<ReceiptLabels>
  /** Adds the total in words. Only for a currency whose word forms @hayzo/arabic/money has (EGP, SAR); left out for others. */
  words?: boolean
}

const NAME_MIN = 18

/**
 * The receipt as lines of exactly `columns` cells.
 *
 * ```ts
 * const lines = renderReceiptText(receipt)                // 48 columns, joined and ordered for a printer that does neither
 * const { bytes, issues } = encodeEscPos(lines)           // CP864
 * ```
 */
export function renderReceiptText(receipt: ReceiptDocument, options: RenderReceiptOptions = {}): string[] {
  const columns = options.columns ?? 48
  if (!RECEIPT_COLUMNS.includes(columns)) {
    throw new ReceiptError(
      'receipt/invalid-columns',
      { ar: `عدد الأعمدة ${String(columns)} غير مدعوم.`, en: `${String(columns)} columns are not supported.` },
      { ar: 'استخدم 32 (ورق 58 مم) أو 42 أو 48 (ورق 80 مم) حسب دليل الطابعة.', en: "Use 32 (58 mm paper), 42 or 48 (80 mm), as the printer's manual says." },
    )
  }
  const language = options.language ?? 'ar'
  const numerals = options.numerals ?? 'latn'
  const direction: LineDirection = language === 'ar' ? 'rtl' : 'ltr'
  const line: LineOptions = { direction, shaping: options.shaping ?? true, visualOrder: options.visualOrder ?? true }
  const labels = { ...RECEIPT_LABELS[language], ...options.labels }
  for (const key of Object.keys(labels) as Array<keyof ReceiptLabels>) labels[key] = cleanText(labels[key])
  const locale = language === 'ar' ? 'ar-EG' : 'en-US'

  const out: string[] = []
  const width = (text: string) => cellWidth(prepareLetters(text, line.shaping))
  const free = (text: string): CellText => mixedCell(cleanText(text), direction)
  /** Text written by this package's formatters: it already carries its own isolates. */
  const own = (text: string): CellText => ({ text, direction })
  const emit = (cells: readonly Cell[]) => void out.push(composeLine(cells, line))
  const rule = () => void (out.length > 0 && out[out.length - 1] !== '-'.repeat(columns) && out.push('-'.repeat(columns)))
  const block = (text: string, align: Cell['align']) => {
    for (const piece of wrapText(cleanText(text), columns, line.shaping)) emit([{ ...mixedCell(piece, direction), width: columns, align }])
  }
  const amount = (m: Money, symbol: 'symbol' | 'none' = 'symbol') => formatMoney(m, { locale, numerals, symbol })

  /** Label at the start, value at the end; on two lines when they do not fit on one. */
  const pair = (label: CellText, value: CellText) => {
    const valueWidth = width(value.text)
    if (width(label.text) + 1 + valueWidth <= columns) {
      emit([
        { ...label, width: columns - valueWidth, align: 'start' },
        { ...value, width: valueWidth, align: 'end' },
      ])
      return
    }
    for (const piece of wrapText(label.text, columns, line.shaping)) emit([{ text: piece, direction: label.direction, width: columns, align: 'start' }])
    for (const piece of wrapText(value.text, columns, line.shaping)) emit([{ text: piece, direction: value.direction, width: columns, align: 'end' }])
  }
  const code = (text: string): CellText => ({ text: cleanText(text), direction: 'ltr' })

  // ── Header ───────────────────────────────────────────────────────────────────────────────────────────────────
  block(receipt.store.name, 'center')
  for (const text of receipt.store.lines ?? []) block(text, 'center')
  if (receipt.number !== undefined || (receipt.meta?.length ?? 0) > 0) rule()
  if (receipt.number !== undefined) pair(free(labels.number), code(receipt.number))
  for (const meta of receipt.meta ?? []) pair(free(meta.label), meta.code ? code(meta.value) : free(meta.value))
  rule()

  // ── Lines ────────────────────────────────────────────────────────────────────────────────────────────────────
  const rounding = receipt.rounding ?? 'half-up'
  const rows = receipt.lines.map((item) => {
    const number = decimal(item.quantity ?? 1)
    const digits = formatNumber(number, { numerals })
    // The minus of a returned item stays on the side where the amounts have theirs, whatever the unit is written in.
    const count = number.sign < 0 ? isolate(digits, language === 'ar' && numerals === 'arab' ? 'rtl' : 'ltr') : digits
    const totals = lineTotals(item, { rounding })
    return {
      item,
      quantity: item.unit ? `${count}\u00a0${cleanText(item.unit)}` : count,
      price: amount(item.unitPrice, 'none'),
      total: amount(totals.gross, 'none'),
      discount: totals.discount,
    }
  })
  const columnOf = (label: string, values: string[]) => Math.max(width(label), ...values.map(width))
  const quantityWidth = columnOf(labels.quantity, rows.map((r) => r.quantity))
  const priceWidth = columnOf(labels.unitPrice, rows.map((r) => r.price))
  const totalWidth = columnOf(labels.lineTotal, rows.map((r) => r.total))
  const nameWidth = columns - quantityWidth - priceWidth - totalWidth - 3
  // Four columns when the name keeps a readable width; otherwise the name above and the figures below it.
  const table = rows.length > 0 && nameWidth >= Math.max(NAME_MIN, width(labels.item))
  const gap: Cell = { text: '', direction, width: 1, align: 'start' }
  const row = (name: CellText, quantity: string, price: string, total: string) =>
    emit([
      { ...name, width: nameWidth, align: 'start' },
      gap,
      { ...mixedCell(quantity, direction), width: quantityWidth, align: 'end' },
      gap,
      { ...own(price), width: priceWidth, align: 'end' },
      gap,
      { ...own(total), width: totalWidth, align: 'end' },
    ])
  if (table) {
    row(own(labels.item), labels.quantity, labels.unitPrice, labels.lineTotal)
    rule()
  }
  for (const { item, quantity, price, total, discount } of rows) {
    if (table) {
      const pieces = wrapText(cleanText(item.name), nameWidth, line.shaping)
      row(mixedCell(pieces[0] ?? '', direction), quantity, price, total)
      for (const piece of pieces.slice(1)) row(mixedCell(piece, direction), '', '', '')
    } else {
      block(item.name, 'start')
      // Each figure is one piece: «2 kg × 35.00» would otherwise read as one Latin run and swap its ends.
      const figures = `${isolate(quantity)} × ${isolate(price, 'ltr')}`
      pair(own(figures), own(total))
    }
    if (item.note) block(item.note, 'start')
    if (discount && !isZero(discount)) pair(free(labels.lineDiscount), own(amount(negate(discount), 'none')))
  }
  if (rows.length > 0) rule()

  // ── Totals ───────────────────────────────────────────────────────────────────────────────────────────────────
  const totals = receiptTotals(receipt)
  if (totals.discount) {
    pair(free(labels.subtotal), own(amount(totals.subtotal)))
    pair(free(labels.discount), own(amount(negate(totals.discount))))
  }
  if (totals.taxes.length > 0) {
    pair(free(labels.net), own(amount(totals.net)))
    for (const group of totals.taxes) {
      // A rate beside others says what it was computed on; alone, that is the line above it.
      const base = totals.taxes.length > 1 ? ` (${isolate(amount(group.net, 'none'), 'ltr')})` : ''
      if (group.rate === null) pair(own(`${cleanText(labels.untaxed)}${base}`), own(amount(group.tax)))
      else pair(own(`${cleanText(receipt.tax?.label ?? labels.tax)} ${formatRate(group.rate, { numerals })}${base}`), own(amount(group.tax)))
    }
  }
  pair(free(labels.total), own(amount(totals.gross)))
  if (options.words && hasAmountWords(totals.gross.currency)) {
    try {
      block(amountInWords(totals.gross, { locale: language, closing: language === 'ar' ? 'wrap' : true }), 'start')
    } catch (error) {
      // Beyond 999 trillion there are no words; the figures above still print.
      if (!(error instanceof MoneyError) || error.code !== 'words-out-of-range') throw error
    }
  }

  // ── Payment and footer ───────────────────────────────────────────────────────────────────────────────────────
  const settled = settlement(receipt, totals.gross)
  if (settled) {
    rule()
    for (const payment of receipt.payments ?? []) pair(free(payment.label), own(amount(payment.amount)))
    if (settled.change) pair(free(labels.change), own(amount(settled.change)))
    if (settled.due) pair(free(labels.due), own(amount(settled.due)))
  }
  if (receipt.footer?.length) {
    rule()
    for (const text of receipt.footer) block(text, 'center')
  }
  return out
}
