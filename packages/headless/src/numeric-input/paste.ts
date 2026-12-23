/**
 * headless.numeric-input — what to keep from a pasted string.
 *
 * People paste «‏١٬٢٥٠٫٥٠ ر.س» from a chat, " 1,250.50 EGP" from a spreadsheet, «رمز التحقق: 123 456» from an SMS.
 * The cleaner removes only what cannot change the number — invisible direction marks, outer whitespace, and
 * currency symbols or words around it — and reports each removal. Anything that could change the number
 * (parentheses that mean "negative", a dash between words, «ألف», "k", «سالب», «ونصف») is left in place so the
 * parser rejects it in front of the person instead of this code guessing.
 */
import { stripBidiControls } from '@hayzo/arabic'

export interface PasteReport {
  /** The pasted string, untouched. */
  original: string
  /** What goes into the field ('' when rejected). */
  inserted: string
  /** How many invisible bidi controls were removed. */
  bidiControls: number
  /** True when outer whitespace was removed. */
  trimmed: boolean
  /** Text removed before the number, e.g. "EGP ". */
  leading: string
  /** Text removed after the number, e.g. " ر.س". */
  trailing: string
  /** Digit strings only: spaces and hyphens removed from between the digits. */
  separators: number
  /** A word after the number that scales it («ألف», "k", "million"). When set, nothing around the number was removed. */
  magnitudeWord: string | null
  /** Why nothing was inserted, or null. */
  rejected: null | 'no-digits' | 'invalid-character' | 'too-long'
}

const ANY_DIGIT = /[0-9\u0660-\u0669\u06f0-\u06f9]/
const SIGNS = '+-\u2212'
const PERCENTS = '%\u066a'
const LETTER_OR_MARK = /[\p{L}\p{M}]/u
/** Letters, combining marks, currency symbols, whitespace, the dot of «ر.س» / "Rs." and the colon of a label. */
const REMOVABLE_AROUND_NUMBER = /^[\p{L}\p{M}\p{Sc}\s.:]*$/u
const MARKS_AND_TATWEEL = /[\p{M}\u0640]/gu

/** Words that multiply the number. Compared after removing tashkeel and tatweel, in lower case. */
const MAGNITUDE_WORDS: ReadonlySet<string> = new Set([
  'k', 'm', 'mm', 'mn', 'b', 'bn', 'tn', 'hundred', 'hundreds', 'thousand', 'thousands', 'million', 'millions', 'billion', 'billions', 'trillion', 'trillions',
  'dozen', 'dozens', 'lakh', 'lakhs', 'lac', 'lacs', 'crore', 'crores',
  'ألف', 'الف', 'ألفا', 'الفا', 'آلاف', 'الاف', 'ألوف', 'الوف', 'ألفين', 'الفين', 'ألفان', 'الفان', 'مئة', 'مائة', 'مئات', 'مئتين', 'مئتان', 'مائتين', 'مائتان',
  'مليون', 'مليونا', 'مليونين', 'ملايين', 'مليار', 'مليارا', 'مليارات', 'بليون', 'بلايين', 'تريليون', 'دستة', 'دزينة',
])

/**
 * Words that change the number without scaling it: a spelled-out minus («سالب ٥٠», "minus 50") and a spelled-out
 * fraction («٥ ونصف» is 5.5, "5 and a half"). Looked for on both sides of the number, compared like the magnitude
 * words, with an attached «و» ignored. Removing one of them would paste a different number without a word of warning.
 */
const SIGN_OR_FRACTION_WORDS: ReadonlySet<string> = new Set([
  'minus', 'negative', 'neg', 'half', 'quarter', 'third', 'thirds', 'quarters',
  'سالب', 'بالسالب', 'ناقص', 'نصف', 'نص', 'ربع', 'ثلث', 'ثلثين', 'ثلثان', 'ثلثي',
])

function magnitudeWordIn(suffix: string): string | null {
  const first = suffix.trim().split(/[\s.:]+/u)[0] ?? ''
  const key = first.replace(MARKS_AND_TATWEEL, '').toLowerCase()
  return key !== '' && MAGNITUDE_WORDS.has(key) ? first : null
}

