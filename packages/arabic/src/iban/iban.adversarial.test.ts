/**
 * @hayzo/arabic/iban — adversarial suite written by the independent reviewer (node). Test ids IBN-30 … IBN-44.
 *
 * Inputs the first suite does not reach: characters that only look like part of an IBAN, direction wrappers,
 * the edges of the check-digit range, exhaustive (not sampled) single-character damage to the EG and SA examples,
 * an independent BigInt model, extreme lengths, and an editing session driven the way a field hook drives it.
 */
import { describe, expect, test } from 'vitest'
import { NBSP } from '../digits'
import { formatIban, formatIbanPartial, IBAN_COUNTRIES, IBAN_SUPPORTED_COUNTRIES, ibanCheckDigits, validateIban } from './index'

// mulberry32 — the seed is stated in each property's title.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)] as T

const EG_EXAMPLE = 'EG380019000500000000263180002'
const SA_EXAMPLE = 'SA0380000000608010167519'
const DIGITS = '0123456789'
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const BIDI = { LRM: '\u200e', RLM: '\u200f', ALM: '\u061c', LRE: '\u202a', RLE: '\u202b', PDF: '\u202c', LRO: '\u202d', RLO: '\u202e', LRI: '\u2066', RLI: '\u2067', FSI: '\u2068', PDI: '\u2069' }

/** Independent model of MOD 97-10: the rearranged IBAN as one big decimal number, remainder by BigInt. */
function bigRemainder(iban: string): bigint {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let decimal = ''
  for (const ch of rearranged) decimal += /[0-9]/.test(ch) ? ch : String(ch.charCodeAt(0) - 64 + 9)
  return BigInt(decimal) % 97n
}
/** Independent model of well-formedness for a country of the table that has a structure. */
function naiveWellFormed(text: string): boolean {
  const spec = IBAN_COUNTRIES[text.slice(0, 2)]
  if (!spec || spec.length === null || spec.classes === null || text.length !== spec.length) return false
  const classes = { n: '[0-9]', a: '[A-Z]', c: '[0-9A-Z]' } as const
  const structure = new RegExp(`^${text.slice(0, 2)}${[...spec.classes.slice(2)].map((c) => classes[c as 'n' | 'a' | 'c']).join('')}$`)
  if (!structure.test(text)) return false
  const check = Number(text.slice(2, 4))
  return check >= 2 && check <= 98 && bigRemainder(text) === 1n
}
/** A random BBAN that fits the country's classes, with the right check digits put in front. */
function randomIban(r: () => number, country: string): string {
  const spec = IBAN_COUNTRIES[country]
  if (!spec || spec.classes === null) throw new Error(`no structure for ${country}`)
  let bban = ''
  for (const cls of spec.classes.slice(4)) bban += cls === 'n' ? pick(r, [...DIGITS]) : cls === 'a' ? pick(r, [...LETTERS]) : pick(r, [...DIGITS, ...LETTERS])
  return `${country}${ibanCheckDigits(country, bban)}${bban}`
}
function mixDigits(r: () => number, text: string): string {
  return [...text].map((ch) => (/[0-9]/.test(ch) ? String.fromCodePoint(pick(r, [0x30, 0x660, 0x6f0]) + Number(ch)) : ch)).join('')
}
const structured = Object.values(IBAN_COUNTRIES).filter((c) => c.classes !== null).map((c) => c.country)

describe('nothing typed, and nothing but noise', () => {
  test('IBN-30 empty, whitespace of every kind and bidi controls alone are `empty` with null fields; the partial value is null, never an empty string', () => {
    for (const input of ['', ' ', '   ', '\t\n', '\u00a0', '\u202f', '\u2007 \u3000', '\ufeff']) {
      expect(validateIban(input), JSON.stringify(input)).toEqual({
        status: 'empty', iban: null, country: null, supported: false, confidence: null, checksum: null,
        bankCode: null, branchCode: null, accountNumber: null, nationalCheckDigits: null, bidiControlsRemoved: 0, error: null,
      })
      expect(formatIban(input)).toBe('')
      expect(formatIbanPartial(input)).toEqual({ text: '', caret: 0, value: null, formatted: true })
    }
    const controls = Object.values(BIDI).join('')
    expect(validateIban(controls)).toMatchObject({ status: 'empty', iban: null, bidiControlsRemoved: 12, error: null })
    expect(formatIban(controls)).toBe('')
    expect(formatIbanPartial(controls)).toEqual({ text: '', caret: 0, value: null, formatted: true })
    for (const input of ['-', 'SA03-', 'SA03\u200b', '💳']) {
      expect(formatIbanPartial(input)).toEqual({ text: input, caret: input.length, value: null, formatted: false })
    }
    expect(formatIbanPartial('s').value).toBe('S')
  })
})

