/**
 * Adversarial tests added by the independent review of @hayzo/headless/otp.
 * Same conventions as otp.test.ts; IDs continue from OTP-27.
 */
import { describe, expect, test } from 'vitest'
import { OtpUsageError, createOtp, decimalDigitValue, otpCode, type OtpState } from './index'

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

describe('otp — review: invisible characters and look-alikes', () => {
  test('OTP-28 a soft hyphen, zero-width characters and a trailing newline inside a pasted code are dropped silently', () => {
    for (const text of ['123\u00ad456', '1\u200b2\u200c3\u200d4\u20605\ufeff6', '١٢٣٤٥٦\r\n', '\t123 456\u3000']) {
      const result = otp.paste(otp.initial, text)
      expect(otpCode(result.state), JSON.stringify(text)).toBe('123456')
      expect(result.effects.at(-1)).toEqual({ type: 'complete', code: '123456' })
    }
  })

  test('OTP-29 tashkeel, tatweel, the Arabic comma, superscripts and Roman numerals are not digits: refused, nothing changes', () => {
    const cases: [string, string][] = [
      ['١\u064b', 'PASTE_INVALID'], // a digit carrying fathatan: two code points, not a code
      ['١٢٣\u0640٤٥٦', 'PASTE_INVALID'], // tatweel used as a dash
      ['123،456', 'PASTE_INVALID'],
      ['١٢٣٫٤٥٦', 'PASTE_INVALID'], // Arabic decimal separator
    ]
    for (const [text, code] of cases) {
      const result = otp.paste(otp.initial, text)
      expect(result.state, JSON.stringify(text)).toBe(otp.initial)
      expect(result.effects).toEqual([{ type: 'rejected', code, text }])
    }
    for (const char of ['²', 'Ⅷ', '½', '٪', 'ـ', '\u064b', 'ا', '一']) {
      expect(decimalDigitValue(char), char).toBeNull()
      const result = otp.input(otp.initial, char)
      expect(result.state).toBe(otp.initial)
      expect(result.effects).toEqual([{ type: 'rejected', code: 'INVALID_CHARACTER', text: char }])
    }
  })

  test('OTP-30 empty input is a no-op; a typed bidi mark alone is a no-op; whitespace-only or mark-only pastes are refused', () => {
    expect(otp.paste(otp.initial, '')).toEqual({ state: otp.initial, effects: [] })
    expect(otp.input(otp.initial, '')).toEqual({ state: otp.initial, effects: [] })
    expect(otp.input(otp.initial, '\u200f')).toEqual({ state: otp.initial, effects: [] })
    expect(otp.input(otp.initial, '\u2067\u2069')).toEqual({ state: otp.initial, effects: [] })
    for (const text of ['   ', '\u00a0\u202f', '\u200f\u200e', '- - -']) {
      const result = otp.paste(otp.initial, text)
      expect(result.state).toBe(otp.initial)
      expect(result.effects).toEqual([{ type: 'rejected', code: 'PASTE_INVALID', text }])
    }
  })

  test('OTP-31 digits outside the BMP are one character each; half a surrogate pair is refused', () => {
    // MATHEMATICAL BOLD DIGIT ONE…, ADLAM DIGIT NINE: two UTF-16 units, one code point.
    let state: OtpState = otp.initial
    for (const char of ['𝟏', '𝟚', '𝟯', '𝟺', '𝟻', '𞥙']) {
      expect(char.length).toBe(2)
      state = otp.input(state, char).state
    }
    expect(otpCode(state)).toBe('123459')
    for (const half of ['\ud835', '\udfcf']) {
      const result = otp.input(otp.initial, half)
      expect(result.state).toBe(otp.initial)
      expect(result.effects).toEqual([{ type: 'rejected', code: 'INVALID_CHARACTER', text: half }])
    }
    // The halves in the wrong order are two unpaired surrogates, not a digit.
    expect(otp.paste(otp.initial, '\udfcf\ud835').effects[0]).toMatchObject({ type: 'rejected', code: 'PASTE_INVALID' })
  })

  test('OTP-32 each bidi control around or inside a code is ignored, and the digits keep their logical order', () => {
    const controls = ['\u200e', '\u200f', '\u061c', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069']
    for (const mark of controls) {
      const text = `${mark}٤${mark}۸2${mark}٩١3${mark}`
      expect(otpCode(otp.paste(otp.initial, text).state), mark.codePointAt(0)!.toString(16)).toBe('482913')
    }
  })
})

describe('otp — review: extremes and repetition', () => {
  test('OTP-33 the longest code (64 cells) fills from one paste; a 100,000-character paste is refused quickly and whole', () => {
    const long = createOtp({ length: 64 })
    const filled = long.paste(long.initial, '٧'.repeat(64))
    expect(otpCode(filled.state)).toBe('7'.repeat(64))
    expect(filled.effects).toEqual([{ type: 'focus', index: 63 }, { type: 'complete', code: '7'.repeat(64) }])

    const started = performance.now()
    const huge = otp.paste(otp.initial, '1'.repeat(100_000))
    expect(performance.now() - started).toBeLessThan(1000)
    expect(huge.state).toBe(otp.initial)
    expect(huge.effects).toEqual([{ type: 'rejected', code: 'PASTE_TOO_LONG', text: '1'.repeat(100_000) }])
  })

  test('OTP-34 lengths outside 1…64 and fractional lengths are a typed error that names the fix', () => {
    for (const length of [0, -1, 65, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      let caught: unknown
      try {
        createOtp({ length })
      } catch (error) {
        caught = error
      }
      expect(caught, String(length)).toBeInstanceOf(OtpUsageError)
      expect((caught as OtpUsageError).code).toBe('INVALID_LENGTH')
      expect((caught as OtpUsageError).fix).toContain('length')
    }
    expect(createOtp({ length: 1 }).length).toBe(1)
    expect(createOtp({ length: 64 }).length).toBe(64)
  })

  test('OTP-35 repeating an operation that changes nothing returns the same state object and no complete effect', () => {
    const full = otp.paste(otp.initial, '482913').state
    const again = otp.paste(full, '٤٨٢٩١٣')
    expect(again.state).toBe(full)
    expect(again.effects).toEqual([])

    const cleared = otp.clear(full).state
    expect(otp.clear(cleared).state).toBe(cleared)
    expect(otp.clear(cleared).effects).toEqual([])

    const home = otp.key(cleared, { key: 'Home' })
    expect(home.state).toBe(cleared)
    expect(otp.key(cleared, { key: 'Backspace' }).state).toBe(cleared)
    expect(otp.key(cleared, { key: 'Delete' }).state).toBe(cleared)
  })

  test('OTP-36 a one-cell code completes on every different character and stays focused on its only cell', () => {
    const one = createOtp({ length: 1 })
    const first = one.input(one.initial, '٣')
    expect(first).toEqual({ state: { cells: ['3'], focused: 0 }, effects: [{ type: 'complete', code: '3' }] })
    const second = one.input(first.state, '۸')
    expect(second.effects).toEqual([{ type: 'complete', code: '8' }])
    expect(one.input(second.state, '8').state).toBe(second.state)
  })

  test('OTP-37 extract mode never joins groups: a code split by a dash inside a sentence is refused, not guessed', () => {
    const extract = createOtp({ paste: 'extract' })
    for (const text of ['رمزك 123-456', 'code: 123 456 thanks']) {
      const result = extract.paste(extract.initial, text)
      expect(result.state).toBe(extract.initial)
      expect(result.effects).toEqual([{ type: 'rejected', code: 'PASTE_INVALID', text }])
    }
    // On its own (nothing but the code and separators) the same grouping is a clean paste in both modes.
    expect(otpCode(extract.paste(extract.initial, '123-456').state)).toBe('123456')
    // A seven-digit run is not a six-digit code with a spare digit.
    expect(extract.paste(extract.initial, 'code 1234567 ok').effects[0]).toMatchObject({ code: 'PASTE_INVALID' })
  })

  test('OTP-38 seed 0x0793, 800 fragment pastes: a fragment either lands whole at the focused cell or changes nothing', () => {
    const random = mulberry32(0x0793)
    const zeros = [0x30, 0x660, 0x6f0]
    for (let i = 0; i < 800; i++) {
      // A random partial state: a filled prefix, focus anywhere up to the first empty cell.
      const prefix = Math.floor(random() * 6)
      let state: OtpState = otp.fromValue('9'.repeat(prefix))
      state = otp.focus(state, Math.floor(random() * 6)).state
      const size = 1 + Math.floor(random() * 7)
      const digits = Array.from({ length: size }, () => Math.floor(random() * 10))
      const text = digits.map((d) => String.fromCodePoint(zeros[Math.floor(random() * 3)]! + d)).join(random() < 0.3 ? ' ' : '')

      const result = otp.paste(state, text)
      const start = size === 6 ? 0 : state.focused
      if (start + size > 6) {
        expect(result.state).toBe(state)
        expect(result.effects).toEqual([{ type: 'rejected', code: 'PASTE_TOO_LONG', text }])
        continue
      }
      const expected = [...state.cells]
      digits.forEach((d, offset) => {
        expected[start + offset] = String(d)
      })
      expect(result.state.cells).toEqual(expected)
      // Never truncated, never shifted, always canonical ASCII.
      for (const cell of result.state.cells) expect(cell === null || /^[0-9]$/.test(cell)).toBe(true)
      expect(result.state.focused).toBe(Math.min(start + size, expected.indexOf(null) === -1 ? 5 : expected.indexOf(null)))
    }
  })
})