function hasSignOrFractionWord(around: string): boolean {
  for (const word of around.split(/[\s.:]+/u)) {
    const key = word.replace(MARKS_AND_TATWEEL, '').toLowerCase()
    if (key === '') continue
    if (SIGN_OR_FRACTION_WORDS.has(key) || (key.startsWith('و') && SIGN_OR_FRACTION_WORDS.has(key.slice(1)))) return true
  }
  return false
}

function indexOfDigit(text: string, fromEnd: boolean): number {
  if (!fromEnd) return text.search(ANY_DIGIT)
  for (let i = text.length - 1; i >= 0; i--) if (ANY_DIGIT.test(text.charAt(i))) return i
  return -1
}

function report(original: string, bidiControls: number, trimmed: boolean): PasteReport {
  return { original, inserted: '', bidiControls, trimmed, leading: '', trailing: '', separators: 0, magnitudeWord: null, rejected: null }
}

/**
 * Cleans a pasted string for a numeric field.
 * - `number`: keeps the number with its sign, percent sign and separators exactly as written.
 * - `digits`: keeps the digits only (codes, OTP), removing spaces and hyphens between them.
 */
export function sanitizeNumericPaste(pasted: string, kind: 'number' | 'digits' = 'number'): PasteReport {
  const bidi = stripBidiControls(pasted)
  const text = bidi.text.trim()
  const out = report(pasted, bidi.removed, text !== bidi.text)
  const first = indexOfDigit(text, false)
  if (first < 0) return { ...out, rejected: 'no-digits' }
  const last = indexOfDigit(text, true)

  if (kind === 'digits') {
    const core = text.slice(first, last + 1)
    const digits = core.replace(/[\s-]/gu, '')
    if (!/^[0-9\u0660-\u0669\u06f0-\u06f9]+$/.test(digits)) return { ...out, rejected: 'invalid-character' }
    return { ...out, inserted: digits, leading: text.slice(0, first), trailing: text.slice(last + 1), separators: core.length - digits.length }
  }

  // Grow the core leftwards over a leading decimal separator, then over a sign or percent sign that touches it.
  let start = first
  const before = text.charAt(start - 1)
  if ((before === '.' || before === '\u066b') && !LETTER_OR_MARK.test(text.charAt(start - 2))) start--
  const beforeSigns = start
  while (start > 0 && (SIGNS + PERCENTS).includes(text.charAt(start - 1))) start--
  // «COVID-19», "A-50": a sign glued to a word is a hyphen, not a minus. It stays outside the number, where it is
  // not removable, so the whole text is kept and the parser refuses it.
  if (start < beforeSigns && LETTER_OR_MARK.test(text.charAt(start - 1)) && Array.from(text.slice(start, beforeSigns)).some((ch) => SIGNS.includes(ch))) start = beforeSigns
  // «- 50»: a sign separated by a space counts only when nothing else precedes it.
  const head = text.slice(0, start)
  if (head.trim() !== '' && Array.from(head).every((ch) => (SIGNS + PERCENTS).includes(ch) || /\s/u.test(ch))) start = 0

  // Rightwards: a percent sign (a space before it is fine), and a trailing sign only as the very last character.
  let end = last + 1
  const tail = text.slice(end)
  const percentTail = /^\s*[%\u066a]/u.exec(tail)
  if (percentTail) end += percentTail[0].length
  const rest = text.slice(end)
  if (rest.trim().length === 1 && SIGNS.includes(rest.trim())) end = text.length

  const leading = text.slice(0, start)
  const trailing = text.slice(end)
  const magnitudeWord = magnitudeWordIn(trailing)
  if (magnitudeWord !== null || hasSignOrFractionWord(leading) || hasSignOrFractionWord(trailing) || !REMOVABLE_AROUND_NUMBER.test(leading) || !REMOVABLE_AROUND_NUMBER.test(trailing)) {
    return { ...out, inserted: text, magnitudeWord }
  }
  return { ...out, inserted: text.slice(start, end).trim(), leading, trailing }
}
