import { localizeNumbers, type DisplayNumerals } from '@hayzo/arabic'
import type { ReadyAdapter } from '../types'

const notation = (text: string) => [...text].map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`)

/**
 * numerals-in-copy (20 cases, needs-review).
 *
 * Input mapping     `{ text, numerals }` → `localizeNumbers(text, numerals)`.
 * Result reshaping  `{ text, codePoints }`: the string and its code points in U+XXXX notation, so that a
 *                   difference between look-alike spaces or digits is visible in the failure.
 * Comparison        deep equality.
 */
export const adapter: ReadyAdapter = {
  kind: 'ready',
  set: 'numerals-in-copy',
  module: 'digits',
  functions: ['localizeNumbers'],
  run(c) {
    const { text, numerals } = c.input as { text: string; numerals: DisplayNumerals }
    const out = localizeNumbers(text, numerals)
    return { text: out, codePoints: notation(out) }
  },
  expected: (c) => c.expected,
}
