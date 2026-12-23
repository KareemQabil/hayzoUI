import { describe, expect, test } from 'vitest'
import {
  OtpUsageError,
  createOtp,
  decimalDigitValue,
  describeOtpCell,
  describeOtpRejection,
  initialOtp,
  otpCells,
  otpCode,
  otpFromValue,
  otpInputHints,
  otpKeyAction,
  otpReducer,
  type OtpRejectCode,
  type OtpState,
} from './index'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const otp = createOtp()
const typeAll = (text: string, from: OtpState = otp.initial): OtpState => {
  let state = from
  for (const char of text) state = otp.input(state, char).state
  return state
}
const LRM = '\u200e'
const RLM = '\u200f'
const NBSP = '\u00a0'

describe('otp — smallest usage', () => {
  test('OTP-01 the README snippet: six cells, pasted Arabic-Indic digits become an ASCII code and complete fires', () => {
    const otp = createOtp()
    const { state, effects } = otp.paste(otp.initial, '١٢٣٤٥٦')

    expect(state.cells).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(otp.code(state)).toBe('123456')
    expect(effects).toContainEqual({ type: 'complete', code: '123456' })
  })
})

describe('otp — typing and numeral systems', () => {
  test('OTP-02 each digit fills the focused cell and moves focus one cell to the right; the last one completes', () => {
    let state = otp.initial
    const first = otp.input(state, '4')
    expect(first.state).toEqual({ cells: ['4', null, null, null, null, null], focused: 1 })
    expect(first.effects).toEqual([{ type: 'focus', index: 1 }])
    state = typeAll('20713', first.state)
    expect(state).toEqual({ cells: ['4', '2', '0', '7', '1', '3'], focused: 5 })
    expect(otp.code(state)).toBe('420713')
    const last = otp.input(typeAll('42071'), '3')
    expect(last.effects).toEqual([{ type: 'complete', code: '420713' }]) // focus is already on the last cell
  })

  test('OTP-03 Arabic-Indic, Extended (Persian) and Latin digits may be mixed; cells always hold ASCII', () => {
    expect(typeAll('١۲3٤۵6').cells).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(otp.code(typeAll('٠٠٠٠٠٠'))).toBe('000000') // leading zeros are characters, not a number
    expect(otp.code(typeAll('۰۹۸۷۶۵'))).toBe('098765')
  })

  test('OTP-04 digits of other numeral systems are accepted too: Devanagari, Bengali, fullwidth, mathematical', () => {
    expect(otp.code(typeAll('१२३४५६'))).toBe('123456')
    expect(otp.code(typeAll('০১২৩৪৫'))).toBe('012345')
    expect(otp.code(typeAll('１２３４５６'))).toBe('123456')
    expect(otp.code(typeAll('𝟏𝟚𝟛𝟜𝟝𝟞'))).toBe('123456') // astral code points, three different maths styles
  })

  test('OTP-05 every decimal-digit run in this engine’s Unicode tables is a multiple of ten, and values count 0…9 inside it', () => {
    const isDigit = /^\p{Nd}$/u
    let runs = 0
    let start = -1
    const close = (end: number): void => {
      expect((end - start + 1) % 10, `run U+${start.toString(16)}…U+${end.toString(16)}`).toBe(0)
      for (let code = start; code <= end; code++) {
        expect(decimalDigitValue(String.fromCodePoint(code)), `U+${code.toString(16)}`).toBe((code - start) % 10)
      }
      runs += 1
      start = -1
    }
    for (let code = 0; code <= 0x10ffff; code++) {
      const digit = (code < 0xd800 || code > 0xdfff) && isDigit.test(String.fromCodePoint(code))
      if (digit && start < 0) start = code
      if (!digit && start >= 0) close(code - 1)
    }
    expect(runs).toBeGreaterThan(30)
    expect(decimalDigitValue('٧')).toBe(7)
    expect(decimalDigitValue('۷')).toBe(7)
    for (const notDigit of ['a', 'ا', '½', '²', 'Ⅳ', '', '12', ' ']) expect(decimalDigitValue(notDigit), notDigit).toBeNull()
  })

  test('OTP-06 a character that is not a digit is rejected with a code, and nothing changes', () => {
    const state = typeAll('12')
    for (const bad of ['a', 'ب', '-', ' ', '.', '½', '٫']) {
      const result = otp.input(state, bad)
      expect(result.state, bad).toBe(state)
      expect(result.effects, bad).toEqual([{ type: 'rejected', code: 'INVALID_CHARACTER', text: bad }])
    }
    expect(otp.input(state, '').effects).toEqual([])
    expect(otp.input(state, LRM).effects).toEqual([]) // an invisible mark alone is nothing
  })
})

