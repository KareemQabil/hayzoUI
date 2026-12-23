/**
 * @hayzo/headless/numeric-input — unit suite. IDs NI-01 … Evidence level: unit-verified only (Node, no browser).
 * Invisible and look-alike characters are written as \u escapes on purpose.
 */
import { describe, expect, test } from 'vitest'
import { NumberUsageError, parseNumber, transliterateDigits } from '@hayzo/arabic/number'
import { createNumericInput as createFromPackagePath } from '@hayzo/headless/numeric-input'
import { NUMERIC_SPACE, createNumericInput, describeNumericInputError, describeRejectedInput, mapCaret, sanitizeNumericPaste, type NumericInput, type NumericInputConfig, type NumericInputState, type NumericInputUpdate } from './index'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1))
const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T

const NNBSP = '\u202f'
const NBSP = '\u00a0'
const ARABIC_DECIMAL = '\u066b'
const ARABIC_THOUSANDS = '\u066c'
const ARABIC_COMMA = '\u060c'
const ARABIC_PERCENT = '\u066a'
const MINUS_SIGN = '\u2212'
const RLM = '\u200f'
const LRM = '\u200e'

/** Types a string one character at a time at the caret, as a keyboard would. */
function type(field: NumericInput, state: NumericInputState, text: string, caret = state.text.length): { state: NumericInputState; caret: number } {
  let s = state
  let c = caret
  for (const ch of text) {
    const u = field.insert(s, ch, c)
    s = u.state
    c = u.caret
  }
  return { state: s, caret: c }
}
/** A focused field with `text` typed into it. */
function typed(text: string, config?: NumericInputConfig): { field: NumericInput; state: NumericInputState; caret: number } {
  const field = createNumericInput(config)
  return { field, ...type(field, field.focus(field.initial()).state, text) }
}
const usage = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof NumberUsageError) return e.code
    throw e
  }
  return 'did-not-throw'
}

describe('README', () => {
  test('NI-01 the smallest usage in the README works exactly as written', () => {
    const field = createFromPackagePath() // a decimal field, zero configuration
    let state = field.focus(field.initial()).state
    let caret = 0
    ;({ state, caret } = field.insert(state, '١٢٥٠٫٥', caret)) // typed in Arabic-Indic digits
    expect(state.text).toBe('١٢٥٠٫٥') // the draft, exactly as typed
    expect(state.value).toBe('1250.5') // the exact value; null when empty (empty is not zero)
    expect(caret).toBe(6)
    ;({ state } = field.blur(state))
    expect(state.text).toBe('1,250.5') // formatted on blur; the value did not change
    expect(state.value).toBe('1250.5')
  })
})

describe('typing', () => {
  test('NI-02 with zero configuration the draft is what was typed, in any digit system, and the value is exact', () => {
    for (const [keys, value] of [
      ['1250.50', '1250.50'],
      ['١٢٥٠٫٥٠', '1250.50'],
      ['۱۲۵۰٫۵۰', '1250.50'],
      ['١٢50.۵٠', '1250.50'],
      ['-٠٫٠٥', '-0.05'],
      ['٥٠-', '-50'],
      ['0.1', '0.1'],
      ['12345678901234.123456789', '12345678901234.123456789'],
    ] as const) {
      const { state, caret } = typed(keys)
      expect(state.text, keys).toBe(keys)
      expect(state.value, keys).toBe(value)
      expect(state.status, keys).toBe('valid')
      expect(state.error, keys).toBeNull()
      expect(caret, keys).toBe(keys.length)
    }
  })

  test('NI-03 empty is null and zero is a value', () => {
    const field = createNumericInput()
    const blank = field.initial()
    expect(blank).toEqual({ text: '', value: null, status: 'empty', error: null, suggestions: [], focused: false })
    const zero = field.insert(blank, '٠')
    expect(zero.state.value).toBe('0')
    expect(zero.state.status).toBe('valid')
    expect(zero.valueChanged).toBe(true)
    const cleared = field.delete(zero.state, 'backward', 1)
    expect(cleared.state.value).toBeNull()
    expect(cleared.state.status).toBe('empty')
    expect(cleared.valueChanged).toBe(true)
    expect(field.initial(0).value).toBe('0')
    expect(field.initial(null).value).toBeNull()
    expect(field.blur(field.focus(field.initial('0.00')).state).state.text).toBe('0.00')
  })

  test('NI-04 a draft on its way to a number is incomplete while focused and an error once the field is left', () => {
    for (const keys of ['-', ARABIC_DECIMAL, '.', '-.', '+']) {
      const { field, state } = typed(keys)
      expect(state.status, keys).toBe('incomplete')
      expect(state.value, keys).toBeNull()
      expect(state.error?.code, keys).toBe('no-digits')
      const left = field.blur(state)
      expect(left.state.text, keys).toBe(keys)
      expect(left.state.status, keys).toBe('invalid')
      expect(left.state.error?.code, keys).toBe('no-digits')
      expect(left.state.value, keys).toBeNull()
      expect(left.textChanged).toBe(false)
    }
    const { state } = typed('12.')
    expect(state.status).toBe('valid')
    expect(state.value).toBe('12')
  })

  test('NI-05 an invalid draft is never coerced: blur keeps the text exactly and reports the error', () => {
    const cases: Array<[string, NumericInputConfig, string]> = [
      ['1,5', {}, 'ambiguous-comma'],
      [`12${NNBSP}34`, {}, 'invalid-grouping'],
      ['1.2.3', {}, 'multiple-decimal'],
      ['12.345', { maxFractionDigits: 2 }, 'too-many-fraction-digits'],
      ['150', { max: 100 }, 'above-max'],
      ['3', { min: 5 }, 'below-min'],
      ['-50-', {}, 'sign-position'],
      ['1234567890123456', {}, 'too-large'],
    ]
    for (const [keys, config, error] of cases) {
      const { field, state } = typed(keys, config)
      expect(state.status, keys).toBe('invalid')
      expect(state.error?.code, keys).toBe(error)
      expect(state.value, keys).toBeNull()
      const left = field.blur(state, 1)
      expect(left.state.text, keys).toBe(keys)
      expect(left.state.error?.code, keys).toBe(error)
      expect(left.state.value, keys).toBeNull()
      expect(left.caret, keys).toBe(1)
      // …and coming back changes nothing either.
      expect(field.focus(left.state, 1).state.text, keys).toBe(keys)
    }
  })

  test('NI-06 a character that cannot be part of the number is refused whole, with the reason, and the state object is unchanged', () => {
    const { field, state } = typed('12')
    for (const [text, char, reason] of [
      ['a', 'a', 'invalid-character'],
      ['ج', 'ج', 'invalid-character'],
      ['%', '%', 'percent-not-allowed'],
      ['3x4', 'x', 'invalid-character'],
      ['\uff11', '\uff11', 'invalid-character'],
      ['\u200b', '\u200b', 'invalid-character'],
      [RLM, RLM, 'invalid-character'],
      ['\ud83d\ude00', '\ud83d\ude00', 'invalid-character'],
    ] as const) {
      const u = field.insert(state, text, 1)
      expect(u.state, text).toBe(state)
      expect(u.caret, text).toBe(1)
      expect(u.textChanged, text).toBe(false)
      expect(u.rejected, text).toEqual({ text, char, reason })
    }
    const unsigned = createNumericInput({ allowNegative: false })
    expect(unsigned.insert(unsigned.initial(), '-').rejected).toEqual({ text: '-', char: '-', reason: 'negative-not-allowed' })
    expect(unsigned.insert(unsigned.initial(), MINUS_SIGN).rejected?.reason).toBe('negative-not-allowed')
    expect(unsigned.insert(unsigned.initial(), '+5').state.value).toBe('5')
    expect(field.insert(state, '').state).toBe(state)
  })

  test('NI-07 a typed ASCII space becomes U+202F (same length), so Arabic-Indic groups keep their order; nothing else is rewritten', () => {
    const { state, caret } = typed('١ ٢٣٤ ٥٦٧')
    expect(state.text).toBe(`١${NNBSP}٢٣٤${NNBSP}٥٦٧`)
    expect(state.text).not.toContain(' ')
    expect(state.text.length).toBe(9)
    expect(caret).toBe(9)
    expect(state.value).toBe('1234567')
    expect(NUMERIC_SPACE).toBe(NNBSP)
    const field = createNumericInput()
    const viaDom = field.input(field.focus(field.initial()).state, '1 234', 3)
    expect(viaDom.state.text).toBe(`1${NNBSP}234`)
    expect(viaDom.caret).toBe(3)
    // Separators the person chose are kept as typed.
    expect(typed(`1${ARABIC_THOUSANDS}234`).state.text).toBe(`1${ARABIC_THOUSANDS}234`)
    expect(typed(`1${NBSP}234`).state.text).toBe(`1${NBSP}234`)
  })

  test('NI-08 transliterate rewrites digits into the display numerals as they are typed, one for one, in every direction', () => {
    for (const numerals of ['latn', 'arab', 'arabext'] as const) {
      for (const keys of ['1250.5', '١٢٥٠٫٥', '۱۲۵۰٫۵', '-١2۳,4']) {
        const { state, caret } = typed(keys, { numerals, transliterate: true })
        expect(state.text, `${numerals} ${keys}`).toBe(transliterateDigits(keys, numerals))
        expect(state.text.length).toBe(keys.length)
        expect(caret).toBe(keys.length)
      }
    }
    // In the middle of the draft the caret advances by exactly what was typed.
    const field = createNumericInput({ numerals: 'arab', transliterate: true })
    const start = field.insert(field.focus(field.initial()).state, '15')
    const middle = field.insert(start.state, '234', 1)
    expect(middle.state.text).toBe('١٢٣٤٥')
    expect(middle.caret).toBe(4)
    expect(middle.state.value).toBe('12345')
    const viaDom = field.input(middle.state, '١٢٣٤٥6', 6)
    expect(viaDom.state.text).toBe('١٢٣٤٥٦')
    expect(viaDom.caret).toBe(6)
    // Off by default.
    expect(typed('12', { numerals: 'arab' }).state.text).toBe('12')
  })

  test('NI-09 the ambiguous comma is an error with suggestions in the state; applying one settles it explicitly', () => {
    const { field, state } = typed('1,234')
    expect(state.status).toBe('invalid')
    expect(state.error).toEqual({ code: 'ambiguous-comma', char: ',' })
    expect(state.suggestions.map((s) => s.canonical)).toEqual(['1.234', '1234'])
    const grouping = field.applySuggestion(state, state.suggestions[1]!)
    expect(grouping.state.text).toBe('1234')
    expect(grouping.state.value).toBe('1234')
    expect(grouping.state.suggestions).toEqual([])
    expect(grouping.caret).toBe(4)
    const asDecimal = field.applySuggestion(state, state.suggestions[0]!)
    expect(asDecimal.state.text).toBe('1.234')
    expect(asDecimal.state.value).toBe('1.234')
    const arabic = typed(`١٢٣٤${ARABIC_COMMA}٥٠`, { numerals: 'arab' })
    expect(arabic.state.suggestions.map((s) => s.canonical)).toEqual(['1234.50'])
    expect(arabic.field.applySuggestion(arabic.state, arabic.state.suggestions[0]!).state.text).toBe(`١٢٣٤${ARABIC_DECIMAL}٥٠`)
    // A pinned field has no ambiguity.
    expect(typed('1,234', { groupSeparator: ',' }).state.value).toBe('1234')
    expect(typed('1,234', { decimalSeparator: ',' }).state.value).toBe('1.234')
  })
})

