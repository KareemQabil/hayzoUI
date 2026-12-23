/**
 * headless.numeric-input — caret preservation across a rewrite of the text.
 *
 * A numeric field rewrites its text in three situations: digit transliteration while typing, grouping and padding
 * on blur, and the return to the plain editing form on focus. In all three the digits are what the person is
 * looking at, so the caret is kept by counting digits to its left, not characters.
 */

const isDigitCode = (code: number): boolean => (code >= 0x30 && code <= 0x39) || (code >= 0x0660 && code <= 0x0669) || (code >= 0x06f0 && code <= 0x06f9)

const digitOf = (code: number): number => (code <= 0x39 ? code - 0x30 : code <= 0x0669 ? code - 0x0660 : code - 0x06f0)

/** ".", "," and their Arabic forms «٫» and «،»: the characters that can stand in front of a fraction. */
const isDecimalMark = (code: number): boolean => code === 0x2e || code === 0x2c || code === 0x066b || code === 0x060c

/** The digits of a text as ASCII, whatever system they were written in. */
function digitsOf(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (isDigitCode(code)) out += String(digitOf(code))
  }
  return out
}

/** Zeros before the first non-zero digit. A number that is all zeros has none: its zeros are its digits. */
function leadingZeros(digits: string): number {
  let i = 0
  while (i < digits.length && digits.charCodeAt(i) === 0x30) i++
  return i === digits.length ? 0 : i
}

/**
 * Where the caret belongs in `afterText`, given where it was in `beforeText`.
 *
 * Rule: keep the same number of digits to the left of the caret. Digits of the three systems count the same;
 * signs, separators, spaces, percent signs and invisible marks do not count.
 * - If the caret sat after non-digit characters that follow its last digit (for example just after a group
 *   separator), it stays after as many of them as still follow that digit; otherwise it stays against the digit.
 * - Leading zeros that were dropped or added (007 → 7, .5 → 0.5) shift the count accordingly.
 * - A caret with no digit before it stays after the leading signs that are still there, and is past the decimal
 *   mark only if it was past it: «-|.5» → «-|0.5», «.|5» → «0.|5».
 * - Offsets are UTF-16 code units, as `selectionStart` reports them. The result is always inside `afterText`.
 */
export function mapCaret(beforeText: string, afterText: string, caretBefore: number): number {
  const caret = Math.max(0, Math.min(beforeText.length, Number.isFinite(caretBefore) ? Math.trunc(caretBefore) : beforeText.length))
  if (beforeText === afterText) return caret
  if (caret === 0) return 0

  let left = 0
  let gap = 0
  for (let i = 0; i < caret; i++) {
    if (isDigitCode(beforeText.charCodeAt(i))) {
      left++
      gap = 0
    } else gap++
  }

  const before = digitsOf(beforeText)
  const after = digitsOf(afterText)
  let target = left
  let zerosAdded = false
  if (before !== after) {
    const zerosBefore = leadingZeros(before)
    const zerosAfter = leadingZeros(after)
    const coreBefore = before.slice(zerosBefore)
    const coreAfter = after.slice(zerosAfter)
    if (coreAfter.startsWith(coreBefore) || coreBefore.startsWith(coreAfter)) {
      target = left - zerosBefore + zerosAfter
      zerosAdded = zerosAfter > zerosBefore
    }
  }
  if (left === 0) {
    // No digit before the caret: it sat after leading marks only. Signs, percent signs and spaces are kept by
    // count for as long as they are still in front; a decimal mark is kept as a decimal mark, stepping over a
    // zero that formatting wrote in front of it. So «-|.5» → «-|0.5», «.|5» → «0.|5», and «+|.5» → «|0.5».
    let marks = 0
    let pastDecimal = false
    for (let i = 0; i < caret; i++) {
      if (isDecimalMark(beforeText.charCodeAt(i))) pastDecimal = true
      else marks++
    }
    let position = 0
    while (marks > 0 && position < afterText.length && !isDigitCode(afterText.charCodeAt(position)) && !isDecimalMark(afterText.charCodeAt(position))) {
      position++
      marks--
    }
    if (pastDecimal) {
      let j = position
      if (zerosAdded) while (j < afterText.length && isDigitCode(afterText.charCodeAt(j)) && digitOf(afterText.charCodeAt(j)) === 0) j++
      if (j < afterText.length && isDecimalMark(afterText.charCodeAt(j))) position = j + 1
    }
    const high = afterText.charCodeAt(position - 1)
    const low = afterText.charCodeAt(position)
    if (high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff) position++
    return position
  }
  target = Math.max(0, Math.min(after.length, target))

  let position = 0
  if (target > 0) {
    let seen = 0
    for (let i = 0; i < afterText.length; i++) {
      if (isDigitCode(afterText.charCodeAt(i)) && ++seen === target) {
        position = i + 1
        break
      }
    }
  } else if (left > 0) {
    // The digits the caret was after are gone (leading zeros): stay in front of the first digit, after any sign.
    while (position < afterText.length && !isDigitCode(afterText.charCodeAt(position))) position++
    return position
  }
  for (let skipped = 0; skipped < gap && position < afterText.length && !isDigitCode(afterText.charCodeAt(position)); skipped++) position++
  // Never leave the caret inside a surrogate pair.
  const prev = afterText.charCodeAt(position - 1)
  const next = afterText.charCodeAt(position)
  if (prev >= 0xd800 && prev <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) position++
  return position
}