describe('otp — paste', () => {
  test('OTP-07 a pasted code is spread across the cells from the left and focus lands on the last cell', () => {
    const result = otp.paste(otp.initial, '482913')
    expect(result.state).toEqual({ cells: ['4', '8', '2', '9', '1', '3'], focused: 5 })
    expect(result.effects).toEqual([{ type: 'focus', index: 5 }, { type: 'complete', code: '482913' }])
  })

  test('OTP-08 spaces, no-break spaces, dashes and bidi marks between groups are dropped; the digits keep their order', () => {
    expect(otp.code(otp.paste(otp.initial, '482 913').state)).toBe('482913')
    expect(otp.code(otp.paste(otp.initial, '482-913').state)).toBe('482913')
    expect(otp.code(otp.paste(otp.initial, `٤٨٢${NBSP}٩١٣`).state)).toBe('482913')
    expect(otp.code(otp.paste(otp.initial, `${LRM}482913${RLM}\n`).state)).toBe('482913')
    expect(otp.code(otp.paste(otp.initial, '\u2066٤٨٢ ٩١٣\u2069').state)).toBe('482913')
  })

  test('OTP-09 strict paste refuses text that is not just the code, and refuses a code that is too long', () => {
    const cases: Array<[string, OtpRejectCode]> = [
      ['رمز التحقق: 482913', 'PASTE_INVALID'],
      ['482913.', 'PASTE_INVALID'],
      ['4829135', 'PASTE_TOO_LONG'],
      ['482 913 7', 'PASTE_TOO_LONG'],
      [' - ', 'PASTE_INVALID'],
    ]
    for (const [text, code] of cases) {
      const result = otp.paste(otp.initial, text)
      expect(result.state, text).toBe(otp.initial)
      expect(result.effects, text).toEqual([{ type: 'rejected', code, text }])
    }
    expect(otp.paste(otp.initial, '').effects).toEqual([])
  })

  test('OTP-10 a fragment is pasted at the focused cell when it fits, and refused when it would run past the last cell', () => {
    const two = typeAll('12') // focus on cell 2
    const fits = otp.paste(two, '345')
    expect(fits.state).toEqual({ cells: ['1', '2', '3', '4', '5', null], focused: 5 })
    const four = typeAll('1234') // focus on cell 4, two cells left
    const overflow = otp.paste(four, '567')
    expect(overflow.state).toBe(four)
    expect(overflow.effects).toEqual([{ type: 'rejected', code: 'PASTE_TOO_LONG', text: '567' }])
  })

  test('OTP-11 a full-length code replaces everything wherever focus is', () => {
    const partial = typeAll('999')
    const result = otp.paste(partial, '٤٨٢٩١٣')
    expect(result.state.cells).toEqual(['4', '8', '2', '9', '1', '3'])
    expect(result.effects).toContainEqual({ type: 'complete', code: '482913' })
  })

  test('OTP-12 extract mode takes the one six-digit run out of an SMS, and refuses when there are none or several', () => {
    const lenient = createOtp({ paste: 'extract' })
    const sms = 'رمز التحقق الخاص بك هو ٤٨٢٩١٣ صالح لمدة 5 دقائق'
    expect(lenient.code(lenient.paste(lenient.initial, sms).state)).toBe('482913')
    expect(lenient.code(lenient.paste(lenient.initial, 'Your code: 482913.').state)).toBe('482913')
    expect(lenient.paste(lenient.initial, 'code 482913 ref 771204').effects).toEqual([
      { type: 'rejected', code: 'PASTE_AMBIGUOUS', text: 'code 482913 ref 771204' },
    ])
    expect(lenient.paste(lenient.initial, 'call 19123 now').effects[0]).toMatchObject({ code: 'PASTE_INVALID' })
    // The same SMS is refused in the default strict mode.
    expect(otp.paste(otp.initial, sms).effects[0]).toMatchObject({ code: 'PASTE_INVALID' })
  })

  test('OTP-13 several characters arriving as one input (SMS autofill, an IME) are handled as a paste', () => {
    const result = otp.input(otp.initial, '٤٨٢٩١٣')
    expect(otp.code(result.state)).toBe('482913')
    expect(otp.input(otp.initial, '48a913').effects[0]).toMatchObject({ type: 'rejected', code: 'PASTE_INVALID' })
  })
})