describe('blur and focus', () => {
  test('NI-10 blur formats the display, focus returns the plain editing form, the value never changes', () => {
    const cases: Array<[NumericInputConfig, string, string, string, string]> = [
      [{}, '1234567.5', '1,234,567.5', '1234567.5', '1234567.5'],
      [{ numerals: 'arab' }, '1234567.5', `١${NNBSP}٢٣٤${NNBSP}٥٦٧${ARABIC_DECIMAL}٥`, `١٢٣٤٥٦٧${ARABIC_DECIMAL}٥`, '1234567.5'],
      [{ numerals: 'arabext' }, '١٢٣٤', `۱${NNBSP}۲۳۴`, '۱۲۳۴', '1234'],
      [{ minFractionDigits: 2, maxFractionDigits: 2 }, '١٢٥٠٫٥', '1,250.50', '1250.5', '1250.5'],
      [{ grouping: false, numerals: 'arab' }, '1250', '١٢٥٠', '١٢٥٠', '1250'],
      [{ decimalSeparator: ',' }, '1250,5', '1.250,5', '1250,5', '1250.5'],
      [{}, `1${ARABIC_THOUSANDS}250`, '1,250', '1250', '1250'],
      [{}, '007.50', '7.50', '7.50', '7.50'],
      [{}, '٥٠-', '-50', '-50', '-50'],
    ]
    for (const [config, keys, shown, editing, value] of cases) {
      const { field, state } = typed(keys, config)
      const left = field.blur(state)
      expect(left.state.text, keys).toBe(shown)
      expect(left.state.value, keys).toBe(value)
      expect(left.state.focused).toBe(false)
      expect(left.valueChanged, keys).toBe(false)
      const back = field.focus(left.state)
      expect(back.state.text, keys).toBe(editing)
      expect(back.state.value, keys).toBe(value)
      expect(back.state.focused).toBe(true)
      expect(back.valueChanged, keys).toBe(false)
      expect(field.display(value), keys).toBe(shown)
      expect(field.editing(value), keys).toBe(editing)
      // Idempotent.
      expect(field.blur(left.state).state).toBe(left.state)
      expect(field.focus(back.state).state).toBe(back.state)
    }
  })

  test('NI-11 the caret keeps its digits when the text is regrouped on focus and blur', () => {
    const field = createNumericInput({ numerals: 'arab' })
    const shown = field.blur(type(field, field.focus(field.initial()).state, '1234567.5').state).state
    expect(shown.text).toBe(`١${NNBSP}٢٣٤${NNBSP}٥٦٧${ARABIC_DECIMAL}٥`)
    // caret index in the grouped display → caret index in the editing form «١٢٣٤٥٦٧٫٥»
    for (const [at, expected] of [[0, 0], [1, 1], [2, 1], [3, 2], [5, 4], [6, 4], [9, 7], [10, 8], [11, 9]] as const) {
      expect(field.focus(shown, at).caret, `caret ${at}`).toBe(expected)
    }
    const editingState = field.focus(shown).state
    for (const [at, expected] of [[0, 0], [1, 1], [2, 3], [4, 5], [7, 9], [8, 10], [9, 11]] as const) {
      expect(field.blur(editingState, at).caret, `caret ${at}`).toBe(expected)
    }
    expect(field.focus(shown).caret).toBe(9)
    expect(field.blur(editingState).caret).toBe(11)
  })

  test('NI-12 formatOnBlur: false leaves the draft as typed; a blank draft becomes the empty string', () => {
    const { field, state } = typed('١٢٥٠٫٥', { formatOnBlur: false })
    expect(field.blur(state).state.text).toBe('١٢٥٠٫٥')
    expect(field.focus(field.blur(state).state).state.text).toBe('١٢٥٠٫٥')
    const blank = typed('  ')
    expect(blank.state.text).toBe(`${NNBSP}${NNBSP}`)
    expect(blank.state.status).toBe('empty')
    const left = blank.field.blur(blank.state)
    expect(left.state.text).toBe('')
    expect(left.state.value).toBeNull()
    expect(left.caret).toBe(0)
  })
})

