/**
 * @hayzo/arabic/phone — adversarial suite written by the independent reviewer (node). Test ids PHN-50 … PHN-67.
 *
 * Inputs the first suite does not reach: characters that only look like part of a number, direction wrappers,
 * extreme lengths, the E.164 ceiling, option values that are almost a region, and an editing session driven the
 * way a field hook drives it (type into the formatted text at the caret).
 */
import { describe, expect, test } from 'vitest'
import { NBSP } from '../digits'
import {
  cleanPhoneInput,
  formatPhone,
  formatPhonePartial,
  mapPhoneCaret,
  parsePhone,
  PHONE_CALLING_CODES,
  PHONE_PLANS,
  PHONE_REGIONS,
  toPhoneNumerals,
  type PhoneNumerals,
  type PhonePlan,
} from './index'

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
const randomDigits = (r: () => number, n: number) => Array.from({ length: n }, () => String(Math.floor(r() * 10))).join('')

const plans = PHONE_REGIONS.map((region) => PHONE_PLANS[region])
const NUMERALS: readonly PhoneNumerals[] = ['latn', 'arab', 'arabext']

/** Naive validity: the corpus pattern of some type, tested directly on the national significant number. */
function naiveValid(plan: PhonePlan, nsn: string): boolean {
  return plan.types.some((t) => t.lengths.includes(nsn.length) && new RegExp(`^(?:${t.pattern})$`).test(nsn))
}
function randomNsn(r: () => number, plan: PhonePlan): string {
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const t = pick(r, plan.types)
    const length = pick(r, t.lengths)
    const nsn = (t.example.slice(0, Math.floor(r() * 5)) + randomDigits(r, length)).slice(0, length)
    if (new RegExp(`^(?:${t.pattern})$`).test(nsn)) return nsn
  }
  throw new Error('no valid number found')
}
/** Each digit in a randomly chosen digit system. */
function mixDigits(r: () => number, text: string): string {
  return [...text].map((ch) => (/[0-9]/.test(ch) ? toPhoneNumerals(ch, pick(r, NUMERALS)) : ch)).join('')
}

const BIDI = { LRM: '\u200e', RLM: '\u200f', ALM: '\u061c', LRE: '\u202a', RLE: '\u202b', PDF: '\u202c', LRO: '\u202d', RLO: '\u202e', LRI: '\u2066', RLI: '\u2067', FSI: '\u2068', PDI: '\u2069' }

