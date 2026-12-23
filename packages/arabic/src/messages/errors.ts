export type MessageErrorCode =
  | 'unknown-message'
  | 'missing-param'
  | 'invalid-param'
  | 'unsupported-locale'
  | 'invalid-option'
  | 'invalid-definition'

/**
 * Thrown for developer mistakes (never for user input). `code` is stable; `message` (English) and `messageAr`
 * each say what is wrong and how to fix it; `fix` is the English fix on its own.
 */
export class MessageError extends Error {
  readonly code: MessageErrorCode
  readonly fix: string
  readonly messageAr: string
  constructor(code: MessageErrorCode, what: string, fix: string, messageAr: string) {
    super(`[hayzo/messages:${code}] ${what} ${fix}`)
    this.name = 'MessageError'
    this.code = code
    this.fix = fix
    this.messageAr = messageAr
  }
}