describe('deleting', () => {
  test('NI-13 backspace and delete remove exactly one character and return the caret, also across a group separator', () => {
    const { field, state } = typed(`١${ARABIC_THOUSANDS}٢٣٤`, {})
    // caret just after the separator: backspace removes the separator the person typed, nothing more.
    const back = field.delete(state, 'backward', 2)
    expect(back.state.text).toBe('١٢٣٤')
    expect(back.caret).toBe(1)
    expect(back.state.value).toBe('1234')
    expect(back.valueChanged).toBe(false)
    // caret just before the separator: delete removes it.
    const forward = field.delete(state, 'forward', 1)
    expect(forward.state.text).toBe('١٢٣٤')
    expect(forward.caret).toBe(1)
    // deleting a digit next to the separator leaves the grouping as typed — reported, not repaired.
    const digit = field.delete(state, 'backward', 1)
    expect(digit.state.text).toBe(`${ARABIC_THOUSANDS}٢٣٤`)
    expect(digit.caret).toBe(0)
    expect(digit.state.status).toBe('invalid')
    expect(digit.state.error?.code).toBe('invalid-grouping')
    expect(digit.state.value).toBeNull()
    expect(digit.valueChanged).toBe(true)
    // a selection across the separator
    const span = field.delete(state, 'backward', { start: 1, end: 3 })
    expect(span.state.text).toBe('١٣٤')
    expect(span.caret).toBe(1)
    expect(span.state.value).toBe('134')
    // reversed selection, forward key: same result
    expect(field.delete(state, 'forward', { start: 3, end: 1 }).state.text).toBe('١٣٤')
    // at the edges nothing happens and the state object is the same
    expect(field.delete(state, 'backward', 0).state).toBe(state)
    expect(field.delete(state, 'forward', state.text.length).state).toBe(state)
    expect(field.delete(state, 'backward').state.text).toBe(`١${ARABIC_THOUSANDS}٢٣`)
  })

  test('NI-14 word and line deletion follow the space-separated groups; a surrogate pair goes as one character', () => {
    const { field, state } = typed('12 345 678')
    expect(state.text).toBe(`12${NNBSP}345${NNBSP}678`)
    expect(field.delete(state, 'backward', 10, 'word').state.text).toBe(`12${NNBSP}345${NNBSP}`)
    expect(field.delete(state, 'backward', 7, 'word')).toMatchObject({ caret: 3, state: { text: `12${NNBSP}678` } })
    expect(field.delete(state, 'forward', 2, 'word')).toMatchObject({ caret: 2, state: { text: `12${NNBSP}678` } })
    expect(field.delete(state, 'backward', 6, 'line')).toMatchObject({ caret: 0, state: { text: `${NNBSP}678` } })
    expect(field.delete(state, 'forward', 6, 'line')).toMatchObject({ caret: 6, state: { text: `12${NNBSP}345` } })
    const emoji = field.input(state, '1\ud83d\ude002', 3)
    expect(emoji.state.status).toBe('invalid')
    expect(field.delete(emoji.state, 'backward', 3)).toMatchObject({ caret: 1, state: { text: '12', value: '12' } })
    expect(field.delete(emoji.state, 'forward', 1)).toMatchObject({ caret: 1, state: { text: '12', value: '12' } })
  })
})

describe('beforeInput and input', () => {
  test('NI-15 beforeInput routes every editing inputType and leaves composition, undo and unknown types to the browser', () => {
    const { field, state } = typed('1250')
    const at = (start: number, end = start) => ({ selectionStart: start, selectionEnd: end })
    expect(field.beforeInput(state, { inputType: 'insertText', data: '٫', ...at(2) })).toMatchObject({ handled: true, caret: 3, state: { text: '12٫50', value: '12.50' } })
    expect(field.beforeInput(state, { inputType: 'insertReplacementText', data: '99', ...at(0, 4) })).toMatchObject({ handled: true, caret: 2, state: { text: '99' } })
    expect(field.beforeInput(state, { inputType: 'insertText', data: 'x', ...at(2) })).toMatchObject({ handled: true, caret: 2, state: { text: '1250' }, rejected: { char: 'x' } })
    expect(field.beforeInput(state, { inputType: 'insertFromPaste', data: ' 7 EGP', ...at(0, 4) })).toMatchObject({ handled: true, state: { text: '7', value: '7' }, paste: { trailing: ' EGP' } })
    expect(field.beforeInput(state, { inputType: 'insertFromDrop', data: '3', ...at(4) })).toMatchObject({ handled: true, state: { text: '12503' } })
    expect(field.beforeInput(state, { inputType: 'deleteContentBackward', ...at(4) })).toMatchObject({ handled: true, caret: 3, state: { text: '125' } })
    expect(field.beforeInput(state, { inputType: 'deleteContentForward', ...at(0) })).toMatchObject({ handled: true, caret: 0, state: { text: '250' } })
    expect(field.beforeInput(state, { inputType: 'deleteWordBackward', ...at(4) })).toMatchObject({ handled: true, caret: 0, state: { text: '', value: null } })
    expect(field.beforeInput(state, { inputType: 'deleteWordForward', ...at(1) })).toMatchObject({ handled: true, caret: 1, state: { text: '1' } })
    expect(field.beforeInput(state, { inputType: 'deleteSoftLineBackward', ...at(3) })).toMatchObject({ handled: true, caret: 0, state: { text: '0' } })
    expect(field.beforeInput(state, { inputType: 'deleteHardLineForward', ...at(3) })).toMatchObject({ handled: true, caret: 3, state: { text: '125' } })
    expect(field.beforeInput(state, { inputType: 'deleteEntireSoftLine', ...at(2) })).toMatchObject({ handled: true, caret: 0, state: { text: '' } })
    expect(field.beforeInput(state, { inputType: 'deleteByCut', ...at(1, 3) })).toMatchObject({ handled: true, caret: 1, state: { text: '10' } })
    expect(field.beforeInput(state, { inputType: 'deleteByCut', ...at(2) }).state).toBe(state)
    expect(field.beforeInput(state, { inputType: 'insertLineBreak', ...at(2) })).toMatchObject({ handled: true, caret: 2 })
    expect(field.beforeInput(state, { inputType: 'insertLineBreak', ...at(2) }).state).toBe(state)
    for (const inputType of ['insertCompositionText', 'insertFromComposition', 'deleteCompositionText', 'historyUndo', 'historyRedo', 'formatBold', 'somethingNew']) {
      const u = field.beforeInput(state, { inputType, data: '٣', ...at(4) })
      expect(u.handled, inputType).toBe(false)
      expect(u.state, inputType).toBe(state)
    }
    expect(field.beforeInput(state, { inputType: 'insertFromPaste', data: null, ...at(4) }).handled).toBe(false)
    expect(field.beforeInput(state, { inputType: 'insertText', ...at(4) }).handled).toBe(false)
  })

  test('NI-16 input() takes what the DOM already did as is: unknown characters stay in the draft and make it invalid', () => {
    const { field, state } = typed('12')
    const composed = field.input(state, '12ج', 3)
    expect(composed.state.text).toBe('12ج')
    expect(composed.state.status).toBe('invalid')
    expect(composed.state.error).toEqual({ code: 'invalid-character', char: 'ج' })
    expect(composed.state.value).toBeNull()
    expect(composed.valueChanged).toBe(true)
    expect(composed.caret).toBe(3)
    const fixed = field.input(composed.state, '12٣', 3)
    expect(fixed.state.value).toBe('123')
    expect(field.input(state, '12').state).toBe(state)
    expect(field.input(state, '12', 99).caret).toBe(2)
    // Autofill while blurred is evaluated like any other text and is not formatted behind the person's back.
    const blurred = field.input(field.initial(), '١٢٣٤٫٥')
    expect(blurred.state).toMatchObject({ text: '١٢٣٤٫٥', value: '1234.5', focused: false })
  })
})

