// Numbers in a right-to-left line that the bidi algorithm would redraw in another order: signed numbers, sums, ISO
// dates and ranges (docs/arabic/BLIND_SPOTS.md D5–D7, docs/adr/0013). Pure: no React, no DOM.

const DIGITS = '[\\d\\u0660-\\u0669\\u06f0-\\u06f9]+'
const NUMBER = `[$€£]?${DIGITS}(?:[.,:/\\u066b\\u066c]${DIGITS})*[%٪$€£]?`
/** «2+3=5», «2 + 3 = 5». A hyphen between spaces joins only in a sum: «الفصل 3 - 5 طلاب» is punctuation. */
const JOINT = '(?:[-–+−±×÷*=<>≤≥≈]| [+−×÷*=≤≥≈] | - (?=[^\\p{L}\\n]{0,60}=))'
/** A number with what is joined to it, never a piece of a word, a path or a longer value. */
const EXPRESSION = new RegExp(`(?<![\\p{L}\\p{N}./:,\\-–])([-+−±]?${NUMBER})((?:${JOINT}[-+−±]?${NUMBER})*)(?![\\p{L}\\p{N}])`, 'gu')
const PAIR = new RegExp(`^(${NUMBER})[-–](${NUMBER})$`, 'u')

const EASTERN = /[\u0660-\u0669]/
const PERSIAN = /[\u06f0-\u06f9]/
const systemOf = (value: string): string => (EASTERN.test(value) ? 'arab' : PERSIAN.test(value) ? 'arabext' : 'latn')
const YEAR = /^\p{Nd}{4}$/u
const MONTH = /^(?:[0٠۰]\p{Nd}|[1١۱][0-2٠-٢۰-۲])$/u
/** «01», «010»: written as a code or a part of one. «09:30» is a time and «0.5» a fraction. */
const LEADING_ZERO = /^[0٠۰]\p{Nd}+$/u

/** The two ends of «10-20», or null: a year with its month, a code and mixed digit systems are not a range. */
function endsOf(value: string): readonly [string, string] | null {
  const m = PAIR.exec(value)
  if (!m) return null
  const [from, to] = [m[1] as string, m[2] as string]
  if (systemOf(from) !== systemOf(to) || LEADING_ZERO.test(from) || LEADING_ZERO.test(to)) return null
  return YEAR.test(from) && MONTH.test(to) ? null : [from, to]
}

/** True when the whole text, apart from spaces and brackets around it, is a range of two numbers: «10-20», «٩:٣٠–١١:٠٠». */
export function isNumberRange(text: string): boolean {
  return endsOf(text.replace(/^[\s([]+|[\s)\]]+$/gu, '')) !== null
}

/**
 * Whether the browser would move something in a single number. «٢٣/١٢/٢٠٢٦» and «٢٥٪» stay as they are, and so does
 * «-٥»: on which side an Arabic-Indic number has its minus is an open question, not a defect.
 */
const moves = (value: string): boolean => !EASTERN.test(value) && /[^\p{Nd}.,:/\u066b\u066c]/u.test(value)

/**
 * [start, end) of what has to be a left-to-right isolate in a right-to-left line. A sum or an ISO date is one. A range
 * is two, one for each end, so it follows the line: in Arabic the eye comes from the right and meets the first
 * number first, whatever the digits, the dash and the word before it.
 */
export function numberIslands(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const m of text.matchAll(EXPRESSION)) {
    const [start, end] = [m.index, m.index + m[0].length]
    const ends = endsOf(m[0])
    if (ends) out.push([start, start + ends[0].length], [end - ends[1].length, end])
    else if (m[2] !== '' || moves(m[1] as string)) out.push([start, end])
  }
  return out
}