describe('otp — deleting and moving', () => {
  test('OTP-14 Backspace empties a filled cell and stays; on an empty cell it steps left and empties that one', () => {
    const full = typeAll('123456') // focus on cell 5, filled
    const once = otp.key(full, { key: 'Backspace' })
    expect(once.state).toEqual({ cells: ['1', '2', '3', '4', '5', null], focused: 5 })
    const twice = otp.key(once.state, { key: 'Backspace' })
    expect(twice.state).toEqual({ cells: ['1', '2', '3', '4', null, null], focused: 4 })
    expect(twice.effects).toEqual([{ type: 'focus', index: 4 }])
    const empty = otp.key(otp.initial, { key: 'Backspace' })
    expect(empty.state).toBe(otp.initial)
    expect(empty.handled).toBe(true)
  })

  test('OTP-15 six digits then six Backspaces leaves six empty cells: one character per press', () => {
    let state = typeAll('123456')
    for (let i = 0; i < 6; i++) state = otp.key(state, { key: 'Backspace' }).state
    expect(state).toEqual({ cells: [null, null, null, null, null, null], focused: 0 })
  })

  test('OTP-16 Delete empties the focused cell in place; focus cannot pass the gap until it is filled', () => {
    let state = otp.focus(typeAll('123456'), 2).state
    state = otp.key(state, { key: 'Delete' }).state
    expect(state).toEqual({ cells: ['1', '2', null, '4', '5', '6'], focused: 2 })
    expect(otp.code(state)).toBeNull()
    expect(otp.key(state, { key: 'ArrowRight' }).state).toBe(state)
    expect(otp.focus(state, 5).state).toBe(state)
    const refilled = otp.input(state, '٩')
    expect(refilled.state.cells).toEqual(['1', '2', '9', '4', '5', '6'])
    expect(refilled.effects).toContainEqual({ type: 'complete', code: '129456' })
  })

  test('OTP-17 arrows are physical in every interface: ArrowLeft is the previous cell, ArrowRight the next — the API has no direction', () => {
    expect(otpKeyAction({ key: 'ArrowLeft' })).toEqual({ type: 'move', to: 'prev' })
    expect(otpKeyAction({ key: 'ArrowRight' })).toEqual({ type: 'move', to: 'next' })
    expect(otpKeyAction.length).toBe(1) // one parameter: the key. No dir to pass, so RTL cannot mirror it.
    const state = typeAll('1234') // focus 4
    expect(otp.key(state, { key: 'ArrowLeft' }).state.focused).toBe(3)
    expect(otp.key(otp.key(state, { key: 'ArrowLeft' }).state, { key: 'ArrowRight' }).state.focused).toBe(4)
    expect(otp.key(state, { key: 'Home' }).state.focused).toBe(0)
    expect(otp.key(otp.key(state, { key: 'Home' }).state, { key: 'End' }).state.focused).toBe(4) // the first empty cell
    expect(otp.key(otp.initial, { key: 'ArrowLeft' }).state).toBe(otp.initial)
    expect(otpInputHints().dir).toBe('ltr')
  })

  test('OTP-18 clicking a cell beyond the first empty one lands on the first empty cell; odd indexes are clamped', () => {
    const state = typeAll('12')
    expect(otp.focus(state, 5).state.focused).toBe(2)
    expect(otp.focus(state, 0).state.focused).toBe(0)
    expect(otp.focus(state, -4).state.focused).toBe(0)
    expect(otp.focus(state, Number.NaN).state.focused).toBe(0)
    expect(otp.focus(state, 99).state.focused).toBe(2)
    expect(otp.focus(typeAll('123456'), 99).state.focused).toBe(5)
  })

  test('OTP-19 character keys, Tab and chords are not ours; the reducer ignores them as key actions', () => {
    const state = typeAll('12')
    for (const key of [{ key: '5' }, { key: 'Tab' }, { key: 'Enter' }, { key: 'ArrowLeft', alt: true }, { key: 'Backspace', ctrl: true }, { key: 'v', meta: true }]) {
      const result = otp.key(state, key)
      expect(result.handled, key.key).toBe(false)
      expect(result.state).toBe(state)
      expect(otp.reduce(state, { type: 'key', key }).state).toBe(state)
    }
    expect(otp.reduce(state, { type: 'key', key: { key: 'Backspace' } }).state.cells[1]).toBeNull()
  })
})