describe('characters that only look like part of an IBAN', () => {
  test('IBN-31 case folding is ASCII-only in validateIban and formatIban: ı, ſ, ß, the Kelvin sign and full-width letters are invalid-character', () => {
    const cases: [string, string][] = [
      ['ıB0380000000608010167519', 'ı'], // dotless i: upper-cases to I
      ['ſA0380000000608010167519', 'ſ'], // long s: upper-cases to S
      ['SA03800000006080101675ß', 'ß'], // sharp s: upper-cases to SS
      ['\u212aW81CBKU0000000000001234560101', '\u212a'], // Kelvin sign: lower-cases to k
      ['ＳＡ0380000000608010167519', 'Ｓ'], // full-width letters
      ['SA０３80000000608010167519', '０'], // full-width digits
      ['ЅА0380000000608010167519', 'Ѕ'], // Cyrillic letters that look like S and A
      ['SΑ0380000000608010167519', 'Α'], // Greek capital alpha
      ['SA03 8000 0000 6080 1016 7519 𝟗', '𝟗'], // outside the BMP
      ['SA03 8000 0000 6080 1016 7519\ud83d', '\ud83d'], // half of a surrogate pair
      ['سا0380000000608010167519', 'س'],
    ]
    for (const [input, char] of cases) {
      const result = validateIban(input)
      expect(result, JSON.stringify(input)).toMatchObject({ status: 'invalid', iban: null, country: null, bankCode: null, accountNumber: null })
      expect(result.error, JSON.stringify(input)).toMatchObject({ code: 'invalid-character', char })
      // Formatting never folds or drops such a character: the text comes back as it was given.
      expect(formatIban(input), JSON.stringify(input)).toBe(input)
      expect(formatIbanPartial(input), JSON.stringify(input)).toMatchObject({ text: input, value: null, formatted: false })
    }
  })

  test('IBN-32 tashkeel, tatweel, zero-width characters, hyphens and punctuation inside a well-formed IBAN make it invalid-character, never valid', () => {
    const inside = ['\u064e', '\u0651', 'ـ', '\u200b', '\u200c', '\u200d', '\u2060', '\u00ad', '-', '\u2010', '\u2011', '\u2013', '.', ',', '/', ':', '_', '٫', '٬', '*']
    for (const char of inside) {
      for (const example of [SA_EXAMPLE, EG_EXAMPLE]) {
        for (const at of [0, 2, 4, 9, example.length]) {
          const input = example.slice(0, at) + char + example.slice(at)
          const result = validateIban(input)
          expect(result.status, JSON.stringify(input)).toBe('invalid')
          expect(result.iban).toBeNull()
          expect(result.error, JSON.stringify(input)).toMatchObject({ code: 'invalid-character', char })
        }
      }
    }
  })

  test('IBN-33 a character that cannot be seen is named by its code point in the message, in Arabic and English', () => {
    const unseen: [string, string][] = [['\u200b', 'U+200B'], ['\u200d', 'U+200D'], ['\u2060', 'U+2060'], ['\u00ad', 'U+00AD'], ['\u064e', 'U+064E'], ['\ud83d', 'U+D83D'], ['\u0000', 'U+0000']]
    for (const [char, name] of unseen) {
      const error = validateIban(`SA03${char}80000000608010167519`).error
      expect(error).toMatchObject({ code: 'invalid-character', char })
      expect(error?.message.en).toContain(name)
      expect(error?.message.en).toMatch(/^[\x20-\x7e]+$/)
      expect(error?.message.ar).toContain(`\u2066${name}\u2069`)
      expect(error?.message.ar).not.toContain(char)
      expect(error?.fix.en).toMatch(/pasted/)
      expect(error?.fix.ar).toMatch(/[\u0621-\u064a]/)
      expect(`${error?.message.en} ${error?.fix.en}`).not.toMatch(/exist/i)
    }
    // A character that can be seen is still quoted as it is.
    expect(validateIban('SA03-8000').error?.message.en).toBe('"-" cannot appear in an IBAN.')
    expect(validateIban('SA03ـ8000').error?.message.ar).toBe('«\u2068ـ\u2069» لا يُكتب في الآيبان.')
  })
})