describe('nothing typed, and nothing but noise', () => {
  test('PHN-50 empty, whitespace of every kind and bidi controls alone are `empty` with a null value, never invalid', () => {
    for (const input of ['', ' ', '   ', '\t\n', '\u00a0', '\u202f', '\u2007 \u3000', '\ufeff']) {
      for (const options of [undefined, { region: 'EG' }, { region: 'SA', types: ['mobile'] as const }, { region: 'AE' }]) {
        expect(parsePhone(input, options), JSON.stringify(input)).toEqual({
          status: 'empty', e164: null, region: null, callingCode: null, type: null, national: null, bidiControlsRemoved: 0, error: null,
        })
      }
    }
    const controls = Object.values(BIDI).join('')
    expect(parsePhone(controls, { region: 'EG' })).toMatchObject({ status: 'empty', e164: null, bidiControlsRemoved: 12, error: null })
    expect(parsePhone(` ${BIDI.RLM} ${BIDI.LRM} `)).toMatchObject({ status: 'empty', bidiControlsRemoved: 2 })
    // Separators alone are not "nothing": something was typed and it is not a number yet.
    for (const input of ['-', '()', '. .', '+', '+ -']) {
      expect(parsePhone(input, { region: 'EG' }), input).toMatchObject({ status: 'invalid', e164: null, error: { code: 'too-short' } })
    }
  })

  test('PHN-51 as-you-type: nothing typed and unreadable input give `digits: null`, never an empty string', () => {
    for (const input of ['', ' ', NBSP, '-', '()', BIDI.RLM, `${BIDI.LRI}${BIDI.PDI}`]) {
      expect(formatPhonePartial(input, 'EG'), JSON.stringify(input)).toEqual({ text: '', caret: 0, digits: null, formatted: true })
    }
    for (const input of ['x', '01x', '0+1', '٠١٠ـ١', '010\u200b1', '😀']) {
      const out = formatPhonePartial(input, 'EG')
      expect(out, JSON.stringify(input)).toEqual({ text: input, caret: input.length, digits: null, formatted: false })
    }
    expect(formatPhonePartial('+', 'EG').digits).toBe('+')
    expect(formatPhonePartial('٠', 'EG').digits).toBe('0')
  })

  test('PHN-67 cleanPhoneInput never hands back an empty string: no digit at all is invalid too-short with a null text', () => {
    for (const input of ['-', '()', '. .', ' - ', '+', '+ -', '(+)', `${BIDI.RLM}-${BIDI.LRM}`]) {
      const cleaned = cleanPhoneInput(input)
      expect(cleaned, JSON.stringify(input)).toMatchObject({ status: 'invalid', text: null, error: { code: 'too-short' } })
      expect(cleaned.error?.message.ar).toMatch(/[\u0621-\u064a]/)
      // The parser gives the same verdict for the same input.
      expect(parsePhone(input, { region: 'EG' }).error?.code).toBe('too-short')
    }
    expect(cleanPhoneInput(`${BIDI.RLM}-${BIDI.LRM}`).bidiControlsRemoved).toBe(2)
    expect(cleanPhoneInput('')).toEqual({ status: 'empty', text: null, bidiControlsRemoved: 0, error: null })
    expect(cleanPhoneInput(' \u200f ')).toEqual({ status: 'empty', text: null, bidiControlsRemoved: 1, error: null })
    expect(cleanPhoneInput('+٠')).toEqual({ status: 'cleaned', text: '+0', bidiControlsRemoved: 0, error: null })
    expect(cleanPhoneInput('(۰)')).toEqual({ status: 'cleaned', text: '0', bidiControlsRemoved: 0, error: null })
    // Whatever it returns as text is "+" (optional) and at least one ASCII digit.
    for (const input of ['+966 50 123 4567', '٠١٠-١٢٣٤', '00 20', '+2', '1']) expect(cleanPhoneInput(input).text).toMatch(/^\+?[0-9]+$/)
  })
})

