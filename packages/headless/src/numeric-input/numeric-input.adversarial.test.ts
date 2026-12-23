/**
 * @hayzo/headless/numeric-input — adversarial suite written by the independent reviewer. IDs NI-39 …
 * Evidence level: unit-verified only (Node, no browser). Invisible characters are written as \u escapes on purpose.
 */
import { describe, expect, test } from 'vitest'
import { NumberUsageError, formatNumber, parseNumber, transliterateDigits, type NumberNumerals } from '@hayzo/arabic/number'
import { NUMERIC_SPACE, createNumericInput, describeNumericInputError, mapCaret, sanitizeNumericPaste, type NumericInput, type NumericInputConfig, type NumericInputState } from './index'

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
const ARABIC_PERCENT = '\u066a'
const MINUS_SIGN = '\u2212'
const RLM = '\u200f'
const LRM = '\u200e'
const LRI = '\u2066'
const PDI = '\u2069'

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

describe('reviewer: paste must not change the number by removing a word', () => {
  const field = createNumericInput()
  const paste = (text: string) => field.paste(field.focus(field.initial()).state, text)

  test('NI-39 a spelled-out minus is left in place: «سالب ٥٠», «ناقص 50», "minus 50" never paste as fifty', () => {
    for (const text of ['\u0633\u0627\u0644\u0628 \u0665\u0660', '\u0646\u0627\u0642\u0635 50', 'minus 50', 'Minus 50 EGP', 'negative 50', 'NEG 50', '\u0665\u0660 \u0628\u0627\u0644\u0633\u0627\u0644\u0628', '\u0633\u064e\u0627\u0644\u0650\u0628 \u0665\u0660', '\u0633\u0640\u0627\u0644\u0628 \u0665\u0660', '\u0627\u0644\u0631\u0635\u064a\u062f: \u0633\u0627\u0644\u0628 \u0665\u0660 \u062c\u0646\u064a\u0647\u064b\u0627']) {
      const u = paste(text)
      const label = JSON.stringify(text)
      expect(u.state.value, label).toBeNull()
      expect(u.state.status, label).toBe('invalid')
      expect(u.state.error?.code, label).toBe('invalid-character')
      expect(u.paste?.leading, label).toBe('')
      expect(u.paste?.trailing, label).toBe('')
      // The whole text is in the draft, so the person sees what was pasted.
      expect(u.state.text.replace(/\u202f/g, ' '), label).toBe(text)
    }
    // The sign itself still pastes, on either side.
    expect(paste('-50 EGP').state.value).toBe('-50')
    expect(paste(`\u0631.\u0633 \u0665\u0660${MINUS_SIGN}`).state.value).toBe('-50')
  })

  test('NI-40 a spelled-out fraction is left in place: «٥ ونصف», «5 ونص», "5 and a half" never paste as five', () => {
    for (const text of ['\u0665 \u0648\u0646\u0635\u0641', '5 \u0648\u0646\u0635', '5 \u0648 \u0646\u0635\u0641', '\u0665 \u0648\u0631\u0628\u0639', '5 \u0648\u062b\u0644\u062b', '\u0665 \u062c\u0646\u064a\u0647 \u0648\u0646\u0635\u0641', '\u0665 \u0648\u0646\u0650\u0635\u0652\u0641', '5 and a half', '5 and a quarter', '\u0646\u0635\u0641 5', 'half 5']) {
      const u = paste(text)
      const label = JSON.stringify(text)
      expect(u.state.value, label).toBeNull()
      expect(u.state.status, label).toBe('invalid')
      expect(u.paste?.trailing, label).toBe('')
      expect(u.paste?.leading, label).toBe('')
    }
    // Words that merely contain those letters are ordinary words and are removed as before.
    expect(paste('\u0665\u0660 \u0646\u0635\u064a\u0628').state.value).toBe('50') // «نصيب»
    expect(paste('\u0627\u0644\u0631\u0628\u0639 \u0627\u0644\u062b\u0627\u0644\u062b: \u0665\u0660').state.value).toBe('50') // «الربع الثالث: ٥٠»
    expect(paste('50 halves').state.value).toBe('50')
  })

  test('NI-41 more words that scale a number are recognised: hundred, lakh, crore, dozen, «ألوف», «مئتين», «دستة»', () => {
    for (const [text, word] of [['5 hundred', 'hundred'], ['5 Hundreds', 'Hundreds'], ['5 lakh', 'lakh'], ['2 crore', 'crore'], ['3 dozen', 'dozen'], ['\u0665 \u0623\u0644\u0648\u0641', '\u0623\u0644\u0648\u0641'], ['3 \u0645\u0626\u062a\u064a\u0646', '\u0645\u0626\u062a\u064a\u0646'], ['2 \u062f\u0633\u062a\u0629', '\u062f\u0633\u062a\u0629'], ['7 trillions', 'trillions'], ['\u0665 \u0628\u0644\u0627\u064a\u064a\u0646', '\u0628\u0644\u0627\u064a\u064a\u0646']] as const) {
      const u = paste(text)
      expect(u.paste?.magnitudeWord, text).toBe(word)
      expect(u.state.value, text).toBeNull()
      expect(u.state.status, text).toBe('invalid')
    }
  })

  test('NI-42 a hyphen glued to a word is not a minus: «COVID-19» and «A-50» stay whole; a sign set apart by a space still counts', () => {
    for (const text of ['COVID-19', 'A-50', 'EGP-50', '\u0631.\u0633-\u0665\u0660', `SKU${MINUS_SIGN}7`, 'Q+3', 'v-.5']) {
      const u = paste(text)
      const label = JSON.stringify(text)
      expect(u.state.value, label).toBeNull()
      expect(u.state.status, label).toBe('invalid')
      expect(u.state.text, label).toBe(text)
      expect(u.paste?.leading, label).toBe('')
    }
    expect(paste('EGP -50')).toMatchObject({ state: { text: '-50', value: '-50' }, paste: { leading: 'EGP ' } })
    expect(paste('\u0631.\u0633 -\u0665\u0660')).toMatchObject({ state: { value: '-50' }, paste: { leading: '\u0631.\u0633 ' } })
    expect(paste('-50').state.value).toBe('-50')
    expect(paste('+50').state.value).toBe('50')
    // A percent sign glued to a word is still the number's percent sign (refused by name in a plain number field).
    expect(paste('\u062e\u0635\u0645%15').state).toMatchObject({ text: '%15', error: { code: 'percent-not-allowed' } })
  })

  test('NI-43 seed 20261303: 600 pastes of «words number words» — harmless words are removed and the value is the number; one value-changing word anywhere and there is no value', () => {
    const r = rng(20261303)
    const harmless = ['EGP', 'SAR', 'USD', '\u062c.\u0645', '\u0631.\u0633', '\u062c\u0646\u064a\u0647', '\u062c\u0646\u064a\u0647\u064b\u0627', '\u0631\u064a\u0627\u0644', '\u0627\u0644\u0633\u0639\u0631:', '\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a:', 'Total:', '\u0641\u0642\u0637', 'only', '$', '\u20ac', '\u00a3', 'kg', '\u0643\u062c\u0645']
    const changing = ['\u0633\u0627\u0644\u0628', '\u0646\u0627\u0642\u0635', 'minus', '\u0648\u0646\u0635\u0641', '\u0648\u0646\u0635', '\u0648\u0631\u0628\u0639', '\u0623\u0644\u0641', '\u0645\u0644\u064a\u0648\u0646', 'thousand', 'k', 'hundred', 'lakh', 'half']
    let withValue = 0
    let withoutValue = 0
    for (let i = 0; i < 600; i++) {
      const integer = String(int(r, 1, 9)) + Array.from({ length: int(r, 0, 6) }, () => String(int(r, 0, 9))).join('')
      const fraction = r() < 0.5 ? '' : String(int(r, 0, 9)) + String(int(r, 1, 9))
      const numerals = pick(r, ['latn', 'arab', 'arabext'] as const)
      const number = transliterateDigits(integer + (fraction ? (numerals === 'latn' ? '.' : ARABIC_DECIMAL) + fraction : ''), numerals)
      const expected = integer + (fraction ? '.' + fraction : '')
      const before = Array.from({ length: int(r, 0, 2) }, () => pick(r, harmless))
      const after = Array.from({ length: int(r, 0, 2) }, () => pick(r, harmless))
      const poison = r() < 0.4
      // A scaling word counts where it scales: right after the number. A minus or fraction word counts anywhere.
      if (poison) {
        const word = pick(r, changing)
        const scaling = ['\u0623\u0644\u0641', '\u0645\u0644\u064a\u0648\u0646', 'thousand', 'k', 'hundred', 'lakh'].includes(word)
        if (scaling) after.unshift(word)
        else if (r() < 0.5) before.splice(int(r, 0, before.length), 0, word)
        else after.splice(int(r, 0, after.length), 0, word)
      }
      const text = `${pick(r, ['', ' ', RLM, `${LRI}`])}${before.join(' ')}${before.length ? ' ' : ''}${number}${after.length ? ' ' : ''}${after.join(' ')}${pick(r, ['', ' ', '\n', PDI])}`
      const u = paste(text)
      const label = JSON.stringify(text)
      if (poison) {
        expect(u.state.value, label).toBeNull()
        expect(u.state.status, label).toBe('invalid')
        withoutValue++
      } else {
        expect(u.state.value, label).toBe(expected)
        expect(u.state.text, label).toBe(number)
        expect(u.paste?.rejected, label).toBeNull()
        withValue++
      }
      expect(u.state.text, label).not.toMatch(/[ \u200e\u200f\u2066-\u2069]/)
    }
    expect(withValue).toBeGreaterThan(200)
    expect(withoutValue).toBeGreaterThan(150)
  })

  test('NI-44 zero-width characters, quotes and other punctuation around or inside a pasted number are never dropped silently', () => {
    for (const text of ['5\u200b0', '5\u200d0', '"50"', "'50'", '50;', '50!', '~50', '\u224850', '#50', '50\u00b0', '50\u00bd', '5\u00b2', '50\u00d73', '50 x 3', '<50', '>50', '[50]', '{50}', '50\u060c', '50\u061b', '\u061f50', '50/']) {
      const u = paste(text)
      const label = JSON.stringify(text)
      expect(u.state.value, label).toBeNull()
      expect(u.state.status, label).toBe('invalid')
      expect(u.state.text, label).toBe(text.replace(/ /g, NNBSP))
    }
    // A byte-order mark at the edge is whitespace and goes with the trim.
    expect(paste('\ufeff50')).toMatchObject({ state: { text: '50', value: '50' }, paste: { trimmed: true } })
    // A very long paste is handled in one pass and refused as a whole by the parser, not truncated.
    const long = '9'.repeat(100_000)
    const started = performance.now()
    const big = paste(long)
    expect(big.state.text.length).toBe(100_000)
    expect(big.state.error?.code).toBe('too-large')
    expect(paste(`${'\u0633'.repeat(50_000)} 5`).state.value).toBe('5')
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

describe('reviewer: caret before the first digit', () => {
  test('NI-45 mapCaret keeps a caret that sits after the sign in front of a zero added by formatting, in every digit system', () => {
    // «-|.5» → «-|0.5»: the caret was after the sign and stays there.
    expect(mapCaret('-.5', '-0.5', 1)).toBe(1)
    // «-.|5» → «-0.|5» and «.|5» → «0.|5»: after the decimal mark it stays after the decimal mark.
    expect(mapCaret('-.5', '-0.5', 2)).toBe(3)
    expect(mapCaret('.5', '0.5', 1)).toBe(2)
    expect(mapCaret('.5', '0.5', 0)).toBe(0)
    expect(mapCaret('.5', '0.5', 2)).toBe(3)
    // Arabic-Indic and Extended digits, Arabic decimal mark, minus sign U+2212 rewritten as "-".
    expect(mapCaret(`${MINUS_SIGN}${ARABIC_DECIMAL}\u0665`, `-\u0660${ARABIC_DECIMAL}\u0665`, 1)).toBe(1)
    expect(mapCaret(`${MINUS_SIGN}${ARABIC_DECIMAL}\u0665`, `-\u0660${ARABIC_DECIMAL}\u0665`, 2)).toBe(3)
    expect(mapCaret(`${ARABIC_DECIMAL}\u06f5`, `\u06f0${ARABIC_DECIMAL}\u06f5`, 1)).toBe(2)
    expect(mapCaret(`${MINUS_SIGN}5`, '-5', 1)).toBe(1)
    // No zero was added: a mark that moved to the other side does not pull the caret across a digit.
    expect(mapCaret('%5', '5%', 1)).toBe(0)
    expect(mapCaret('%0.5', '0.5%', 1)).toBe(0)
    expect(mapCaret('-5', '5', 1)).toBe(0)
    expect(mapCaret('+5', '5.00', 1)).toBe(0)
    expect(mapCaret('- 5', '-5', 2)).toBe(1)
    expect(mapCaret('-5', '-5.00', 1)).toBe(1)
    // A sign that was dropped does not hand its place to the decimal mark: «+|.5» → «|.5», «+.|5» → «.|5».
    expect(mapCaret('+.5', '.5', 1)).toBe(0)
    expect(mapCaret('+.5', '.5', 2)).toBe(1)
    expect(mapCaret('-.5', '-.50', 1)).toBe(1)
    expect(mapCaret(`+${ARABIC_DECIMAL}\u0665`, `${ARABIC_DECIMAL}\u0665`, 1)).toBe(0)
    // A surrogate pair in front of the digits is never split.
    expect(mapCaret('\ud83d\ude005', '\ud83d\ude005.0', 1)).toBe(2)
  })

  test('NI-46 seed 20261304: for 600 drafts with a sign and no integer digit, every caret maps into range, never moves backwards, and blur keeps the digits to its left', () => {
    const r = rng(20261304)
    for (let i = 0; i < 600; i++) {
      const numerals = pick(r, ['latn', 'arab', 'arabext'] as const)
      const fraction = transliterateDigits(String(int(r, 1, 9)) + (r() < 0.5 ? String(int(r, 0, 9)) : ''), numerals)
      const sign = pick(r, ['', '-', MINUS_SIGN, '+'])
      const mark = pick(r, ['.', ARABIC_DECIMAL])
      const draft = `${sign}${mark}${fraction}`
      const { field, state } = typed(draft, { numerals, minFractionDigits: int(r, 0, 3) })
      expect(state.status, draft).toBe('valid')
      let previous = -1
      for (let caret = 0; caret <= draft.length; caret++) {
        const u = field.blur(state, caret)
        expect(u.caret, `${JSON.stringify(draft)} @${caret}`).toBeGreaterThanOrEqual(0)
        expect(u.caret, `${JSON.stringify(draft)} @${caret}`).toBeLessThanOrEqual(u.state.text.length)
        expect(u.caret, `${JSON.stringify(draft)} @${caret}`).toBeGreaterThanOrEqual(previous)
        previous = u.caret
        // Naive model: digits of the fraction to the left of the caret are still to its left.
        const fractionDigitsLeft = Math.max(0, caret - sign.length - 1)
        const shownLeft = u.state.text.slice(0, u.caret).replace(/[^0-9\u0660-\u0669\u06f0-\u06f9]/g, '').length
        if (fractionDigitsLeft > 0) expect(shownLeft, `${JSON.stringify(draft)} @${caret}`).toBe(fractionDigitsLeft + 1) // + the zero added in front
        else expect(shownLeft, `${JSON.stringify(draft)} @${caret}`).toBeLessThanOrEqual(1)
        // After the sign only: the caret must not have crossed the decimal mark.
        if (caret <= sign.length) expect(u.state.text.slice(0, u.caret), `${JSON.stringify(draft)} @${caret}`).not.toMatch(/[.\u066b]/)
      }
    }
  })
})

describe('reviewer: configuration is checked when the engine is created', () => {
  test('NI-47 a step finer than the field allows, display digits out of range, and prototype names as numerals all throw at creation with a fix', () => {
    expect(usage(() => createNumericInput({ kind: 'integer', step: '0.5' }))).toBe('invalid-option')
    expect(usage(() => createNumericInput({ maxFractionDigits: 2, step: '0.001' }))).toBe('invalid-option')
    expect(usage(() => createNumericInput({ maxFractionDigits: 0, step: 0.1 }))).toBe('invalid-option')
    expect(usage(() => createNumericInput({ minFractionDigits: 1001 }))).toBe('invalid-option')
    expect(usage(() => createNumericInput({ numerals: 'constructor' as NumberNumerals }))).toBe('invalid-option')
    expect(usage(() => createNumericInput({ numerals: 'toString' as NumberNumerals, kind: 'digits' }))).toBe('invalid-option')
    try {
      createNumericInput({ kind: 'integer', step: '0.5' })
      expect.unreachable()
    } catch (e) {
      expect((e as NumberUsageError).fix).toContain('maxFractionDigits')
      expect((e as Error).message).toContain('0.5')
    }
    // A whole step written with padding zeros is a whole step: the zeros never reach the draft.
    const whole = createNumericInput({ kind: 'integer', step: '5.00' })
    const up = whole.step(whole.initial('10'), 1)
    expect(up.state).toMatchObject({ text: '15', value: '15', status: 'valid' })
    const cents = createNumericInput({ maxFractionDigits: 2, step: '0.250' })
    expect(cents.step(cents.initial('1'), 1).state).toMatchObject({ value: '1.25', status: 'valid' })
    // Allowed steps keep working, and `digits` ignores step entirely.
    expect(createNumericInput({ maxFractionDigits: 2, step: '0.01' }).step(createNumericInput().initial('1'), 1).state.value).toBe('1.01')
    expect(createNumericInput({ kind: 'digits', step: '0.5' }).step(createNumericInput({ kind: 'digits' }).initial('12'), 1).step).toEqual({ applied: false, clamped: null, reason: 'not-steppable' })
  })

  test('NI-48 stepping stays exact and inside the field: 1000 steps of 0.1 are exactly 100.0, bounds are reached exactly, an applied step always leaves a valid value', () => {
    const field = createNumericInput({ step: '0.1', min: 0, max: 100 })
    let state = field.focus(field.initial()).state
    for (let i = 0; i < 1000; i++) {
      const u = field.step(state, 1)
      expect(u.step?.applied).toBe(true)
      expect(u.state.status).toBe('valid')
      state = u.state
    }
    expect(state.value).toBe('100.0')
    const over = field.step(state, 1)
    expect(over.step).toEqual({ applied: true, clamped: 'max', reason: null })
    expect(over.state.value).toBe('100')
    for (let i = 0; i < 1000; i++) state = field.step(state, -1).state
    expect(parseNumber(state.value).value?.sign).toBe(0)
    expect(field.step(state, -1).step?.clamped).toBe('min')
    // Arabic-Indic display: the stepped text is in the display numerals and reads back to the value.
    const arab = createNumericInput({ numerals: 'arab', step: '0.5' })
    const s = arab.step(arab.focus(arab.initial('1249.5')).state, 1).state
    expect(s.text).toBe(`\u0661\u0662\u0665\u0660${ARABIC_DECIMAL}\u0660`)
    expect(s.value).toBe('1250.0')
    expect(arab.blur(s).state.text).toBe(`\u0661${NNBSP}\u0662\u0665\u0660${ARABIC_DECIMAL}\u0660`)
  })
})

describe('reviewer: repetition, blurred states, symmetry', () => {
  test('NI-49 input() with the text already shown changes nothing — a blurred «1,250.5» stays the value 1250.5', () => {
    const { field, state } = typed('1250.5')
    const blurred = field.blur(state).state
    expect(blurred).toMatchObject({ text: '1,250.5', value: '1250.5', status: 'valid', focused: false })
    const same = field.input(blurred, blurred.text)
    expect(same.state).toBe(blurred)
    expect(same.textChanged).toBe(false)
    expect(same.valueChanged).toBe(false)
    expect(same.caret).toBe(blurred.text.length)
    expect(field.input(blurred, blurred.text, 2).caret).toBe(2)
    // A real change while blurred (autofill) is read as text, comma question included.
    const changed = field.input(blurred, '2,500')
    expect(changed.state).toMatchObject({ text: '2,500', value: null, status: 'invalid', error: { code: 'ambiguous-comma' }, focused: false })
    expect(changed.state.suggestions.map((s) => s.canonical)).toEqual(['2.500', '2500'])
    // The same in Arabic-Indic display and in a percent field.
    for (const config of [{ numerals: 'arab' }, { kind: 'percent', numerals: 'arab' }, { decimalSeparator: ',' }, { numerals: 'arabext', minFractionDigits: 2 }] as NumericInputConfig[]) {
      const f = createNumericInput(config)
      const b = f.initial('1250.5')
      expect(f.input(b, b.text).state, JSON.stringify(config)).toBe(b)
    }
  })

  test('NI-50 seed 20261305: for 500 random values and configurations blur, focus and setValue are idempotent and blur → focus → blur → focus settles on the same two texts', () => {
    const r = rng(20261305)
    for (let i = 0; i < 500; i++) {
      const config: NumericInputConfig = {
        numerals: pick(r, ['latn', 'arab', 'arabext'] as const),
        kind: pick(r, ['decimal', 'percent'] as const),
        minFractionDigits: int(r, 0, 3),
        grouping: r() < 0.8,
        transliterate: r() < 0.5,
      }
      if (r() < 0.3) config.decimalSeparator = ','
      const field = createNumericInput(config)
      const value = `${r() < 0.3 ? '-' : ''}${int(r, 0, 9999999)}${r() < 0.5 ? '.' + int(r, 1, 999) : ''}`
      const label = `${value} ${JSON.stringify(config)}`
      const blurred = field.initial(value)
      expect(blurred.status, label).toBe('valid')
      expect(field.blur(blurred).state, label).toBe(blurred)
      expect(field.setValue(blurred, value).state, label).toBe(blurred)
      const focused = field.focus(blurred).state
      expect(field.focus(focused).state, label).toBe(focused)
      expect(focused.value, label).toBe(blurred.value)
      // The editing text is what the person would type: it reads back to the same value with no question asked.
      expect(field.input(field.focus(field.initial()).state, focused.text).state.value, label).toBe(blurred.value)
      const again = field.blur(focused).state
      expect(again.text, label).toBe(blurred.text)
      expect(again.value, label).toBe(blurred.value)
      expect(field.focus(again).state.text, label).toBe(focused.text)
      expect(again.text, label).not.toContain(' ')
      expect(focused.text, label).not.toContain(' ')
      expect(Object.isFrozen(again), label).toBe(true)
    }
  })

  test('NI-51 the right-to-left and left-to-right ways of writing a sign or a percent are the same value and the same display', () => {
    for (const numerals of ['latn', 'arab', 'arabext'] as const) {
      const fifty = transliterateDigits('50', numerals)
      const leading = typed(`-${fifty}`, { numerals })
      const trailing = typed(`${fifty}-`, { numerals })
      const unicode = typed(`${fifty}${MINUS_SIGN}`, { numerals })
      expect(trailing.state.value, numerals).toBe('-50')
      expect(unicode.state.value, numerals).toBe('-50')
      expect(leading.state.value, numerals).toBe('-50')
      const shown = leading.field.blur(leading.state).state.text
      expect(trailing.field.blur(trailing.state).state.text, numerals).toBe(shown)
      expect(unicode.field.blur(unicode.state).state.text, numerals).toBe(shown)
      expect(shown, numerals).toBe(formatNumber('-50', { numerals }))
      // Percent on either side, with either sign.
      const forms = [`${fifty}%`, `%${fifty}`, `${fifty}${ARABIC_PERCENT}`, `${ARABIC_PERCENT}${fifty}`, `${ARABIC_PERCENT} ${fifty}`, `${fifty} %`]
      const texts = forms.map((form) => {
        const t = typed(form, { numerals, kind: 'percent' })
        expect(t.state.value, `${numerals} ${JSON.stringify(form)}`).toBe('50')
        expect(t.state.text, `${numerals} ${JSON.stringify(form)}`).not.toContain(' ')
        return t.field.blur(t.state).state.text
      })
      expect(new Set(texts).size, numerals).toBe(1)
    }
    // A trailing minus on a blurred-then-focused field: the editing form puts the sign first and the caret stays on its digit.
    const { field, state } = typed('\u0665\u0660-', { numerals: 'arab' })
    const blurred = field.blur(state, 2)
    expect(blurred.state.text).toBe('-\u0665\u0660')
    expect(blurred.caret).toBe(3)
  })

  test('NI-52 marks, letters and emoji are refused whole while typing; arriving through input() they stay in the draft as an error; a surrogate pair is deleted as one', () => {
    const field = createNumericInput()
    const start = field.focus(field.initial('5')).state
    for (const ch of ['\u0640', '\u064e', '\u0651', '\u200b', '\u200d', RLM, LRM, '\ud83d\ude00', '\ud835\udfcf', '\uff15', '\u0967', '\n', '\t', '\u062c', 'e', '(', '/', '\u2013']) {
      const u = field.insert(start, ch)
      const label = JSON.stringify(ch)
      expect(u.state, label).toBe(start)
      expect(u.rejected, label).toEqual({ text: ch, char: ch, reason: 'invalid-character' })
      // All or nothing: a good digit next to a bad character is not inserted either.
      const mixed = field.insert(start, `7${ch}7`)
      expect(mixed.state, label).toBe(start)
      expect(mixed.rejected?.char, label).toBe(ch)
      // Through input() the draft is the DOM's text, reported as invalid, never cleaned.
      const composed = field.input(start, `5${ch}`)
      if (ch === RLM || ch === LRM) {
        expect(composed.state.value, label).toBe('5') // direction marks cannot change a number
      } else if (ch === '\n' || ch === '\t') {
        expect(composed.state.value, label).toBe('5') // outer whitespace
      } else {
        expect(composed.state.text, label).toBe(`5${ch}`)
        expect(composed.state.value, label).toBeNull()
        expect(composed.state.error, label).toEqual({ code: 'invalid-character', char: ch })
      }
    }
    const emoji = field.input(start, '5\ud83d\ude006', 3).state
    const back = field.delete(emoji, 'backward', 3)
    expect(back.state.text).toBe('56')
    expect(back.caret).toBe(1)
    const forward = field.delete(emoji, 'forward', 1)
    expect(forward.state.text).toBe('56')
    expect(forward.caret).toBe(1)
    expect(forward.state.value).toBe('56')
  })

  test('NI-53 a draft of spaces only is empty (null), not zero and not an error; blur clears it', () => {
    const { field, state } = typed('   ')
    expect(state.text).toBe(NNBSP.repeat(3))
    expect(state.text).not.toContain(' ')
    expect(state).toMatchObject({ value: null, status: 'empty', error: null })
    expect(field.blur(state).state).toMatchObject({ text: '', value: null, status: 'empty', error: null, focused: false })
    expect(field.step(state, 1).state.value).toBe('1') // empty counts as zero for a step, and only for a step
    for (const text of ['', ' ', NBSP, RLM, `${LRI}${PDI}`, '\n']) {
      const u = field.input(field.focus(field.initial()).state, text)
      expect(u.state.status, JSON.stringify(text)).toBe('empty')
      expect(u.state.value, JSON.stringify(text)).toBeNull()
    }
    // Zero is a value in every digit system and survives blur as zero.
    for (const zero of ['0', '\u0660', '\u06f0', '0.00', '-0']) {
      const z = typed(zero)
      expect(z.state.status, zero).toBe('valid')
      expect(z.state.value === '0' || z.state.value === '0.00', zero).toBe(true)
      expect(z.field.blur(z.state).state.value, zero).toBe(z.state.value)
    }
  })

  test('NI-54 digit strings: mixed digit systems give one ASCII value, leading zeros survive every step, separators and marks in a paste are reported, a long paste is refused whole', () => {
    const otp = createNumericInput({ kind: 'digits', length: 6, numerals: 'arab', transliterate: true })
    const start = otp.focus(otp.initial()).state
    const mixed = type(otp, start, '0\u0660\u06f04\u0665\u06f6')
    expect(mixed.state).toMatchObject({ text: '\u0660\u0660\u0660\u0664\u0665\u0666', value: '000456', status: 'valid' })
    expect(otp.blur(mixed.state).state).toMatchObject({ text: '\u0660\u0660\u0660\u0664\u0665\u0666', value: '000456' })
    expect(otp.focus(otp.blur(mixed.state).state).state.value).toBe('000456')
    const pasted = otp.paste(start, `${RLM}\u0631\u0645\u0632 \u0627\u0644\u062a\u062d\u0642\u0642: \u0660\u0660\u0661${NBSP}\u0662\u0663\u0664${LRM}`)
    expect(pasted.state.value).toBe('001234')
    expect(pasted.paste).toMatchObject({ bidiControls: 2, separators: 1, rejected: null })
    expect(pasted.caret).toBe(6)
    // Too many digits: nothing is inserted, nothing truncated.
    const tooLong = otp.paste(start, '1234567')
    expect(tooLong.state).toBe(start)
    expect(tooLong.paste?.rejected).toBe('too-long')
    const huge = otp.paste(start, '1'.repeat(100_000))
    expect(huge.state).toBe(start)
    // Replacing a selection counts the digits that leave.
    const full = type(otp, start, '123456').state
    expect(otp.paste(full, '99', { start: 0, end: 2 }).state.value).toBe('993456')
    expect(otp.insert(full, '9', { start: 5, end: 6 }).state.value).toBe('123459')
    expect(otp.insert(full, '9', 6).rejected?.reason).toBe('too-long')
    // A group separator or a decimal mark between the digits is not a digit-string separator.
    for (const text of [`1${ARABIC_THOUSANDS}234`, '12.34', '12,34', '12/34', `12${ARABIC_DECIMAL}34`]) {
      expect(sanitizeNumericPaste(text, 'digits').rejected, text).toBe('invalid-character')
    }
    // An incomplete code is "incomplete" while focused and an error with the required length once left.
    const short = type(otp, start, '12').state
    expect(short.status).toBe('incomplete')
    const left = otp.blur(short).state
    expect(left).toMatchObject({ status: 'invalid', value: null, error: { code: 'too-short', length: 6 } })
    expect(describeNumericInputError(left.error!, { numerals: 'arab' }).fix).toContain('\u0666')
    expect(NUMERIC_SPACE).toBe(NNBSP)
  })
})
