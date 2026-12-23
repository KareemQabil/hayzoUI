import { normalizeDigits } from '@hayzo/arabic'
import { parseNumber, type ParseNumberOptions } from '@hayzo/arabic/number'
import type { RunnerTable } from '../run'

const outcome = (text: string, options?: ParseNumberOptions) => {
  const r = parseNumber(text, options)
  return r.error ? 'error:' + r.error.code : r.canonical
}

export const runners: RunnerTable = {
  toAsciiDigits: { calls: 'normalizeDigits(text).text', module: '@hayzo/arabic', run: (input) => normalizeDigits(input as string).text },
  digitSet: {
    calls: 'normalizeDigits(text) → { arab, arabext }',
    module: '@hayzo/arabic',
    run: (input) => {
      const { text, arab, arabext } = normalizeDigits(input as string)
      const sets = [arab && 'arab', arabext && 'arabext', text.replace(/\D/g, '').length > arab + arabext && 'latn'].filter(Boolean)
      return sets.length > 1 ? 'mixed' : sets[0] ?? null
    },
  },
  parseDecimal: { calls: 'parseNumber(text)', module: '@hayzo/arabic/number', run: (input) => outcome(input as string) },
  parseDecimalRegion: {
    calls: "parseNumber(text, { decimalSeparator: ',' })",
    module: '@hayzo/arabic/number',
    // The parser takes the convention as an explicit pin and infers nothing from a region, so the caller maps it.
    run: (input) => {
      const { text, region } = input as { text: string; region: string | null }
      return outcome(text, region === 'MA' ? { decimalSeparator: ',' } : undefined)
    },
  },
}