describe('otp — completion, value, view', () => {
  test('OTP-20 complete fires when the last gap closes and again when a complete code is edited, not when nothing changed', () => {
    const full = typeAll('123456')
    const same = otp.input(full, '6') // retyping the same digit in the last cell
    expect(same.state).toBe(full)
    expect(same.effects).toEqual([])
    const edited = otp.input(full, '٠')
    expect(edited.effects).toEqual([{ type: 'complete', code: '123450' }])
    expect(otp.paste(full, '123456').effects).toEqual([])
  })

  test('OTP-21 the value is null until every cell is filled; clear empties and refocuses the first cell', () => {
    expect(otp.code(otp.initial)).toBeNull()
    expect(otp.code(typeAll('12345'))).toBeNull()
    const cleared = otp.clear(typeAll('123456'))
    expect(cleared.state).toEqual(initialOtp())
    expect(cleared.effects).toEqual([{ type: 'focus', index: 0 }])
    expect(otp.clear(otp.initial).state).toBe(otp.initial)
  })

  test('OTP-22 alphanumeric codes keep ASCII letters as typed, normalise digits, and still refuse Arabic letters', () => {
    const mixed = createOtp({ length: 4, type: 'alphanumeric' })
    const state = mixed.paste(mixed.initial, 'aB-٣9').state
    expect(mixed.code(state)).toBe('aB39')
    expect(mixed.input(mixed.initial, 'ب').effects).toEqual([{ type: 'rejected', code: 'INVALID_CHARACTER', text: 'ب' }])
    expect(otpInputHints({ type: 'alphanumeric' })).toMatchObject({ inputMode: 'text', autoCapitalize: 'characters' })
    expect(describeOtpRejection('INVALID_CHARACTER', { type: 'alphanumeric' })).toBe('الرمز حروف إنجليزية وأرقام فقط.')
  })

  test('OTP-23 programmatic values: null is empty, digits in any system are normalised, a bad value is a typed error', () => {
    expect(otpFromValue(null)).toEqual(initialOtp())
    expect(otpFromValue('٤٨٢')).toEqual({ cells: ['4', '8', '2', null, null, null], focused: 3 })
    expect(otpCode(otp.fromValue('482913'))).toBe('482913')
    const codeOf = (run: () => unknown): string => {
      try {
        run()
      } catch (error) {
        expect(error).toBeInstanceOf(OtpUsageError)
        expect((error as OtpUsageError).fix.length).toBeGreaterThan(0)
        return (error as OtpUsageError).code
      }
      return 'no error'
    }
    expect(codeOf(() => otpFromValue('4829135'))).toBe('INVALID_VALUE')
    expect(codeOf(() => otpFromValue('48x'))).toBe('INVALID_VALUE')
    expect(codeOf(() => createOtp({ length: 0 }))).toBe('INVALID_LENGTH')
    expect(codeOf(() => createOtp({ length: 2.5 }))).toBe('INVALID_LENGTH')
    expect(codeOf(() => otpReducer(initialOtp(), { type: 'clear' }, { length: 1000 }))).toBe('INVALID_LENGTH')
  })

  test('OTP-24 cells can be drawn in Arabic-Indic digits while the stored characters stay ASCII; one cell is the tab stop', () => {
    const state = typeAll('٤٨2')
    const cells = otpCells(state, { numerals: 'arab' })
    expect(cells.map((c) => c.display)).toEqual(['٤', '٨', '٢', '', '', ''])
    expect(cells.map((c) => c.char)).toEqual(['4', '8', '2', null, null, null])
    expect(cells.filter((c) => c.tabStop).map((c) => c.index)).toEqual([3])
    expect(otp.cells(state).map((c) => c.display).join('')).toBe('482')
    expect(otpInputHints()).toEqual({ dir: 'ltr', inputMode: 'numeric', autoComplete: 'one-time-code', autoCapitalize: 'off', maxLength: 6 })
  })

  test('OTP-25 cell names and rejection sentences have Arabic and English defaults', () => {
    expect(describeOtpCell(1, 6)).toBe('الخانة ٢ من ٦')
    expect(describeOtpCell(1, 6, { numerals: 'latn' })).toBe('الخانة 2 من 6')
    expect(describeOtpCell(1, 6, { language: 'en' })).toBe('Character 2 of 6')
    const codes: OtpRejectCode[] = ['INVALID_CHARACTER', 'PASTE_INVALID', 'PASTE_TOO_LONG', 'PASTE_AMBIGUOUS']
    for (const code of codes) {
      expect(describeOtpRejection(code)).toMatch(/[\u0600-\u06ff]/)
      expect(describeOtpRejection(code, { language: 'en' })).toMatch(/^[A-Z]/)
    }
  })
})

