// Errors of @hayzo/arabic/escpos: a typed code, what is wrong and how to fix it, in Arabic and English.

export type ReceiptErrorCode = 'receipt/invalid-columns' | 'receipt/unknown-codepage' | 'receipt/no-currency' | 'receipt/discount-with-returns' | 'receipt/totals-mismatch' | 'receipt/invalid-byte'

export interface ReceiptErrorText {
  ar: string
  en: string
}

export class ReceiptError extends Error {
  readonly code: ReceiptErrorCode
  /** What is wrong. `message` is the English text followed by the fix. */
  readonly messages: ReceiptErrorText
  /** How to fix it. */
  readonly fix: ReceiptErrorText

  constructor(code: ReceiptErrorCode, messages: ReceiptErrorText, fix: ReceiptErrorText) {
    super(`[${code}] ${messages.en} ${fix.en}`)
    this.name = 'ReceiptError'
    this.code = code
    this.messages = messages
    this.fix = fix
  }
}