describe('direction of the surrounding text changes nothing', () => {
  test('IBN-34 seed 34, 600 cases: any wrapper and marks between any two characters give the same result, and every control is counted', () => {
    const r = rng(34)
    const wrappers: [string, string][] = [['', ''], [BIDI.RLE, BIDI.PDF], [BIDI.LRE, BIDI.PDF], [BIDI.RLO, BIDI.PDF], [BIDI.LRO, BIDI.PDF], [BIDI.RLI, BIDI.PDI], [BIDI.LRI, BIDI.PDI], [BIDI.FSI, BIDI.PDI]]
    const marks = [BIDI.LRM, BIDI.RLM, BIDI.ALM]
    for (let i = 0; i < 600; i++) {
      const iban = randomIban(r, pick(r, IBAN_SUPPORTED_COUNTRIES))
      const cased = r() < 0.3 ? iban.toLowerCase() : iban
      const plain = mixDigits(r, r() < 0.5 ? formatIban(cased, { isolate: false }) : cased)
      const expected = validateIban(plain)
      expect(expected).toMatchObject({ status: 'valid', iban, bidiControlsRemoved: 0 })
      let sprinkled = ''
      let count = 0
      for (const ch of plain) {
        if (r() < 0.3) {
          sprinkled += pick(r, marks)
          count++
        }
        sprinkled += ch
      }
      const [open, close] = pick(r, wrappers)
      const wrapped = open + sprinkled + close
      count += open.length + close.length
      expect(validateIban(wrapped), JSON.stringify(wrapped)).toEqual({ ...expected, bidiControlsRemoved: count })
      expect(formatIban(wrapped)).toBe(formatIban(iban))
      expect(formatIbanPartial(wrapped)).toMatchObject({ text: formatIban(iban, { isolate: false }), value: iban, formatted: true })
    }
  })
})

