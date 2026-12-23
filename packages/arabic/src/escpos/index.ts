// @hayzo/arabic/escpos — a receipt as data: exact totals, fixed-width lines for printers in text mode, and bytes for
// two Arabic code pages. Pure. Byte-level unit-verified; not tested on hardware. See README.md.
export { formatRate, lineTotals, receiptTotals, settlement, taxTotals } from './receipt'
export type { LineTotals, ReceiptDocument, ReceiptLine, ReceiptMeta, ReceiptPayment, ReceiptTax, ReceiptTotals, TaxGroup } from './receipt'
export { RECEIPT_LABELS, type ReceiptLabels } from './labels'
export { cellWidth } from './layout'
export { RECEIPT_COLUMNS, renderReceiptText, type ReceiptColumns, type RenderReceiptOptions } from './render'
export { codepageSupport, encodeEscPos, type EncodeEscPosOptions, type EscPosIssue, type EscPosIssueKind, type EscPosResult } from './encode'
export { CODE_PAGES, type CodePageId } from './codepages'
export { ReceiptError, type ReceiptErrorCode, type ReceiptErrorText } from './errors'