describe('characters that only look like part of a number', () => {
  test('PHN-52 tashkeel, tatweel, zero-width characters, other dashes, full-width and mathematical digits are invalid-character', () => {
    const cases: [string, string][] = [
      ['٠١٠\u064e١٢٣٤٥٦٧٨', '\u064e'], // fatha on a digit
      ['٠١٠\u0651١٢٣٤٥٦٧٨', '\u0651'], // shadda
      ['٠١٠ـ١٢٣٤ـ٥٦٧٨', 'ـ'], // tatweel used as a dash
      ['010\u200b1234\u200b5678', '\u200b'], // zero-width space
      ['010\u200c12345678', '\u200c'], // ZWNJ
      ['010\u200d12345678', '\u200d'], // ZWJ
      ['010\u206012345678', '\u2060'], // word joiner
      ['010\u00ad12345678', '\u00ad'], // soft hyphen
      ['010\u20101234\u20105678', '\u2010'], // hyphen
      ['010\u20111234\u20115678', '\u2011'], // non-breaking hyphen
      ['010\u20131234\u20135678', '\u2013'], // en dash
      ['010\u22121234\u22125678', '\u2212'], // minus sign
      ['０１０１２３４５６７８', '０'], // full-width digits
      ['＋201012345678', '＋'], // full-width plus
      ['𝟎𝟏𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖', '𝟎'], // mathematical bold digits (outside the BMP)
      ['०१०१२३४५६७८', '०'], // Devanagari digits: a digit system this package does not read
      ['01012345678😀', '😀'],
      ['01012345678\ud83d', '\ud83d'], // half of a surrogate pair
      ['٠١٠١٢٣٤٥٦٧٨٫', '٫'], // Arabic decimal separator
      ['٠١٠١٢٣٤٥٦٧٨٬', '٬'], // Arabic thousands separator
      ['010,1234,5678', ','],
      ['010_1234_5678', '_'],
      ['010/1234/5678', '/'],
      ['01012345678#', '#'],
      ['01012345678*', '*'],
      ['01012345678;ext=5', ';'],
      ['tel:+201012345678', 't'],
      ['رقم 01012345678', 'ر'],
    ]
    for (const [input, char] of cases) {
      const result = parsePhone(input, { region: 'EG' })
      expect(result, JSON.stringify(input)).toMatchObject({ status: 'invalid', e164: null, region: null, type: null, national: null })
      expect(result.error?.code, JSON.stringify(input)).toBe('invalid-character')
      // The whole code point is reported, never half of a surrogate pair.
      expect(result.error?.char, JSON.stringify(input)).toBe(char)
      expect(formatPhonePartial(input, 'EG'), JSON.stringify(input)).toMatchObject({ text: input, formatted: false, digits: null })
    }
  })

  test('PHN-53 a character that cannot be seen is named by its code point in the message, in Arabic and English', () => {
    const unseen: [string, string][] = [['\u200b', 'U+200B'], ['\u200c', 'U+200C'], ['\u2060', 'U+2060'], ['\u00ad', 'U+00AD'], ['\u064e', 'U+064E'], ['\ud83d', 'U+D83D'], ['\u0000', 'U+0000']]
    for (const [char, name] of unseen) {
      const error = parsePhone(`010${char}12345678`, { region: 'EG' }).error
      expect(error).toMatchObject({ code: 'invalid-character', char })
      expect(error?.message.en).toContain(name)
      expect(error?.message.en).toMatch(/^[\x20-\x7e]+$/)
      expect(error?.message.ar).toContain(`\u2066${name}\u2069`)
      expect(error?.message.ar).not.toContain(char)
      expect(error?.fix.en).toMatch(/pasted/)
      expect(error?.fix.ar).toMatch(/[\u0621-\u064a]/)
    }
    // A character that can be seen is still quoted as it is.
    expect(parsePhone('010x', { region: 'EG' }).error?.message.en).toBe('"x" is not a digit.')
    expect(parsePhone('٠١٠ـ', { region: 'EG' }).error?.message.ar).toBe('«\u2068ـ\u2069» ليس رقمًا.')
    expect(parsePhone('O1012345678', { region: 'EG' }).error?.message.en).toBe('The letter "O" looks like the digit 0 but is not a digit.')
  })
})

describe('direction of the surrounding text changes nothing', () => {
  test('PHN-54 seed 51, 600 cases: any wrapper (RLE, LRE, RLO, LRO, RLI, LRI, FSI) and marks between any two characters give the same result, and every control is counted', () => {
    const r = rng(51)
    const wrappers: [string, string][] = [['', ''], [BIDI.RLE, BIDI.PDF], [BIDI.LRE, BIDI.PDF], [BIDI.RLO, BIDI.PDF], [BIDI.LRO, BIDI.PDF], [BIDI.RLI, BIDI.PDI], [BIDI.LRI, BIDI.PDI], [BIDI.FSI, BIDI.PDI]]
    const marks = [BIDI.LRM, BIDI.RLM, BIDI.ALM]
    for (let i = 0; i < 600; i++) {
      const plan = pick(r, plans)
      const nsn = randomNsn(r, plan)
      const e164 = `+${plan.callingCode}${nsn}`
      const written = pick(r, [e164, formatPhone(e164), formatPhone(e164, { style: 'national' }), `00${plan.callingCode}${nsn}`, `${plan.callingCode}${nsn}`])
      const plain = mixDigits(r, written)
      const expected = parsePhone(plain, { region: plan.region })
      expect(expected).toMatchObject({ status: 'valid', e164, bidiControlsRemoved: 0 })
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
      expect(parsePhone(wrapped, { region: plan.region }), JSON.stringify(wrapped)).toEqual({ ...expected, bidiControlsRemoved: count })
      // The as-you-type formatter drops the controls and shows the same text as for the plain input.
      expect(formatPhonePartial(wrapped, plan.region).text).toBe(formatPhonePartial(plain, plan.region).text)
    }
  })
})