describe('check digits', () => {
  test('IBN-35 every check-digit pair from 02 to 98 occurs and is accepted for EG and SA; the same IBAN with 97 added or subtracted is rejected', () => {
    for (const country of IBAN_SUPPORTED_COUNTRIES) {
      const spec = IBAN_COUNTRIES[country]
      const seen = new Set<string>()
      for (let n = 0; seen.size < 97 && n < 20_000; n++) {
        const bban = String(n).padStart((spec?.length ?? 0) - 4, '0')
        const check = ibanCheckDigits(country, bban) as string
        if (seen.has(check)) continue
        seen.add(check)
        const iban = `${country}${check}${bban}`
        expect(validateIban(iban), iban).toMatchObject({ status: 'valid', iban, checksum: 'pass' })
        expect(bigRemainder(iban)).toBe(1n)
        // The remainder test alone cannot tell these apart; the range 02–98 does.
        for (const alias of [Number(check) + 97, Number(check) - 97]) {
          if (alias < 0 || alias > 99) continue
          const forged = `${country}${String(alias).padStart(2, '0')}${bban}`
          expect(bigRemainder(forged)).toBe(1n)
          expect(validateIban(forged), forged).toMatchObject({ status: 'invalid', iban: null, checksum: 'fail', error: { code: 'invalid-checksum' } })
        }
      }
      expect([...seen].sort()).toEqual(Array.from({ length: 97 }, (_, i) => String(i + 2).padStart(2, '0')))
    }
    expect(ibanCheckDigits('SA', SA_EXAMPLE.slice(4))).toBe('03')
    expect(ibanCheckDigits('EG', EG_EXAMPLE.slice(4))).toBe('38')
    for (const [country, bban] of [['sa', '1'], ['S', '1'], ['SAU', '1'], ['SA', ''], ['SA', '1 2'], ['SA', 'a'], ['SA', '١'], ['', '']] as const) {
      expect(ibanCheckDigits(country, bban), `${country}|${bban}`).toBeNull()
    }
  })

  test('IBN-36 exhaustive on the EG and SA examples: every other digit at every position, and every swap of two different neighbours, is rejected', () => {
    let damaged = 0
    for (const example of [EG_EXAMPLE, SA_EXAMPLE]) {
      for (let at = 2; at < example.length; at++) {
        for (const digit of DIGITS) {
          if (digit === example[at]) continue
          const changed = example.slice(0, at) + digit + example.slice(at + 1)
          const result = validateIban(changed)
          if (result.status !== 'invalid' || result.iban !== null) throw new Error(`${changed} was accepted`)
          damaged++
        }
        const next = example[at + 1]
        if (at >= 4 && next !== undefined && next !== example[at]) {
          const swapped = example.slice(0, at) + next + example[at] + example.slice(at + 2)
          if (validateIban(swapped).status !== 'invalid') throw new Error(`${swapped} was accepted`)
          damaged++
        }
      }
      // A dropped or doubled character changes the length, whatever the checksum would say.
      for (let at = 0; at < example.length; at++) {
        const dropped = validateIban(example.slice(0, at) + example.slice(at + 1))
        const doubled = validateIban(example.slice(0, at) + example[at] + example.slice(at))
        expect(dropped.status).not.toBe('valid')
        expect(doubled.status).not.toBe('valid')
        if (at >= 2) {
          expect(dropped.error).toMatchObject({ code: 'too-short', expectedLength: example.length, actualLength: example.length - 1 })
          expect(doubled.error).toMatchObject({ code: 'too-long', expectedLength: example.length, actualLength: example.length + 1 })
        }
      }
    }
    expect(damaged).toBeGreaterThan(450)
  })

  test('IBN-37 exhaustive on the SA example: a letter typed for a digit in the account part is accepted only when the BigInt model says the checksum holds', () => {
    let accepted = 0
    let rejected = 0
    for (let at = 6; at < SA_EXAMPLE.length; at++) {
      for (const letter of LETTERS) {
        const changed = SA_EXAMPLE.slice(0, at) + letter + SA_EXAMPLE.slice(at + 1)
        const result = validateIban(changed)
        expect(result.status === 'valid', changed).toBe(naiveWellFormed(changed))
        if (result.status === 'valid') accepted++
        else {
          expect(result.error?.code).toBe('invalid-checksum')
          rejected++
        }
      }
    }
    // MOD 97-10 does not promise to catch a digit ↔ letter slip: 7 of the 468 pass. The count is recorded, not hidden.
    expect(accepted + rejected).toBe(18 * 26)
    expect(accepted).toBe(7)
    expect(validateIban('SA038000V000608010167519')).toMatchObject({ status: 'valid', checksum: 'pass', accountNumber: '00V000608010167519' })
    // In EG every position is a digit, so a letter anywhere is a structure error before the checksum is looked at.
    for (let at = 2; at < EG_EXAMPLE.length; at++) {
      expect(validateIban(EG_EXAMPLE.slice(0, at) + 'A' + EG_EXAMPLE.slice(at + 1)).error).toMatchObject({ code: 'invalid-structure', position: at, char: 'A', expected: 'n' })
    }
    // The SA bank code is two digits.
    for (const at of [2, 3, 4, 5]) {
      expect(validateIban(SA_EXAMPLE.slice(0, at) + 'A' + SA_EXAMPLE.slice(at + 1)).error).toMatchObject({ code: 'invalid-structure', position: at, expected: 'n' })
    }
  })

  test('IBN-38 seed 38, 4000 cases: validity equals the BigInt model on random and damaged IBANs of every country that has a structure', () => {
    const r = rng(38)
    const alphabet = [...DIGITS, ...LETTERS]
    let valid = 0
    for (let i = 0; i < 4000; i++) {
      const country = pick(r, structured)
      let text = randomIban(r, country)
      const edit = r()
      const at = Math.floor(r() * text.length)
      if (edit < 0.3) text = text.slice(0, at) + pick(r, alphabet) + text.slice(at + 1)
      else if (edit < 0.4) text = text.slice(0, at) + text.slice(at + 1)
      else if (edit < 0.5) text = text.slice(0, at) + pick(r, alphabet) + text.slice(at)
      else if (edit < 0.6 && at + 1 < text.length) text = text.slice(0, at) + text[at + 1] + text[at] + text.slice(at + 2)
      const result = validateIban(mixDigits(r, r() < 0.5 ? text.toLowerCase() : text))
      const expected = naiveWellFormed(text)
      if ((result.status === 'valid') !== expected) throw new Error(`${text}: model ${expected}, validateIban ${result.status} ${result.error?.code}`)
      if (expected) {
        valid++
        expect(result.iban).toBe(text)
        expect(result.supported).toBe(IBAN_SUPPORTED_COUNTRIES.includes(text.slice(0, 2)))
        expect(result.confidence).toBe(IBAN_COUNTRIES[text.slice(0, 2)]?.confidence)
      } else {
        expect(result.iban).toBeNull()
        expect(result.bankCode).toBeNull()
        expect(result.accountNumber).toBeNull()
      }
    }
    expect(valid).toBeGreaterThan(1500)
  })
})

