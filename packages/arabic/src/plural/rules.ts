/**
 * Plural rules for `ar` and `en`, transcribed from Unicode CLDR supplemental data:
 *   ar cardinal — corpus data/language/ar/plural-rules.json   (CLDR 49.0.0 plurals.json, confidence: verified)
 *   ar ordinal  — corpus data/language/ar/ordinal-rules.json  (CLDR 49.0.0 ordinals.json, confidence: verified)
 *   en cardinal, en ordinal — CLDR supplemental/plurals.json and ordinals.json (not in the corpus)
 * Corpus commit b833d48. The rules are six short conditions, so they are written here as code rather than shipped
 * as rule strings; plural.test.ts replays the corpus samples and compares every result with Intl.PluralRules
 * (ICU 78.3 / CLDR 48 on the machine that ran it) for 0…10000 and for decimals.
 * CLDR data: Unicode License v3 (Unicode-3.0).
 */
import type { WrittenNumber } from './written'

export const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'] as const
export type PluralCategory = (typeof PLURAL_CATEGORIES)[number]
export type PluralType = 'cardinal' | 'ordinal'
export type BuiltInLanguage = 'ar' | 'en'

type Rule = (written: WrittenNumber) => PluralCategory

function isWhole(written: WrittenNumber): boolean {
  return /^0*$/.test(written.fraction)
}
/** `n % 100` and `n % 10` of the integer part, read from its last digits so no precision is lost on long numbers. */
function lastDigits(written: WrittenNumber, count: number): number {
  return Number(written.integer.slice(-count))
}

export const RULES: Record<BuiltInLanguage, Record<PluralType, Rule>> = {
  ar: {
    // zero: n = 0 · one: n = 1 · two: n = 2 · few: n % 100 = 3..10 · many: n % 100 = 11..99 · other
    // `n` is the absolute value including its fraction, so 1.0 is `one` and 1.5, 3.5, 0.5 are `other`.
    cardinal: (w) => {
      if (!isWhole(w)) return 'other'
      if (w.integer === '0') return 'zero'
      if (w.integer === '1') return 'one'
      if (w.integer === '2') return 'two'
      const mod100 = lastDigits(w, 2)
      if (mod100 >= 3 && mod100 <= 10) return 'few'
      if (mod100 >= 11) return 'many'
      return 'other'
    },
    // CLDR defines a single ordinal category for Arabic.
    ordinal: () => 'other',
  },
  en: {
    // one: i = 1 and v = 0 (the integer 1 written with no fraction digits) · other
    cardinal: (w) => (w.integer === '1' && w.fraction === '' ? 'one' : 'other'),
    // one: n % 10 = 1 and n % 100 != 11 · two: n % 10 = 2 and n % 100 != 12 · few: n % 10 = 3 and n % 100 != 13 · other
    ordinal: (w) => {
      if (!isWhole(w)) return 'other'
      const mod10 = lastDigits(w, 1)
      const mod100 = lastDigits(w, 2)
      if (mod10 === 1 && mod100 !== 11) return 'one'
      if (mod10 === 2 && mod100 !== 12) return 'two'
      if (mod10 === 3 && mod100 !== 13) return 'few'
      return 'other'
    },
  },
}

/** The categories each built-in language uses, in CLDR order. A message must supply every one of them. */
export const CATEGORIES: Record<BuiltInLanguage, Record<PluralType, readonly PluralCategory[]>> = {
  ar: { cardinal: PLURAL_CATEGORIES, ordinal: ['other'] },
  en: { cardinal: ['one', 'other'], ordinal: ['one', 'two', 'few', 'other'] },
}