describe('otp — properties', () => {
  test('OTP-26 seed 0x0791, 1500 actions: the reducer agrees with a naive array-and-cursor model', () => {
    const random = mulberry32(0x0791)
    const digitSets = ['0123456789', '٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹']
    for (let round = 0; round < 50; round++) {
      const length = 1 + Math.floor(random() * 8)
      const engine = createOtp({ length })
      let state = engine.initial
      const cells: (string | null)[] = new Array<string | null>(length).fill(null)
      let cursor = 0
      const limit = (): number => (cells.indexOf(null) === -1 ? length - 1 : cells.indexOf(null))
      for (let step = 0; step < 30; step++) {
        const roll = random()
        if (roll < 0.45) {
          const value = Math.floor(random() * 10)
          state = engine.input(state, digitSets[Math.floor(random() * 3)]![value]!).state
          cells[cursor] = String(value)
          cursor += 1
        } else if (roll < 0.65) {
          state = engine.key(state, { key: 'Backspace' }).state
          if (cells[cursor] !== null) cells[cursor] = null
          else if (cursor > 0) {
            cursor -= 1
            cells[cursor] = null
          }
        } else if (roll < 0.72) {
          state = engine.key(state, { key: 'Delete' }).state
          cells[cursor] = null
        } else if (roll < 0.86) {
          const key = (['ArrowLeft', 'ArrowRight', 'Home', 'End'] as const)[Math.floor(random() * 4)]!
          state = engine.key(state, { key }).state
          cursor = key === 'Home' ? 0 : key === 'End' ? length - 1 : cursor + (key === 'ArrowRight' ? 1 : -1)
        } else {
          const index = Math.floor(random() * (length + 2)) - 1
          state = engine.focus(state, index).state
          cursor = index
        }
        cursor = Math.max(0, Math.min(cursor, limit()))
        const where = `round ${round} step ${step}`
        expect(state.cells, where).toEqual(cells)
        expect(state.focused, where).toBe(cursor)
        expect(engine.code(state), where).toBe(cells.includes(null) ? null : cells.join(''))
      }
    }
  })

  test('OTP-27 seed 0x0792, 800 pastes: any mix of numeral systems, separators and bidi marks yields the same ASCII code', () => {
    const random = mulberry32(0x0792)
    const zeros = [0x30, 0x660, 0x6f0, 0x966, 0xff10, 0x1d7ce]
    const noise = [' ', NBSP, '\u202f', '-', '\u2011', LRM, RLM, '\u061c', '\u2068', '\u2069', '\t']
    for (let i = 0; i < 800; i++) {
      const length = 4 + Math.floor(random() * 5)
      const engine = createOtp({ length })
      let expected = ''
      let text = ''
      for (let k = 0; k < length; k++) {
        const value = Math.floor(random() * 10)
        expected += String(value)
        if (random() < 0.3) text += noise[Math.floor(random() * noise.length)]!
        text += String.fromCodePoint(zeros[Math.floor(random() * zeros.length)]! + value)
      }
      if (random() < 0.3) text += noise[Math.floor(random() * noise.length)]!
      const result = engine.paste(engine.initial, text)
      expect(engine.code(result.state), JSON.stringify(text)).toBe(expected)
      expect(result.effects).toContainEqual({ type: 'complete', code: expected })
    }
  })
})
