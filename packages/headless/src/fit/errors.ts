export type FitErrorCode = 'invalid-width' | 'invalid-measure' | 'invalid-variants' | 'invalid-item' | 'invalid-option' | 'compact-payable'

/** Mistakes in the calling code. Text that does not fit is a result (`fits: false`), never an exception. */
export class FitError extends Error {
  readonly code: FitErrorCode
  readonly fix: string
  readonly messageAr: string
  constructor(code: FitErrorCode, what: string, fix: string, messageAr: string) {
    super(`[hayzo/fit:${code}] ${what} Fix: ${fix}`)
    this.name = 'FitError'
    this.code = code
    this.fix = fix
    this.messageAr = messageAr
  }
}
