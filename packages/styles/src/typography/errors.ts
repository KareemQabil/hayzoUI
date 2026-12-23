/**
 * Errors of @hayzo/styles/typography. Thrown for developer mistakes only (an unknown family, an option outside
 * its range, a measurement the table does not hold). Each carries a stable `code` and says how to fix it, in
 * Arabic and English.
 */

export type TypographyErrorCode =
  /** The family is not in the measured table and no metrics object was passed. */
  | 'TYP_UNKNOWN_FONT'
  /** A metrics object is missing a number, or holds one that cannot be a font measurement. */
  | 'TYP_INVALID_METRICS'
  /** The requested scenario needs an ink extent the metrics object does not carry. */
  | 'TYP_EXTENT_NOT_MEASURED'
  /** An option is outside its range (font size, padding, line height, an enum value). */
  | 'TYP_INVALID_OPTION'
  /** A family name or `src` cannot be written safely into a CSS `@font-face` rule. */
  | 'TYP_UNSAFE_CSS_TEXT'

export interface BilingualText {
  readonly ar: string
  readonly en: string
}

export class TypographyError extends Error {
  readonly code: TypographyErrorCode
  /** What is wrong. */
  readonly problem: BilingualText
  /** What to do about it. */
  readonly fix: BilingualText

  constructor(code: TypographyErrorCode, problem: BilingualText, fix: BilingualText) {
    super(`[hayzo/typography:${code}] ${problem.en} ${fix.en}`)
    this.name = 'TypographyError'
    this.code = code
    this.problem = problem
    this.fix = fix
  }
}