describe('countries outside the table', () => {
  test('IBN-39 seed 39, 600 cases: a correct checksum never makes an unknown country valid, and a wrong one never makes it invalid', () => {
    const r = rng(39)
    for (let i = 0; i < 600; i++) {
      let country = pick(r, [...LETTERS]) + pick(r, [...LETTERS])
      if (IBAN_COUNTRIES[country] || country === 'IB') country = 'ZZ'
      const bban = Array.from({ length: 10 + Math.floor(r() * 20) }, () => pick(r, [...DIGITS, ...LETTERS])).join('')
      const good = `${country}${ibanCheckDigits(country, bban)}${bban}`
      expect(validateIban(good), good).toMatchObject({ status: 'unsupported', iban: null, country, supported: false, confidence: null, checksum: 'pass', bankCode: null, error: { code: 'unsupported-country' } })
      const bad = `${country}${String((Number(good.slice(2, 4)) % 97) + 2).padStart(2, '0')}${bban}`
      if (bad !== good) expect(validateIban(bad), bad).toMatchObject({ status: 'unsupported', iban: null, checksum: 'fail' })
    }
    // Names of object-prototype members are not countries of the table.
    for (const input of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
      expect(validateIban(input), input).toMatchObject({ status: 'unsupported', country: input.slice(0, 2).toUpperCase(), confidence: null, checksum: null })
    }
    expect(validateIban('SY12345')).toMatchObject({ status: 'unsupported', country: 'SY', confidence: null, error: { code: 'unsupported-country' } })
  })
})

describe('limits', () => {
  test('IBN-40 inputs of 100 000 characters are answered within a generous budget: too-long for a known country, unsupported for an unknown one', () => {
    const n = 100_000
    const started = performance.now()
    expect(validateIban(`SA${'1'.repeat(n)}`)).toMatchObject({ status: 'invalid', iban: null, error: { code: 'too-long', expectedLength: 24, actualLength: n + 2 } })
    expect(validateIban(`EG${'١'.repeat(n)}`)).toMatchObject({ status: 'invalid', error: { code: 'too-long', expectedLength: 29, actualLength: n + 2 } })
    expect(validateIban(`XX${'1'.repeat(n)}`)).toMatchObject({ status: 'unsupported', iban: null, country: 'XX' })
    expect(validateIban(`${'\u200f'.repeat(n)}${SA_EXAMPLE}`)).toMatchObject({ status: 'valid', iban: SA_EXAMPLE, bidiControlsRemoved: n })
    expect(validateIban(`${' '.repeat(n)}${SA_EXAMPLE}${' '.repeat(n)}`)).toMatchObject({ status: 'valid', iban: SA_EXAMPLE })
    expect(validateIban(`${'A'.repeat(n)}-`).error?.code).toBe('invalid-character')
    const long = formatIban('A'.repeat(n), { isolate: false })
    expect(long.length).toBe(n + n / 4 - 1)
    expect(formatIbanPartial('A'.repeat(n)).caret).toBe(long.length)
    expect(performance.now() - started).toBeLessThan(5000)
  })
})

describe('repeating an operation changes nothing', () => {
  test('IBN-41 seed 41, 600 cases: format and validate are idempotent, with or without isolation, for every country that has a structure', () => {
    const r = rng(41)
    for (let i = 0; i < 600; i++) {
      const iban = randomIban(r, pick(r, structured))
      const first = validateIban(iban)
      expect(first.status).toBe('valid')
      expect(validateIban(first.iban as string)).toEqual(first)
      for (const isolate of [true, false]) {
        const once = formatIban(iban, { isolate })
        expect(formatIban(once, { isolate })).toBe(once)
        expect(formatIban(formatIban(mixDigits(r, once.toLowerCase()), { isolate }), { isolate })).toBe(once)
        expect(validateIban(once)).toEqual({ ...first, bidiControlsRemoved: isolate ? 2 : 0 })
        expect(once).not.toContain(' ')
        expect(once.replace(/[\u00a0\u2066\u2069]/g, '')).toBe(iban)
      }
      // The default is the isolated form.
      expect(formatIban(iban)).toBe(`\u2066${formatIban(iban, { isolate: false })}\u2069`)
      const partial = formatIbanPartial(formatIban(iban))
      expect(partial).toEqual({ text: formatIban(iban, { isolate: false }), caret: partial.text.length, value: iban, formatted: true })
      expect(formatIbanPartial(partial.text, { caret: partial.caret })).toEqual(partial)
    }
  })
})