describe('limits', () => {
  test('PHN-55 the E.164 ceiling: 15 digits after "+" can still be unsupported, 16 are too-long for any calling code', () => {
    for (const code of PHONE_CALLING_CODES.filter((c) => !c.supported)) {
      const fifteen = `+${code.callingCode}${'1'.repeat(15 - code.callingCode.length)}`
      expect(parsePhone(fifteen), fifteen).toMatchObject({ status: 'unsupported', callingCode: code.callingCode })
      expect(parsePhone(`${fifteen}1`), fifteen).toMatchObject({ status: 'invalid', e164: null, error: { code: 'too-long' } })
    }
    expect(parsePhone(`+1${'2'.repeat(14)}`)).toMatchObject({ status: 'unsupported', callingCode: null })
    expect(parsePhone(`+1${'2'.repeat(15)}`)).toMatchObject({ status: 'invalid', error: { code: 'too-long' } })
    expect(parsePhone(`001${'2'.repeat(15)}`, { region: 'EG' })).toMatchObject({ status: 'invalid', error: { code: 'too-long' } })
    // No value this package returns can exceed the ceiling.
    for (const plan of plans) for (const t of plan.types) expect(plan.callingCode.length + Math.max(...t.lengths)).toBeLessThanOrEqual(15)
  })

  test('PHN-56 inputs of 100 000 characters are answered (too-long or invalid-character) within a generous budget', () => {
    const n = 100_000
    const started = performance.now()
    const longInputs: [string, Parameters<typeof parsePhone>[1], string][] = [
      ['0'.repeat(n), { region: 'EG' }, 'too-long'],
      ['1'.repeat(n), { region: 'EG' }, 'too-long'],
      ['5'.repeat(n), { region: 'SA' }, 'too-long'],
      [`+20${'1'.repeat(n)}`, undefined, 'too-long'],
      [`+${'9'.repeat(n)}`, undefined, 'too-long'],
      [`0020${'٠١'.repeat(n / 2)}`, { region: 'SA' }, 'too-long'],
      [`010 ${'1234 '.repeat(n / 5)}`, { region: 'EG' }, 'too-long'],
      [`${'\u200f'.repeat(n)}010`, { region: 'EG' }, 'too-short'],
      [`${'0'.repeat(n)}x`, { region: 'EG' }, 'invalid-character'],
      ['1'.repeat(n), undefined, 'region-required'],
    ]
    for (const [input, options, code] of longInputs) {
      const result = parsePhone(input, options)
      expect(result.status).toBe('invalid')
      expect(result.error?.code, `${input.slice(0, 12)}…`).toBe(code)
      const partial = formatPhonePartial(input, options?.region)
      expect(partial.text.replace(/\u00a0/g, '').length).toBeLessThanOrEqual(input.length)
      expect(formatPhone(input)).toBe(input)
    }
    expect(parsePhone(`${'\u200f'.repeat(n)}010`, { region: 'EG' }).bidiControlsRemoved).toBe(n)
    expect(performance.now() - started).toBeLessThan(5000)
  })
})

