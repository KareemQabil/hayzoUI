import { formatAmount, formatPhoneEG, nationalPhoneEG, toDisplayDigits, type CurrencyCode, type DisplayNumerals } from '@hayzo/arabic'
import type { ReadyAdapter } from '../types'

type FormattingInput =
  | { operation: 'formatAmount'; minor: number; currency: CurrencyCode; numerals: DisplayNumerals }
  | { operation: 'formatPhoneNational' | 'formatPhoneInternational'; e164: string; numerals: DisplayNumerals }
interface FormattingExpected {
  text: string
  /** Code points, written U+XXXX, that the formatted text must not contain. */
  mustNotContain?: string[]
}

/** `U+0020` → the character. Anything else throws, so a malformed entry fails its case and is never read loosely. */
function fromNotation(codePoint: string): string {
  if (!/^U\+[0-9A-F]{4,6}$/.test(codePoint)) throw new Error(`[bad-code-point] "${codePoint}" is not U+XXXX notation`)
  return String.fromCodePoint(Number.parseInt(codePoint.slice(2), 16))
}

function format(input: FormattingInput): string {
  switch (input.operation) {
    case 'formatAmount':
      return formatAmount(input.minor, { currency: input.currency, numerals: input.numerals })
    case 'formatPhoneNational':
      return toDisplayDigits(nationalPhoneEG(input.e164), input.numerals)
    case 'formatPhoneInternational':
      return toDisplayDigits(formatPhoneEG(input.e164), input.numerals)
  }
}

/**
 * formatting-harvested (4 cases, verified).
 *
 * Input mapping     `operation` selects the function: formatAmount(minor, { currency, numerals }), or the Egyptian
 *                   phone formatter followed by toDisplayDigits (the flat phone module formats in Latin digits).
 * Result reshaping  `{ text, forbidden }`, where `forbidden` lists the code points of `mustNotContain` that the
 *                   text does contain.
 * Expected mapping  `{ text, forbidden: [] }`.
 * Comparison        deep equality: the exact string, and none of the forbidden code points.
 */
export const adapter: ReadyAdapter = {
  kind: 'ready',
  set: 'formatting-harvested',
  module: 'amount',
  functions: ['formatAmount', 'formatPhoneEG', 'nationalPhoneEG', 'toDisplayDigits'],
  run(c) {
    const text = format(c.input as FormattingInput)
    const forbidden = ((c.expected as FormattingExpected).mustNotContain ?? []).filter((codePoint) => text.includes(fromNotation(codePoint)))
    return { text, forbidden }
  },
  expected: (c) => ({ text: (c.expected as FormattingExpected).text, forbidden: [] }),
}