describe('an editing session, driven the way a field hook drives it', () => {
  const typeAt = (state: { text: string; caret: number }, ch: string) => {
    const input = state.text.slice(0, state.caret) + ch + state.text.slice(state.caret)
    return formatIbanPartial(input, { caret: state.caret + ch.length })
  }
  const backspace = (state: { text: string; caret: number }) => {
    let from = state.caret - 1
    while (from > 0 && state.text[from] === NBSP) from--
    const input = state.text.slice(0, Math.max(0, from)) + state.text.slice(state.caret)
    return formatIbanPartial(input, { caret: Math.max(0, from) })
  }

  test('IBN-42 typing each EG and SA example into the formatted text (any case, any digit system) ends in the print format; deleting walks back through the same texts', () => {
    const r = rng(42)
    for (const example of [EG_EXAMPLE, SA_EXAMPLE, 'SA4420000001234567891234']) {
      for (const keys of [[...example], [...example.toLowerCase()], [...mixDigits(r, example)]]) {
        let state: { text: string; caret: number } = { text: '', caret: 0 }
        const history: string[] = []
        keys.forEach((key, index) => {
          history.push(state.text)
          state = typeAt(state, key)
          expect(state.caret).toBe(state.text.length)
          expect(state.text.replace(/\u00a0/g, '')).toBe(example.slice(0, index + 1))
        })
        expect(state.text).toBe(formatIban(example, { isolate: false }))
        for (let step = history.length - 1; step >= 0; step--) {
          state = backspace(state)
          expect(state.text).toBe(history[step])
          expect(state.caret).toBe(state.text.length)
        }
      }
    }
  })

  test('IBN-43 seed 43, 1500 cases: a character typed in the middle lands before the caret and nothing else moves across it', () => {
    const r = rng(43)
    const typedOnly = (text: string) => text.replace(/\u00a0/g, '')
    for (let i = 0; i < 1500; i++) {
      const iban = randomIban(r, pick(r, IBAN_SUPPORTED_COUNTRIES))
      const start = formatIbanPartial(iban.slice(0, 1 + Math.floor(r() * iban.length)))
      const caret = Math.floor(r() * (start.text.length + 1))
      const key = pick(r, [...DIGITS, ...LETTERS])
      const after = typeAt({ text: start.text, caret }, pick(r, [key, key.toLowerCase(), mixDigits(r, key)]))
      const left = typedOnly(start.text.slice(0, caret))
      expect(after.value).toBe(left + key + typedOnly(start.text.slice(caret)))
      expect(typedOnly(after.text.slice(0, after.caret))).toBe(left + key)
      expect(after.text[after.caret - 1]).toBe(key)
      expect(after.text).not.toMatch(/^\u00a0|\u00a0$|\u00a0\u00a0| /)
    }
  })

  test('IBN-44 the caret never goes backwards as the input caret moves forwards, and every out-of-range caret is clamped', () => {
    const inputs = [SA_EXAMPLE, formatIban(SA_EXAMPLE), 'sa03 8000 0000', `${BIDI.RLM}SA٠٣ ٨٠٠٠${BIDI.LRM}`, 'S', '']
    for (const input of inputs) {
      const whole = formatIbanPartial(input)
      let previous = 0
      for (let caret = 0; caret <= input.length; caret++) {
        const out = formatIbanPartial(input, { caret })
        expect(out.text).toBe(whole.text)
        expect(out.caret).toBeGreaterThanOrEqual(previous)
        expect(out.caret).toBeLessThanOrEqual(out.text.length)
        if (out.caret > 0) expect(out.text[out.caret - 1]).not.toBe(NBSP)
        previous = out.caret
      }
      expect(whole.caret).toBe(whole.text.length)
      for (const caret of [-1, Number.NEGATIVE_INFINITY, Number.NaN]) expect(formatIbanPartial(input, { caret }).caret).toBe(0)
      for (const caret of [input.length + 50, Number.POSITIVE_INFINITY]) expect(formatIbanPartial(input, { caret }).caret).toBe(whole.caret)
    }
    expect(formatIbanPartial('SA💳03', { caret: 3 })).toEqual({ text: 'SA💳03', caret: 3, value: null, formatted: false })
  })
})