describe('options that are almost right', () => {
  test('PHN-57 region: lower case is the same region; a locale tag, an empty string and object-prototype names are unsupported, never read as EG', () => {
    expect(parsePhone('01012345678', { region: 'eg' }).e164).toBe('+201012345678')
    expect(parsePhone('0512345678', { region: 'sa' }).e164).toBe('+966512345678')
    expect(formatPhonePartial('0101234', 'eg').text).toBe(`010${NBSP}1234`)
    for (const region of ['ar-EG', 'EGY', 'E', '', ' EG', '20', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'AE', 'US']) {
      const result = parsePhone('01012345678', { region })
      expect(result, JSON.stringify(region)).toMatchObject({ status: 'unsupported', e164: null, region: null, type: null, error: { code: 'unsupported-region', regions: [region.toUpperCase()] } })
      // An international number of a supported region does not depend on the named region.
      expect(parsePhone('+201012345678', { region }).e164, JSON.stringify(region)).toBe('+201012345678')
      // As-you-type: an unknown region groups nothing for national digits.
      expect(formatPhonePartial('0101234', region).text, JSON.stringify(region)).toBe('0101234')
    }
  })

  test('PHN-58 seed 58, 1500 cases: `regions` and `types` only ever remove answers; they never create a value, change one, or turn unsupported into invalid', () => {
    const r = rng(58)
    const allTypes = ['mobile', 'fixedLine', 'tollFree', 'premiumRate', 'sharedCost'] as const
    let narrowed = 0
    for (let i = 0; i < 1500; i++) {
      const plan = pick(r, plans)
      const nsn = r() < 0.7 ? randomNsn(r, plan) : randomDigits(r, 7 + Math.floor(r() * 5))
      const text = pick(r, [`+${plan.callingCode}${nsn}`, `0${nsn}`, nsn, `00${plan.callingCode}${nsn}`, `+971${nsn}`, `+1${nsn}`])
      const region = pick(r, ['EG', 'SA'] as const)
      const open = parsePhone(text, { region })
      const regions = PHONE_REGIONS.filter(() => r() < 0.6)
      const types = allTypes.filter(() => r() < 0.6)
      const limited = parsePhone(text, { region, regions, types })
      if (limited.status === 'valid') {
        expect(limited).toEqual(open)
        expect(regions).toContain(limited.region)
        expect(types).toContain(limited.type)
      } else if (open.status === 'valid') {
        const excluded = !regions.includes(open.region as (typeof regions)[number]) || !types.includes(open.type as (typeof types)[number])
        expect(excluded, `${text} ${JSON.stringify({ regions, types })}`).toBe(true)
        expect(limited).toMatchObject({ status: 'invalid', e164: null, region: null, type: null, national: null })
        expect(limited.error?.recognized).toEqual({ region: open.region, type: open.type, e164: open.e164 })
        narrowed++
      } else {
        expect(limited.status).toBe(open.status)
      }
      if (open.status === 'unsupported') expect(limited.status).toBe('unsupported')
    }
    expect(narrowed).toBeGreaterThan(100)
  })

  test('PHN-59 seed 59, 3000 cases: a Saudi field equals a naive model on random and damaged input (every written form, mixed digit systems)', () => {
    const r = rng(59)
    const sa = PHONE_PLANS.SA
    const eg = PHONE_PLANS.EG
    const noise = ['0', '5', '9', '٥', '۹', ' ', '-', '+', '(', ')', '.', BIDI.RLM, 'x']
    /** The model: clean, then try the written forms one by one. Returns the E.164 value or null. */
    const model = (text: string): string | null => {
      const ascii = [...text.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '')]
        .map((ch) => {
          const cp = ch.codePointAt(0) as number
          return cp >= 0x660 && cp <= 0x669 ? String(cp - 0x660) : cp >= 0x6f0 && cp <= 0x6f9 ? String(cp - 0x6f0) : ch
        })
        .join('')
        .trim()
        .replace(/[\s\-().]/g, '')
      if (!/^\+?[0-9]+$/.test(ascii)) return null
      const international = (rest: string) => {
        if (rest.startsWith('966')) return naiveValid(sa, rest.slice(3)) ? `+${rest}` : null
        if (rest.startsWith('20')) return naiveValid(eg, rest.slice(2)) ? `+${rest}` : null
        return null
      }
      if (ascii.startsWith('+')) return international(ascii.slice(1))
      if (ascii.startsWith('00')) return international(ascii.slice(2))
      if (ascii.startsWith('0')) return naiveValid(sa, ascii.slice(1)) ? `+966${ascii.slice(1)}` : null
      if (naiveValid(sa, ascii)) return `+966${ascii}`
      if (ascii.startsWith('966') && naiveValid(sa, ascii.slice(3))) return `+${ascii}`
      return null
    }
    let valid = 0
    for (let i = 0; i < 3000; i++) {
      const nsn = randomNsn(r, pick(r, [sa, sa, sa, eg]))
      let text = mixDigits(r, pick(r, [`0${nsn}`, nsn, `966${nsn}`, `00966${nsn}`, `+966${nsn}`, `+20${nsn}`, `0020${nsn}`, `+966 ${nsn.slice(0, 2)} ${nsn.slice(2, 5)} ${nsn.slice(5)}`]))
      const edit = r()
      const at = Math.floor(r() * (text.length + 1))
      if (edit < 0.25) text = text.slice(0, at) + pick(r, noise) + text.slice(at)
      else if (edit < 0.45) text = text.slice(0, at) + text.slice(at + 1)
      else if (edit < 0.6) text = text.slice(0, at) + pick(r, noise) + text.slice(at + 1)
      const expected = model(text)
      const result = parsePhone(text, { region: 'SA' })
      if (result.e164 !== expected || (result.status === 'valid') !== (expected !== null)) {
        throw new Error(`${JSON.stringify(text)}: model ${expected}, parsePhone ${result.status} ${result.e164} ${result.error?.code}`)
      }
      if (expected) valid++
    }
    expect(valid).toBeGreaterThan(1000)
  })
})

