export type Currency = 'EGP' | 'SAR' | 'KWD'

const DECIMALS: Record<Currency, number> = { EGP: 2, SAR: 2, KWD: 3 }

// A name or symbol of the chosen currency may stand before or after the number.
// Those of another currency are left in the text, so the amount is refused.
const MARKERS: Record<Currency, string[]> = {
  EGP: ['EGP', 'ج.م', 'ج.م.', 'جنيه', 'جنيها', 'جنيهات', 'جنيه مصري'],
  SAR: ['SAR', 'ر.س', 'ر.س.', 'ريال', 'ريالا', 'ريالات', 'ريال سعودي', '\uFDFC', '\u20C1'],
  KWD: ['KWD', 'KD', 'د.ك', 'د.ك.', 'دينار', 'دينارا', 'دنانير', 'دينار كويتي'],
}

const INVISIBLE_MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g

// Tanween and other vowel marks, so that "جنيهًا" matches "جنيها".
const VOWEL_MARKS = /[\u064B-\u0652]/g

/**
 * Digits with an optional fraction. The integer part is either plain or grouped
 * in threes by one kind of thousands mark ("," or "٬").
 * The decimal mark is "." or "٫".
 */
const AMOUNT = /^([1-9]\d{0,2}(?:([,\u066C])\d{3})(?:\2\d{3})*|\d*)(?:[.\u066B](\d*))?$/

/** Arabic-Indic (U+0660) and Extended Arabic-Indic (U+06F0) digits to 0-9. */
function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) =>
    String(digit.charCodeAt(0) & 0xf),
  )
}

/** Removes at most one currency marker from either end. */
function stripCurrency(text: string, currency: Currency): string {
  const longestFirst = [...MARKERS[currency]].sort((a, b) => b.length - a.length)
  const upper = text.toUpperCase()

  for (const marker of longestFirst) {
    if (upper.endsWith(marker)) return text.slice(0, -marker.length).trim()
    if (upper.startsWith(marker)) {
      const rest = text.slice(marker.length).trim()
      // "KD.500" must not be read as ".500": after a marker comes a digit.
      return /^\d/.test(rest) ? rest : text
    }
  }
  return text
}

/**
 * Reads an amount typed by a user and returns it in minor units
 * (piastres, halalas, fils), or null if the text is not a valid,
 * non-negative amount in this currency.
 */
export function parseAmount(text: string, currency: Currency): number | null {
  const cleaned = toAsciiDigits(text.replace(INVISIBLE_MARKS, ''))
    .replace(VOWEL_MARKS, '')
    .trim() // also trims U+00A0 and U+202F
    .replace(/\s+/g, ' ') // "ريال\u00A0سعودي" matches "ريال سعودي"

  // Signs, spaces between digits, "،" and anything else unknown fail here.
  const match = AMOUNT.exec(stripCurrency(cleaned, currency))
  if (!match) return null

  const [, integer = '', groupMark, fraction] = match
  const decimals = DECIMALS[currency]

  if (integer === '' && !fraction) return null
  if (fraction !== undefined && fraction.length > decimals) return null

  // In a 3-decimal currency "1,500" may be 1500 or 1.500: do not guess.
  // A second group, a decimal mark or "٬" removes the doubt.
  if (
    decimals === 3 &&
    groupMark === ',' &&
    fraction === undefined &&
    integer.indexOf(',') === integer.lastIndexOf(',')
  ) {
    return null
  }

  // Built from the digits, never by multiplying a float.
  const minor = Number(
    integer.replace(/[,\u066C]/g, '') + (fraction ?? '').padEnd(decimals, '0'),
  )
  return Number.isSafeInteger(minor) ? minor : null
}
