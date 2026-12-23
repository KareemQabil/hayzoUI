import type { Bilingual } from './types.ts'

export type AuditErrorCode =
  | 'HZA-E001' // unknown option
  | 'HZA-E002' // bad option value
  | 'HZA-E003' // path not found
  | 'HZA-E004' // config file unreadable or invalid
  | 'HZA-E005' // unknown rule id
  | 'HZA-E006' // baseline file unreadable or invalid
  | 'HZA-E007' // option combination

/** A usage error: wrong option, missing path, broken config. The CLI exits with 2. */
export class AuditError extends Error {
  readonly code: AuditErrorCode
  readonly messages: Bilingual
  readonly fix: Bilingual

  constructor(code: AuditErrorCode, messages: Bilingual, fix: Bilingual) {
    super(`${code}: ${messages.en} ${fix.en}`)
    this.name = 'AuditError'
    this.code = code
    this.messages = messages
    this.fix = fix
  }
}

export function isAuditError(e: unknown): e is AuditError {
  return e instanceof AuditError
}