describe('repeating an operation changes nothing', () => {
  test('PHN-60 seed 60, 600 cases: parse and format are idempotent; a parsed result fed back gives the same result', () => {
    const r = rng(60)
    for (let i = 0; i < 600; i++) {
      const plan = pick(r, plans)
      const e164 = `+${plan.callingCode}${randomNsn(r, plan)}`
      const first = parsePhone(e164)
      expect(parsePhone(first.e164 as string)).toEqual(first)
      expect(parsePhone(first.national as string, { region: plan.region })).toEqual(first)
      for (const numerals of NUMERALS) {
        for (const isolate of [false, true]) {
          const options = { numerals, isolate }
          const once = formatPhone(e164, options)
          expect(formatPhone(once, options)).toBe(once)
          expect(formatPhone(formatPhone(once, options), options)).toBe(once)
          // Changing the display preference never changes the value read back.
          expect(parsePhone(once)).toEqual({ ...first, bidiControlsRemoved: isolate ? 2 : 0 })
        }
        const national = formatPhone(e164, { style: 'national', numerals })
        expect(parsePhone(national, { region: plan.region })).toEqual(first)
        // A national display has no region in it, so formatPhone leaves it alone instead of guessing one.
        expect(formatPhone(national)).toBe(national)
      }
    }
  })

  test('PHN-61 formatPhone returns anything that is not a valid stored value unchanged, character for character', () => {
    for (const value of ['', ' ', '+', '+20', '+2010', '01012345678', '+971501234567', '+14155552671', '+20101234567x', '+2010123456789', 'null', 'undefined', '+966512345678\u200b', '٠١٠١٢٣٤٥٦٧٨']) {
      for (const style of ['international', 'national'] as const) {
        expect(formatPhone(value, { style, numerals: 'arab', isolate: true }), JSON.stringify(value)).toBe(value)
      }
    }
  })
})