describe('paste', () => {
  test('NI-17 real pasted strings: marks, outer spaces, currency symbols and words are removed and each removal is reported', () => {
    const field = createNumericInput()
    const start = field.focus(field.initial()).state
    const cases: Array<{ pasted: string; text: string; value: string | null; error?: string; report: Partial<NonNullable<NumericInputUpdate['paste']>> }> = [
      { pasted: `${RLM}١٬٢٥٠٫٥٠ ر.س`, text: '١٬٢٥٠٫٥٠', value: '1250.50', report: { bidiControls: 1, trailing: ' ر.س', leading: '', trimmed: false } },
      { pasted: ' 1,250.50 EGP', text: '1,250.50', value: null, error: 'ambiguous-comma', report: { trimmed: true, trailing: ' EGP' } },
      { pasted: '1.250,50', text: '1.250,50', value: null, error: 'ambiguous-comma', report: { leading: '', trailing: '', bidiControls: 0, trimmed: false } },
      { pasted: '1 250,50', text: `1${NNBSP}250,50`, value: null, error: 'ambiguous-comma', report: { inserted: `1${NNBSP}250,50` } },
      { pasted: '١٢٥٠٫٥٠ ج.م.', text: '١٢٥٠٫٥٠', value: '1250.50', report: { trailing: ' ج.م.' } },
      { pasted: 'EGP 1250.50', text: '1250.50', value: '1250.50', report: { leading: 'EGP ' } },
      { pasted: '$1250', text: '1250', value: '1250', report: { leading: '$' } },
      { pasted: '\u20c1 1250', text: '1250', value: '1250', report: { leading: '\u20c1 ' } }, // the Saudi riyal sign
      { pasted: 'السعر: ٥٠ جنيهًا', text: '٥٠', value: '50', report: { leading: 'السعر: ', trailing: ' جنيهًا' } },
      { pasted: 'Rs.50', text: '50', value: '50', report: { leading: 'Rs.' } },
      { pasted: '.5 EGP', text: '.5', value: '0.5', report: { trailing: ' EGP' } },
      { pasted: 'EGP -50', text: '-50', value: '-50', report: { leading: 'EGP ' } },
      { pasted: `${MINUS_SIGN}50 ر.س`, text: `${MINUS_SIGN}50`, value: '-50', report: { trailing: ' ر.س' } },
      { pasted: '- 50', text: `-${NNBSP}50`, value: '-50', report: { leading: '' } },
      { pasted: '٥٠-', text: '٥٠-', value: '-50', report: { trailing: '' } },
      { pasted: `\u2067${LRM}1250${LRM}\u2069\n`, text: '1250', value: '1250', report: { bidiControls: 4, trimmed: true } },
      { pasted: '\t1250\r\n', text: '1250', value: '1250', report: { trimmed: true } },
      { pasted: '50kg', text: '50', value: '50', report: { trailing: 'kg' } },
    ]
    for (const c of cases) {
      const u = field.paste(start, c.pasted, 0)
      const label = JSON.stringify(c.pasted)
      expect(u.state.text, label).toBe(c.text)
      expect(u.state.value, label).toBe(c.value)
      expect(u.state.error?.code, label).toBe(c.error)
      expect(u.caret, label).toBe(c.text.length)
      expect(u.paste, label).toMatchObject({ original: c.pasted, inserted: c.text, rejected: null, ...c.report })
      expect(u.state.text, label).not.toMatch(/[ \u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/)
    }
  })

  test('NI-18 with the convention pinned, spreadsheet and chat formats paste straight into a value', () => {
    const comma = createNumericInput({ decimalSeparator: ',' })
    expect(comma.paste(comma.initial(), '1.250,50').state.value).toBe('1250.50')
    expect(comma.paste(comma.initial(), '1 250,50').state.value).toBe('1250.50')
    expect(comma.paste(comma.initial(), `1${NBSP}250,50 €`).state.value).toBe('1250.50')
    expect(comma.paste(comma.initial(), `${RLM}١٬٢٥٠٫٥٠ ر.س`).state.value).toBe('1250.50')
    const dot = createNumericInput({ groupSeparator: ',' })
    expect(dot.paste(dot.initial(), ' 1,250.50 EGP').state.value).toBe('1250.50')
    expect(dot.paste(dot.initial(), '1,250,000').state.value).toBe('1250000')
    expect(dot.paste(dot.initial(), `${RLM}١٬٢٥٠٫٥٠ ر.س`).state.value).toBe('1250.50')
    // Unpinned, the same strings are an explicit question, with the reading on offer.
    const open = createNumericInput()
    expect(open.paste(open.initial(), '1.250,50').state.suggestions.map((s) => s.canonical)).toEqual(['1250.50'])
    expect(open.paste(open.initial(), ' 1,250.50 EGP').state.suggestions.map((s) => s.canonical)).toEqual(['1250.50'])
  })

  test('NI-19 anything around the number that could change it is left in place, so the error is shown instead of a guess', () => {
    const field = createNumericInput()
    const paste = (text: string) => field.paste(field.initial(), text)
    // Accounting negative: stripping the parentheses would flip the sign.
    expect(paste('(50)')).toMatchObject({ state: { text: '(50)', status: 'invalid', value: null, error: { code: 'invalid-character', char: '(' } }, paste: { leading: '', trailing: '' } })
    // A dash after a word is punctuation or a minus — not ours to decide.
    expect(paste('Total - 50').state).toMatchObject({ text: `Total${NNBSP}-${NNBSP}50`, status: 'invalid', value: null })
    expect(paste('50- EGP').state).toMatchObject({ status: 'invalid', value: null })
    // Words that scale the number.
    for (const [text, word] of [['١٢ ألف', 'ألف'], ['12 أَلْف جنيه', 'أَلْف'], ['3 مليون', 'مليون'], ['٥ ملايين ريال', 'ملايين'], ['50k', 'k'], ['2.5M', 'M'], ['7 Million', 'Million']] as const) {
      const u = paste(text)
      expect(u.paste?.magnitudeWord, text).toBe(word)
      expect(u.paste?.trailing, text).toBe('')
      expect(u.state.status, text).toBe('invalid')
      expect(u.state.value, text).toBeNull()
    }
    // Two numbers, a date, a phone number: never one value.
    for (const text of ['50 - 100', '12/05/2026', '+20 100 123 4567', '10:30', '1e3', '12abc34']) {
      const u = paste(text)
      expect(u.state.status, text).toBe('invalid')
      expect(u.state.value, text).toBeNull()
    }
    // Nothing numeric at all: nothing is inserted, and the report says why.
    for (const text of ['', '   ', 'abc', 'ر.س', RLM]) {
      const u = paste(text)
      expect(u.state, JSON.stringify(text)).toBe(field.initial())
      expect(u.paste, JSON.stringify(text)).toMatchObject({ original: text, inserted: '', rejected: 'no-digits' })
    }
    // A percent sign belongs to the number; a plain number field then refuses it by name.
    expect(paste('خصم 15%').state).toMatchObject({ text: '15%', error: { code: 'percent-not-allowed' } })
  })

  test('NI-20 a paste replaces the selection and the caret lands after it', () => {
    const { field, state } = typed('100200')
    const u = field.paste(state, ' ٥٥ ', { start: 1, end: 5 })
    expect(u.state.text).toBe('1٥٥0')
    expect(u.state.value).toBe('1550')
    expect(u.caret).toBe(3)
    const translit = createNumericInput({ numerals: 'arab', transliterate: true })
    expect(translit.paste(translit.initial(), '1,250.50 EGP').state.text).toBe('١,٢٥٠.٥٠')
    expect(sanitizeNumericPaste(' ٥٠ ر.س')).toEqual({ original: ' ٥٠ ر.س', inserted: '٥٠', bidiControls: 0, trimmed: true, leading: '', trailing: ' ر.س', separators: 0, magnitudeWord: null, rejected: null })
  })
})

describe('step', () => {
  test('NI-21 stepping adds the step exactly, from the value, from empty (zero) and by a multiplier', () => {
    const field = createNumericInput({ step: '0.1' })
    let state = field.focus(field.initial('0.1')).state
    for (const expected of ['0.2', '0.3', '0.4']) {
      const u = field.step(state, 1)
      expect(u.state.value).toBe(expected) // 0.1 + 0.2 in floats is 0.30000000000000004
      expect(u.state.text).toBe(expected)
      expect(u.caret).toBe(expected.length)
      expect(u.step).toEqual({ applied: true, clamped: null, reason: null })
      state = u.state
    }
    expect(field.step(state, -1, { multiplier: 10 }).state.value).toBe('-0.6')
    const plain = createNumericInput()
    expect(plain.step(plain.initial(), 1).state).toMatchObject({ text: '1', value: '1' })
    expect(plain.step(plain.initial(), -1).state.value).toBe('-1')
    expect(plain.step(plain.initial('1.50'), 1).state.value).toBe('2.50')
    // Blurred: the display form. Focused: the editing form. Display numerals either way.
    const arabic = createNumericInput({ numerals: 'arab', step: 500 })
    expect(arabic.step(arabic.initial(1000), 1).state.text).toBe(`١${NNBSP}٥٠٠`)
    expect(arabic.step(arabic.focus(arabic.initial(1000)).state, 1).state.text).toBe('١٥٠٠')
  })

  test('NI-22 what happens at a bound is explicit: clamp (default), reject or none — and always reported', () => {
    const config = { min: 0, max: 10, step: 4 } as const
    const clamp = createNumericInput(config)
    const at8 = clamp.initial(8)
    expect(clamp.step(at8, 1)).toMatchObject({ state: { value: '10' }, step: { applied: true, clamped: 'max', reason: null } })
    expect(clamp.step(clamp.initial(2), -1)).toMatchObject({ state: { value: '0' }, step: { applied: true, clamped: 'min' } })
    expect(clamp.step(clamp.initial(10), 1)).toMatchObject({ valueChanged: false, step: { applied: true, clamped: 'max' } })
    const reject = createNumericInput({ ...config, stepClamp: 'reject' })
    const rejectAt8 = reject.initial(8)
    const refused = reject.step(rejectAt8, 1)
    expect(refused.state).toBe(rejectAt8)
    expect(refused).toMatchObject({ state: { value: '8' }, valueChanged: false, textChanged: false, step: { applied: false, clamped: 'max', reason: 'out-of-range' } })
    expect(reject.step(reject.initial(4), 1)).toMatchObject({ state: { value: '8' }, step: { applied: true, clamped: null } })
    const none = createNumericInput({ ...config, stepClamp: 'none' })
    expect(none.step(none.initial(8), 1)).toMatchObject({ state: { text: '12', value: null, status: 'invalid', error: { code: 'above-max', bound: '10' } }, step: { applied: true, clamped: null } })
    // The per-call option wins over the configuration.
    expect(clamp.step(at8, 1, { clamp: 'reject' }).step).toEqual({ applied: false, clamped: 'max', reason: 'out-of-range' })
    // No negatives allowed and no min: zero is the floor.
    const unsigned = createNumericInput({ allowNegative: false })
    expect(unsigned.step(unsigned.initial(), -1)).toMatchObject({ state: { value: '0' }, step: { clamped: 'min' } })
    // From empty with a minimum above the step, even under "reject", the first step lands inside the range.
    const high = createNumericInput({ min: 5, max: 9, stepClamp: 'reject' })
    expect(high.step(high.initial(), 1)).toMatchObject({ state: { value: '5' }, step: { applied: true, clamped: 'min' } })
  })

  test('NI-23 step never invents a value from a broken draft; a typed out-of-range draft steps back to the bound', () => {
    const { field, state } = typed('1,5')
    const u = field.step(state, 1)
    expect(u.state).toBe(state)
    expect(u.step).toEqual({ applied: false, clamped: null, reason: 'invalid-draft' })
    const dash = typed('-')
    expect(dash.field.step(dash.state, 1).step?.reason).toBe('invalid-draft')
    const ranged = typed('150', { max: 100 })
    expect(ranged.state.error?.code).toBe('above-max')
    expect(ranged.field.step(ranged.state, -1)).toMatchObject({ state: { text: '100', value: '100', status: 'valid' }, step: { applied: true, clamped: 'max' } })
    expect(usage(() => field.step(state, 1, { multiplier: 0 }))).toBe('invalid-option')
    expect(usage(() => field.step(state, 1, { multiplier: 1.5 }))).toBe('invalid-option')
  })
})

describe('kinds', () => {
  test('NI-24 percent: the sign is accepted on either side, the value is the figure as written, blur shows the sign', () => {
    for (const keys of ['12.5%', `١٢٫٥${ARABIC_PERCENT}`, '%12.5', '12.5']) {
      const { state } = typed(keys, { kind: 'percent' })
      expect(state.text, keys).toBe(keys)
      expect(state.value, keys).toBe('12.5')
    }
    const { field, state } = typed('١٢٫٥', { kind: 'percent', numerals: 'arab' })
    const shown = field.blur(state).state
    expect(shown.text).toBe(`١٢${ARABIC_DECIMAL}٥${ARABIC_PERCENT}`)
    expect(shown.value).toBe('12.5')
    expect(field.focus(shown).state.text).toBe(`١٢${ARABIC_DECIMAL}٥`)
    expect(field.focus(shown, shown.text.length).caret).toBe(4)
    expect(field.step(shown, 1).state.text).toBe(`١٣${ARABIC_DECIMAL}٥${ARABIC_PERCENT}`)
  })

  test('NI-25 integer: a decimal separator is refused by name; pasted or composed fractions are errors, not truncated', () => {
    const field = createNumericInput({ kind: 'integer' })
    const state = type(field, field.initial(), '12').state
    expect(field.insert(state, '.').rejected).toEqual({ text: '.', char: '.', reason: 'decimal-not-allowed' })
    expect(field.insert(state, ARABIC_DECIMAL).rejected?.reason).toBe('decimal-not-allowed')
    expect(field.insert(state, '.').state).toBe(state)
    const pasted = field.paste(field.initial(), '12.5')
    expect(pasted.state).toMatchObject({ text: '12.5', value: null, error: { code: 'too-many-fraction-digits', maxFractionDigits: 0 } })
    expect(field.blur(pasted.state).state.text).toBe('12.5')
    expect(type(field, field.initial(), `1${ARABIC_THOUSANDS}000`).state.value).toBe('1000')
    // Under a comma-decimal pin the dot groups, so it is typeable and the comma is the refused one.
    const pinned = createNumericInput({ kind: 'integer', decimalSeparator: ',' })
    expect(type(pinned, pinned.initial(), '1.000').state.value).toBe('1000')
    expect(pinned.insert(pinned.initial(), ',').rejected?.reason).toBe('decimal-not-allowed')
    expect(pinned.blur(type(pinned, pinned.focus(pinned.initial()).state, '1.000').state).state.text).toBe('1.000')
  })

  test('NI-26 digits (codes, OTP): leading zeros survive, the value is the ASCII digit string, length is enforced without truncating', () => {
    const otp = createNumericInput({ kind: 'digits', length: 6 })
    let { state } = type(otp, otp.focus(otp.initial()).state, '٠٠٤')
    expect(state).toMatchObject({ text: '٠٠٤', value: null, status: 'incomplete', error: { code: 'too-short', length: 6 } })
    ;({ state } = type(otp, state, '5۱2'))
    expect(state).toMatchObject({ text: '٠٠٤5۱2', value: '004512', status: 'valid', error: null })
    expect(otp.insert(state, '7')).toMatchObject({ rejected: { text: '7', char: '7', reason: 'too-long' } })
    expect(otp.insert(state, '7').state).toBe(state)
    expect(otp.insert(state, '7', { start: 5, end: 6 }).state.value).toBe('004517')
    for (const ch of ['-', '.', ' ', '%', 'a', ARABIC_THOUSANDS]) expect(otp.insert(otp.initial(), ch).rejected, JSON.stringify(ch)).toMatchObject({ char: ch, reason: 'invalid-character' })
    const short = type(otp, otp.focus(otp.initial()).state, '123').state
    expect(otp.blur(short).state).toMatchObject({ text: '123', value: null, status: 'invalid', error: { code: 'too-short', length: 6 } })
    expect(otp.step(state, 1)).toMatchObject({ step: { applied: false, reason: 'not-steppable' } })
    expect(otp.step(state, 1).state).toBe(state)
    // Paste from an SMS: the label and the grouping go, the digits stay, and the report says so.
    const sms = otp.paste(otp.initial(), `${RLM}رمز التحقق: ١٢٣ ٤٥٦`)
    expect(sms.state).toMatchObject({ text: '١٢٣٤٥٦', value: '123456', status: 'valid' })
    expect(sms.paste).toMatchObject({ bidiControls: 1, leading: 'رمز التحقق: ', separators: 1, rejected: null })
    expect(otp.paste(otp.initial(), 'G-004-512').state.value).toBe('004512')
    expect(otp.paste(otp.initial(), '1234567')).toMatchObject({ state: { text: '' }, paste: { inserted: '', rejected: 'too-long' } })
    expect(otp.paste(otp.initial(), 'Code 123456 expires in 5 minutes').paste?.rejected).toBe('invalid-character')
    expect(otp.paste(otp.initial(), 'no code').paste?.rejected).toBe('no-digits')
    // Display numerals on blur; the value stays ASCII.
    const arabic = createNumericInput({ kind: 'digits', numerals: 'arab' })
    const pin = arabic.blur(type(arabic, arabic.focus(arabic.initial()).state, '0042').state).state
    expect(pin).toMatchObject({ text: '٠٠٤٢', value: '0042' })
    expect(arabic.initial('0042')).toMatchObject({ text: '٠٠٤٢', value: '0042' })
    expect(usage(() => arabic.setValue(arabic.initial(), '12a'))).toBe('invalid-value')
    const ranged = createNumericInput({ kind: 'digits', minLength: 2, maxLength: 4 })
    expect(ranged.input(ranged.initial(), '12345').state.error).toEqual({ code: 'too-long', length: 4 })
    expect(ranged.input(ranged.initial(), '1').state.error).toEqual({ code: 'too-short', length: 2 })
    expect(ranged.input(ranged.initial(), '1 2').state.error).toEqual({ code: 'invalid-character', char: NNBSP })
  })
})

describe('values from outside, misuse, immutability', () => {
  test('NI-27 setValue and initial show a value in the right form and never accept a non-number', () => {
    const field = createNumericInput({ numerals: 'arab', minFractionDigits: 2 })
    expect(field.initial('1250.5')).toMatchObject({ text: `١${NNBSP}٢٥٠${ARABIC_DECIMAL}٥٠`, value: '1250.5', status: 'valid', focused: false })
    const focused = field.focus(field.initial()).state
    expect(field.setValue(focused, 1250.5)).toMatchObject({ state: { text: `١٢٥٠${ARABIC_DECIMAL}٥`, value: '1250.5', focused: true }, caret: 6, valueChanged: true })
    expect(field.setValue(field.initial('5'), null).state).toMatchObject({ text: '', value: null, status: 'empty' })
    const same = field.initial('5')
    expect(field.setValue(same, '5').state).toBe(same)
    expect(field.setValue(same, '5').valueChanged).toBe(false)
    expect(usage(() => field.setValue(same, '١٢'))).toBe('invalid-value')
    expect(usage(() => field.setValue(same, NaN))).toBe('invalid-value')
    // A value outside the configuration is shown and flagged, not adjusted.
    const bounded = createNumericInput({ max: 10, maxFractionDigits: 1 })
    expect(bounded.initial(11)).toMatchObject({ text: '11', value: null, error: { code: 'above-max' } })
    expect(bounded.initial('1.25')).toMatchObject({ text: '1.25', value: null, error: { code: 'too-many-fraction-digits' } })
  })

  test('NI-28 configuration mistakes throw at creation with a code and a fix', () => {
    const bad: Array<[NumericInputConfig, string]> = [
      [{ kind: 'money' as never }, 'invalid-option'],
      [{ numerals: 'roman' as never }, 'invalid-option'],
      [{ min: 10, max: 1 }, 'invalid-option'],
      [{ step: 0 }, 'invalid-option'],
      [{ step: -1 }, 'invalid-option'],
      [{ step: 'x' }, 'invalid-value'],
      [{ maxFractionDigits: -1 }, 'invalid-option'],
      [{ minFractionDigits: 3, maxFractionDigits: 2 }, 'invalid-option'],
      [{ kind: 'integer', minFractionDigits: 1 }, 'invalid-option'],
      [{ kind: 'digits', minLength: 5, maxLength: 4 }, 'invalid-option'],
      [{ decimalSeparator: ',', groupSeparator: ',' }, 'conflicting-separators'],
      [{ decimalSeparator: ';' as never }, 'invalid-option'],
    ]
    for (const [config, expected] of bad) expect(usage(() => createNumericInput(config)), JSON.stringify(config)).toBe(expected)
    try {
      createNumericInput({ step: 0 })
    } catch (e) {
      expect((e as NumberUsageError).fix).toContain('positive step')
    }
  })

  test('NI-29 states are frozen plain data, inputs are not mutated, and engines share nothing', () => {
    const config: NumericInputConfig = Object.freeze({ numerals: 'arab', min: 0 })
    const a = createNumericInput(config)
    const b = createNumericInput()
    const s0 = a.initial()
    const s1 = a.insert(s0, '5').state
    expect(Object.isFrozen(s0)).toBe(true)
    expect(Object.isFrozen(s1)).toBe(true)
    expect(s0).toEqual({ text: '', value: null, status: 'empty', error: null, suggestions: [], focused: false })
    expect(JSON.parse(JSON.stringify(s1))).toEqual(s1)
    const invalid = a.insert(s1, ',5').state
    expect(Object.isFrozen(invalid.error)).toBe(true)
    expect(Object.isFrozen(invalid.suggestions)).toBe(true)
    expect(a.config).toEqual(config)
    expect(b.blur(b.insert(b.focus(b.initial()).state, '1234').state).state.text).toBe('1,234')
    expect(a.blur(a.insert(a.focus(a.initial()).state, '1234').state).state.text).toBe(`١${NNBSP}٢٣٤`)
    // Carets outside the text are clamped, never trusted.
    expect(a.insert(s1, '6', 99).state.text).toBe('56')
    expect(a.insert(s1, '6', -5).state.text).toBe('65')
    expect(a.insert(s1, '6', NaN).state.text).toBe('56')
    expect(a.delete(s1, 'backward', { start: -3, end: 99 }).state.text).toBe('')
  })
})

describe('messages', () => {
  test('NI-38 every error and every refusal has a message and a fix in Arabic and English, in the requested numerals', () => {
    const otp = createNumericInput({ kind: 'digits', length: 6 })
    const short = otp.blur(otp.insert(otp.focus(otp.initial()).state, '123').state).state
    expect(describeNumericInputError(short.error!, { numerals: 'arab' })).toEqual({ code: 'too-short', message: 'الرمز أقصر من المطلوب.', fix: 'عدد الخانات المطلوب: ٦.' })
    expect(describeNumericInputError(short.error!, { language: 'en' })).toEqual({ code: 'too-short', message: 'The code is too short.', fix: 'Digits required: 6.' })
    expect(describeNumericInputError({ code: 'too-long', length: 4 }).fix).toBe('الحد الأقصى لعدد الخانات: 4.')
    const { state } = typed('12.345', { maxFractionDigits: 2 })
    expect(describeNumericInputError(state.error!, { language: 'en' })).toEqual({ code: 'too-many-fraction-digits', message: 'There are too many digits after the decimal separator.', fix: 'Maximum digits after the decimal separator: 2.' })
    const field = createNumericInput({ kind: 'integer', allowNegative: false })
    const reasons = [field.insert(field.initial(), '.'), field.insert(field.initial(), '-'), field.insert(field.initial(), '%'), field.insert(field.initial(), 'س'), otp.insert(otp.insert(otp.initial(), '123456').state, '7')]
    expect(reasons.map((u) => u.rejected?.reason)).toEqual(['decimal-not-allowed', 'negative-not-allowed', 'percent-not-allowed', 'invalid-character', 'too-long'])
    for (const u of reasons) {
      for (const language of ['ar', 'en'] as const) {
        const t = describeRejectedInput(u.rejected!, { language })
        expect(t.code).toBe(u.rejected!.reason)
        expect(t.message.length).toBeGreaterThan(5)
        expect(t.fix.length).toBeGreaterThan(5)
        expect(/[\u0600-\u06ff]/.test(t.message.replace(u.rejected!.char, ''))).toBe(language === 'ar') // the quoted character aside
      }
    }
    expect(describeRejectedInput(reasons[0]!.rejected!).message).toBe('يُقبل هنا عدد صحيح فقط.')
    expect(describeRejectedInput(reasons[3]!.rejected!).message).toBe('الرمز «س» لا يصلح في رقم.')
  })
})

describe('mapCaret', () => {
  test('NI-30 identity and same-length rewrites (transliteration, space replacement) keep the caret where it is', () => {
    for (const text of ['', '1250.5', '-١٬٢٥٠٫٥٠٪', 'abc']) for (let i = 0; i <= text.length; i++) expect(mapCaret(text, text, i)).toBe(i)
    const mixed = '-1٢۳,4٥۶.7'
    for (const numerals of ['latn', 'arab', 'arabext'] as const) {
      const after = transliterateDigits(mixed, numerals)
      for (let i = 0; i <= mixed.length; i++) expect(mapCaret(mixed, after, i), `${numerals} ${i}`).toBe(i)
    }
    const spaced = '12 345 678'
    for (let i = 0; i <= spaced.length; i++) expect(mapCaret(spaced, spaced.replace(/ /g, NNBSP), i)).toBe(i)
  })

  test('NI-31 grouping added, removed or changed: the caret keeps the same digits to its left', () => {
    const cases: Array<[string, string, number, number]> = [
      // before, after, caret before, caret after
      ['1234567', '1,234,567', 0, 0],
      ['1234567', '1,234,567', 1, 1],
      ['1234567', '1,234,567', 2, 3],
      ['1234567', '1,234,567', 4, 5],
      ['1234567', '1,234,567', 7, 9],
      ['1,234,567', '1234567', 1, 1],
      ['1,234,567', '1234567', 2, 1], // was just after the separator: stays against the same digit
      ['1,234,567', '1234567', 6, 4],
      ['1,234,567', '1234567', 9, 7],
      [`١${NNBSP}٢٣٤${ARABIC_DECIMAL}٥`, `١٢٣٤${ARABIC_DECIMAL}٥`, 2, 1],
      [`١${NNBSP}٢٣٤${ARABIC_DECIMAL}٥`, `١٢٣٤${ARABIC_DECIMAL}٥`, 6, 5], // after «٫»: stays after it
      [`١${NNBSP}٢٣٤${ARABIC_DECIMAL}٥`, `١٢٣٤${ARABIC_DECIMAL}٥`, 5, 4],
      [`١٢٣٤${ARABIC_DECIMAL}٥`, `١${NNBSP}٢٣٤${ARABIC_DECIMAL}٥`, 5, 6],
      ['1,234.5', `١${NNBSP}٢٣٤${ARABIC_DECIMAL}٥`, 2, 2], // separator replaced by another: still after it
      ['1234', '۱٬۲۳۴', 3, 4],
      ['1.250,50', '1250.50', 5, 4],
    ]
    for (const [before, after, caret, expected] of cases) expect(mapCaret(before, after, caret), `${before} → ${after} @${caret}`).toBe(expected)
  })

  test('NI-32 after a deletion that shortens a group, regrouping keeps the caret on the digit it was on', () => {
    // «12,345» with the caret at the end, backspace → raw «12,34» → regrouped «1,234»
    expect(mapCaret('12,34', '1,234', 5)).toBe(5)
    // «1,234,567», backspace just after the first separator removed the «1» → raw «,234,567» → «234,567»
    expect(mapCaret(',234,567', '234,567', 1)).toBe(0)
    // «١٬٢٣٤٬٥٦٧», the «٤» deleted with the caret left before the second separator → raw «١٬٢٣٬٥٦٧» → «١٢٣٬٥٦٧»
    expect(mapCaret('١٬٢٣٬٥٦٧', '١٢٣٬٥٦٧', 4)).toBe(3)
    // …and with the caret just after that separator
    expect(mapCaret('١٬٢٣٬٥٦٧', '١٢٣٬٥٦٧', 5)).toBe(4)
    // forward-delete of the digit after a separator: «1,|234» → raw «1,|34» → «1|34»
    expect(mapCaret('1,34', '134', 2)).toBe(1)
    // a whole group removed: «1,234,567» → select «234,» → raw «1,567» stays «1,567»
    expect(mapCaret('1,567', '1,567', 2)).toBe(2)
  })

  test('NI-33 leading zeros, padding, signs and percent signs do not drag the caret', () => {
    const cases: Array<[string, string, number, number]> = [
      ['007.5', '7.50', 2, 0], // the zeros to the left are gone
      ['007.5', '7.50', 3, 1],
      ['007.5', '7.50', 4, 2],
      ['007.5', '7.50', 5, 3],
      ['-007', '-7', 3, 1], // stays after the sign
      ['.5', '0.50', 1, 2], // after the separator
      ['.5', '0.50', 2, 3],
      ['.5', '0.50', 0, 0],
      ['12.5', '12.50', 4, 4],
      ['12.50', '12.5', 5, 4],
      ['0.00', '0', 4, 1],
      ['+5', '5', 1, 0],
      ['+5', '5', 2, 1],
      ['٥٠-', '-٥٠', 2, 3],
      ['٥٠-', '-٥٠', 1, 2],
      ['50', '50%', 2, 2],
      ['50%', '50', 3, 2],
      [`١٢${ARABIC_DECIMAL}٥${ARABIC_PERCENT}`, `١٢${ARABIC_DECIMAL}٥`, 5, 4],
      ['-12', '-١٢', 1, 1],
      [`${RLM}12`, '12', 1, 0],
      ['12', '99', 1, 1], // unrelated digits: same count, clamped
      ['123456', '7', 5, 1],
      ['', '1,234', 0, 0],
      ['1,234', '', 3, 0],
    ]
    for (const [before, after, caret, expected] of cases) expect(mapCaret(before, after, caret), `${JSON.stringify(before)} → ${JSON.stringify(after)} @${caret}`).toBe(expected)
    expect(mapCaret('1234', '1,234', 99)).toBe(5)
    expect(mapCaret('1234', '1,234', -1)).toBe(0)
    expect(mapCaret('1234', '1,234', NaN)).toBe(5)
    expect(mapCaret('1234', '1,234', 2.9)).toBe(3)
  })

  test('NI-34 seed 20261229: for 600 random numbers regrouped and transliterated, every caret keeps its digit count, stays in range and keeps its order', () => {
    const r = rng(20261229)
    const zeros = [0x30, 0x0660, 0x06f0]
    const digitsLeft = (text: string, caret: number) => (text.slice(0, caret).match(/[0-9\u0660-\u0669\u06f0-\u06f9]/g) ?? []).length
    const render = (integer: string, fraction: string, sign: string, group: string, decimalChar: string, zero: number, suffix: string) => {
      const parts: string[] = []
      for (let end = integer.length; end > 0; end -= 3) parts.unshift(integer.slice(Math.max(0, end - 3), end))
      const body = (group === '' ? integer : parts.join(group)) + (fraction ? decimalChar + fraction : '')
      return sign + body.replace(/[0-9]/g, (d) => String.fromCharCode(zero + Number(d))) + suffix
    }
    let carets = 0
    for (let i = 0; i < 600; i++) {
      const integer = String(int(r, 1, 9)) + Array.from({ length: int(r, 0, 11) }, () => String(int(r, 0, 9))).join('')
      const fraction = r() < 0.5 ? '' : Array.from({ length: int(r, 1, 4) }, () => String(int(r, 0, 9))).join('')
      const sign = pick(r, ['', '', '-', MINUS_SIGN])
      const suffix = pick(r, ['', '', '%', ARABIC_PERCENT])
      const groups = ['', ',', ARABIC_THOUSANDS, NNBSP, NBSP]
      const before = render(integer, fraction, sign, pick(r, groups), pick(r, ['.', ARABIC_DECIMAL]), pick(r, zeros), suffix)
      const after = render(integer, fraction, sign, pick(r, groups), pick(r, ['.', ARABIC_DECIMAL]), pick(r, zeros), pick(r, [suffix, '']))
      let previous = 0
      for (let caret = 0; caret <= before.length; caret++) {
        const mapped = mapCaret(before, after, caret)
        const label = `${JSON.stringify(before)} → ${JSON.stringify(after)} @${caret}`
        expect(mapped, label).toBeGreaterThanOrEqual(0)
        expect(mapped, label).toBeLessThanOrEqual(after.length)
        expect(digitsLeft(after, mapped), label).toBe(digitsLeft(before, caret))
        expect(mapped, label).toBeGreaterThanOrEqual(previous)
        previous = mapped
        carets++
      }
    }
    expect(carets).toBeGreaterThan(3000)
  })
})

describe('model properties and budget', () => {
  test('NI-35 seed 20261230: 600 random editing sessions match a naive string model — text, caret and value — and never contain an ASCII space', () => {
    const r = rng(20261230)
    const keys = ['0', '1', '5', '9', '٠', '٣', '٧', '۲', '۸', '.', ARABIC_DECIMAL, ',', ARABIC_THOUSANDS, ' ', '-', '+', 'x', '%', 'ج']
    const refused = new Set(['x', '%', 'ج'])
    let edits = 0
    for (let session = 0; session < 600; session++) {
      const numerals = pick(r, ['latn', 'arab', 'arabext'] as const)
      const transliterate = r() < 0.3
      const field = createNumericInput({ numerals, transliterate })
      let state = field.focus(field.initial()).state
      let model = ''
      let caret = 0
      const steps = int(r, 1, 14)
      for (let k = 0; k < steps; k++) {
        const start = int(r, 0, model.length)
        const end = r() < 0.2 ? int(r, start, model.length) : start
        const roll = r()
        let u: NumericInputUpdate
        if (roll < 0.7) {
          const key = pick(r, keys)
          u = field.insert(state, key, { start, end })
          if (refused.has(key)) {
            expect(u.state).toBe(state)
            expect(u.rejected?.char).toBe(key)
            caret = end
          } else {
            const written = transliterate ? transliterateDigits(key === ' ' ? NNBSP : key, numerals) : key === ' ' ? NNBSP : key
            model = model.slice(0, start) + written + model.slice(end)
            caret = start + written.length
            expect(u.rejected).toBeNull()
          }
        } else {
          const direction = roll < 0.85 ? 'backward' : 'forward'
          u = field.delete(state, direction, { start, end })
          if (start !== end) {
            model = model.slice(0, start) + model.slice(end)
            caret = start
          } else if (direction === 'backward') {
            model = model.slice(0, Math.max(0, start - 1)) + model.slice(start)
            caret = Math.max(0, start - 1)
          } else {
            model = model.slice(0, start) + model.slice(start + 1)
            caret = start
          }
        }
        const before = state
        state = u.state
        edits++
        expect(state.text).toBe(model)
        expect(u.caret).toBe(caret)
        expect(state.text).not.toContain(' ')
        expect(u.textChanged).toBe(before.text !== state.text)
        expect(u.valueChanged).toBe(before.value !== state.value)
        const parsed = parseNumber(model, { allowPercent: false })
        expect(state.value).toBe(parsed.canonical)
        expect(state.status).toBe(parsed.status === 'invalid' && parsed.error?.code === 'no-digits' ? 'incomplete' : parsed.status)
        expect(state.error?.code).toBe(parsed.error?.code)
        expect(state.status === 'valid' ? state.value !== null : state.value === null).toBe(true)
      }
      // Leaving the field: a valid draft is formatted to the same value, anything else is kept character for character.
      const left = field.blur(state).state
      if (state.status === 'valid') {
        expect(left.value).toBe(state.value)
        expect(left.text).toBe(field.display(state.value!))
        expect(field.focus(left).state.text).toBe(field.editing(state.value!))
      } else if (state.status === 'empty') expect(left.text).toBe('')
      else {
        expect(left.text).toBe(state.text)
        expect(left.value).toBeNull()
        expect(left.status).toBe('invalid')
      }
    }
    expect(edits).toBeGreaterThan(3000)
  })

  test('NI-36 seed 20261231: for 500 random values, blur → focus → blur is stable and focus → blur round-trips every caret into range', () => {
    const r = rng(20261231)
    for (let i = 0; i < 500; i++) {
      const numerals = pick(r, ['latn', 'arab', 'arabext'] as const)
      const pinned = pick(r, [{}, { decimalSeparator: ',' as const }, { groupSeparator: ',' as const }])
      const field = createNumericInput({ numerals, minFractionDigits: int(r, 0, 3), ...pinned })
      const scale = int(r, 0, 4)
      const value = `${r() < 0.3 ? '-' : ''}${int(r, 0, 99999999)}${scale ? '.' + String(int(r, 0, 10 ** scale - 1)).padStart(scale, '0') : ''}`
      const shown = field.initial(value)
      expect(shown.status).toBe('valid')
      const editing = field.focus(shown, int(r, 0, shown.text.length))
      expect(editing.caret).toBeLessThanOrEqual(editing.state.text.length)
      expect(parseNumber(editing.state.text, pinned).canonical).toBe(shown.value)
      const again = field.blur(editing.state, editing.caret)
      expect(again.state.text).toBe(shown.text)
      expect(again.state.value).toBe(shown.value)
      expect(again.caret).toBeLessThanOrEqual(again.state.text.length)
    }
  })

  test('NI-37 budget: 30,000 keystrokes with evaluation finish well inside 3 seconds', () => {
    const field = createNumericInput({ numerals: 'arab', transliterate: true })
    const started = performance.now()
    let valid = 0
    for (let round = 0; round < 2000; round++) {
      let state = field.focus(field.initial()).state
      for (const key of '1234567.891234 ') state = field.insert(state, key).state
      if (field.blur(field.delete(state, 'backward').state).state.status === 'valid') valid++
    }
    expect(valid).toBe(2000)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})