describe('an editing session, driven the way a field hook drives it', () => {
  /** Types `ch` at the caret of the formatted text and reformats, as a hook does on every input event. */
  const typeAt = (state: { text: string; caret: number }, ch: string, region: string | undefined) => {
    const input = state.text.slice(0, state.caret) + ch + state.text.slice(state.caret)
    return formatPhonePartial(input, region, { caret: state.caret + ch.length })
  }
  /** Backspace at the caret; when the character before the caret is a separator the digit before it goes too. */
  const backspace = (state: { text: string; caret: number }, region: string | undefined) => {
    let from = state.caret - 1
    while (from > 0 && state.text[from] === NBSP) from--
    const input = state.text.slice(0, Math.max(0, from)) + state.text.slice(state.caret)
    return formatPhonePartial(input, region, { caret: Math.max(0, from) })
  }
  const examples = plans.flatMap((plan) => plan.types.map((t) => ({ plan, nsn: t.example })))

  test('PHN-62 typing every corpus example into the formatted text ends in the formatPhone display, in every written form and digit system; deleting walks back through the same texts', () => {
    for (const { plan, nsn } of examples) {
      const e164 = `+${plan.callingCode}${nsn}`
      const national = parsePhone(e164).national as string
      const forms: [string, string][] = [
        [national, formatPhone(e164, { style: 'national' })],
        [e164, formatPhone(e164)],
        [`00${plan.callingCode}${nsn}`, `00${NBSP}${formatPhone(e164).slice(1)}`],
      ]
      for (const [typed, display] of forms) {
        for (const numerals of NUMERALS) {
          const keys = [...toPhoneNumerals(typed, numerals)]
          let state: { text: string; caret: number } = { text: '', caret: 0 }
          const history: string[] = []
          for (const key of keys) {
            history.push(state.text)
            state = typeAt(state, key, plan.region)
            // The caret is always right after the key that was just typed.
            expect(state.text[state.caret - 1], `${typed} ${numerals}`).toBe(key)
            expect(state.caret).toBe(state.text.length)
          }
          expect(state.text, `${typed} ${numerals}`).toBe(toPhoneNumerals(display, numerals))
          expect(parsePhone(state.text, { region: plan.region }).e164).toBe(e164)
          // The text depends only on what is typed so far, so deleting from the end replays the history backwards.
          for (let step = history.length - 1; step >= 0; step--) {
            state = backspace(state, plan.region)
            expect(state.text, `${typed} ${numerals} back to ${step}`).toBe(history[step])
            expect(state.caret).toBe(state.text.length)
          }
        }
      }
    }
  })

  test('PHN-63 seed 63, 1500 cases: a digit typed in the middle lands before the caret, no other typed character moves across it, and the value is the edited one', () => {
    const r = rng(63)
    const typedOnly = (text: string) => text.replace(/\u00a0/g, '')
    for (let i = 0; i < 1500; i++) {
      const plan = pick(r, plans)
      const nsn = randomNsn(r, plan)
      const start = formatPhonePartial(pick(r, [`0${nsn}`, `+${plan.callingCode}${nsn}`, nsn]).slice(0, 1 + Math.floor(r() * 13)), plan.region)
      const caret = Math.floor(r() * (start.text.length + 1))
      const key = mixDigits(r, String(Math.floor(r() * 10)))
      const after = typeAt({ text: start.text, caret }, key, plan.region)
      const left = typedOnly(start.text.slice(0, caret))
      const right = typedOnly(start.text.slice(caret))
      expect(typedOnly(after.text)).toBe(left + key + right)
      expect(typedOnly(after.text.slice(0, after.caret))).toBe(left + key)
      expect(after.text[after.caret - 1]).toBe(key)
      expect(mapPhoneCaret(start.text.slice(0, caret) + key + start.text.slice(caret), caret + 1, after.text)).toBe(after.caret)
    }
  })

  test('PHN-64 the caret never goes backwards as the input caret moves forwards, and every out-of-range caret is clamped', () => {
    const inputs = ['01012345678', `010${NBSP}12345678`, '+201012345678', `${BIDI.RLM}٠١٠ ١٢٣٤ ٥٦٧٨${BIDI.LRM}`, '(050) 123-4567', '00966512345678', '9200 12345', '']
    for (const input of inputs) {
      for (const region of ['EG', 'SA', undefined]) {
        const whole = formatPhonePartial(input, region)
        let previous = 0
        for (let caret = 0; caret <= input.length; caret++) {
          const out = formatPhonePartial(input, region, { caret })
          expect(out.text).toBe(whole.text)
          expect(out.caret).toBeGreaterThanOrEqual(previous)
          expect(out.caret).toBeLessThanOrEqual(out.text.length)
          previous = out.caret
        }
        expect(formatPhonePartial(input, region, { caret: 0 }).caret).toBe(0)
        expect(formatPhonePartial(input, region, { caret: -1 }).caret).toBe(0)
        expect(formatPhonePartial(input, region, { caret: Number.NEGATIVE_INFINITY }).caret).toBe(0)
        expect(formatPhonePartial(input, region, { caret: input.length + 50 }).caret).toBe(whole.caret)
        expect(formatPhonePartial(input, region, { caret: Number.POSITIVE_INFINITY }).caret).toBe(whole.caret)
        expect(whole.caret).toBe(whole.text.length)
        // A caret that is not a number is put at the start, not at NaN.
        expect(formatPhonePartial(input, region, { caret: Number.NaN }).caret).toBe(0)
      }
    }
    // Unreadable input: the text is untouched and the caret is only clamped (here inside a surrogate pair's range).
    expect(formatPhonePartial('01😀2', 'EG', { caret: 3 })).toEqual({ text: '01😀2', caret: 3, digits: null, formatted: false })
    expect(formatPhonePartial('01😀2', 'EG', { caret: 99 })).toEqual({ text: '01😀2', caret: 5, digits: null, formatted: false })
  })

  test('PHN-65 mapPhoneCaret: counts typed characters only, clamps, and maps between digit systems and groupings', () => {
    expect(mapPhoneCaret('', 0, '')).toBe(0)
    expect(mapPhoneCaret('', 5, '010')).toBe(0)
    expect(mapPhoneCaret('010', -3, `010${NBSP}1`)).toBe(0)
    expect(mapPhoneCaret('010', 99, `010${NBSP}1`)).toBe(3)
    expect(mapPhoneCaret('0101', 4, `010${NBSP}1`)).toBe(5)
    expect(mapPhoneCaret(`010${NBSP}1234`, 4, '0101234')).toBe(3)
    expect(mapPhoneCaret('٠١٠١٢٣٤', 5, `010${NBSP}1234`)).toBe(6)
    expect(mapPhoneCaret(`+20${NBSP}10`, 3, '+2010')).toBe(3)
    expect(mapPhoneCaret(`${BIDI.RLM}+20`, 1, '+20')).toBe(0)
    expect(mapPhoneCaret('01012345678', 11, '010')).toBe(3)
  })
})

describe('what a display string is made of', () => {
  test('PHN-66 seed 66, 600 cases: only digits of the asked system, "+", U+00A0 and (when asked) one LRI … PDI pair; never U+0020, never a mark', () => {
    const r = rng(66)
    const digitClass = { latn: '0-9', arab: '\u0660-\u0669', arabext: '\u06f0-\u06f9' }
    for (let i = 0; i < 600; i++) {
      const plan = pick(r, plans)
      const e164 = `+${plan.callingCode}${randomNsn(r, plan)}`
      for (const numerals of NUMERALS) {
        const d = digitClass[numerals]
        const group = `[${d}]+`
        expect(formatPhone(e164, { numerals })).toMatch(new RegExp(`^\\+${group}(?:\u00a0${group})+$`))
        expect(formatPhone(e164, { numerals, style: 'national' })).toMatch(new RegExp(`^${group}(?:\u00a0${group})+$`))
        expect(formatPhone(e164, { numerals, isolate: true })).toMatch(new RegExp(`^\u2066\\+${group}(?:\u00a0${group})+\u2069$`))
      }
    }
  })
})
