/**
 * @hayzo/arabic/phone — unit suite (node). Test ids PHN-01 … PHN-29; the cross-check against the existing
 * parsePhoneEG is in phone.crosscheck.test.ts (PHN-40 …).
 */
import { describe, expect, test } from 'vitest'
// The README import, through the package subpath a consumer uses.
import { formatPhone as formatPhoneFromPackage, parsePhone as parsePhoneFromPackage } from '@hayzo/arabic/phone'
import { NBSP } from '../digits'
import { formatPhoneEG } from '../phone.ts'
import { parsePhoneWith } from './engine'
import { PHONE_FIXTURE_SETS } from './generated/phone-fixtures'
import {
  cleanPhoneInput,
  formatPartial,
  formatPhone,
  formatPhonePartial,
  mapPhoneCaret,
  parsePhone,
  PHONE_CALLING_CODES,
  PHONE_PLANS,
  PHONE_REGIONS,
  toPhoneNumerals,
  type PhoneNumberType,
  type PhonePlan,
  type PhoneRegion,
} from './index'

// Small deterministic PRNG (mulberry32) — the seed is stated in each property's title.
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

/** Naive model of validity: the corpus pattern of one type, tested directly. */
function naiveType(plan: PhonePlan, nsn: string): PhoneNumberType | null {
  for (const t of plan.types) if (t.lengths.includes(nsn.length) && new RegExp(`^(?:${t.pattern})$`).test(nsn)) return t.type
  return null
}

/** A random valid national significant number: rejection sampling around the corpus example of a random type. */
function randomNumber(r: () => number, plan: PhonePlan): { nsn: string; type: PhoneNumberType } {
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const t = pick(r, plan.types)
    const length = pick(r, t.lengths)
    const keep = Math.floor(r() * 5)
    const nsn = (t.example.slice(0, keep) + randomDigits(r, length)).slice(0, length)
    if (new RegExp(`^(?:${t.pattern})$`).test(nsn)) return { nsn, type: naiveType(plan, nsn) as PhoneNumberType }
  }
  throw new Error('no valid number found')
}

const LRM = '\u200e'
const RLM = '\u200f'
const ALM = '\u061c'
const plans = PHONE_REGIONS.map((region) => PHONE_PLANS[region])

describe('smallest usage', () => {
  test('PHN-01 the README snippet: one import, one call, Arabic-Indic digits in, E.164 out', () => {
    const phone = parsePhoneFromPackage('٠١٠ ١٢٣٤ ٥٦٧٨', { region: 'EG' })
    expect(phone.e164).toBe('+201012345678')
    expect(formatPhoneFromPackage('+201012345678')).toBe(`+20${NBSP}10${NBSP}12345678`)
    expect(parsePhoneFromPackage).toBe(parsePhone)
    expect(formatPhoneFromPackage).toBe(formatPhone)

    expect(phone).toEqual({
      status: 'valid',
      e164: '+201012345678',
      region: 'EG',
      callingCode: '20',
      type: 'mobile',
      national: '01012345678',
      bidiControlsRemoved: 0,
      error: null,
    })
  })

  test('PHN-02 an international number needs no options at all', () => {
    expect(parsePhone('+966 51 234 5678')).toMatchObject({ status: 'valid', e164: '+966512345678', region: 'SA', type: 'mobile', national: '0512345678' })
    expect(parsePhone('')).toMatchObject({ status: 'empty', e164: null, error: null })
    expect(parsePhone('  \u200f ')).toMatchObject({ status: 'empty', bidiControlsRemoved: 1 })
  })
})

describe('corpus examples (EG, SA)', () => {
  const examples = plans.flatMap((plan) => plan.types.map((t) => ({ plan, type: t.type, nsn: t.example })))

  test('PHN-03 the table holds the nine corpus examples: EG 4 types, SA 5 types', () => {
    expect(examples.map((e) => `${e.plan.region}.${e.type}=${e.nsn}`)).toEqual([
      'EG.mobile=1001234567',
      'EG.fixedLine=234567890',
      'EG.tollFree=8001234567',
      'EG.premiumRate=9001234567',
      'SA.mobile=512345678',
      'SA.fixedLine=112345678',
      'SA.tollFree=8001234567',
      'SA.premiumRate=925012345',
      'SA.sharedCost=920012345',
    ])
  })

  test.each(examples)('PHN-04 corpus example $plan.region $type $nsn parses in every written form and digit system', ({ plan, type, nsn }) => {
    const e164 = `+${plan.callingCode}${nsn}`
    const forms = [
      e164,
      `${plan.internationalPrefix}${plan.callingCode}${nsn}`,
      `${plan.nationalPrefix ?? ''}${nsn}`,
      nsn,
      `${plan.callingCode}${nsn}`,
      `+${plan.callingCode} ${nsn.slice(0, 3)}-${nsn.slice(3)}`,
      `(${plan.nationalPrefix ?? ''}${nsn.slice(0, 2)}) ${nsn.slice(2, 5)}.${nsn.slice(5)}`,
    ]
    for (const form of forms) {
      for (const numerals of ['latn', 'arab', 'arabext'] as const) {
        const typed = toPhoneNumerals(form, numerals)
        const parsed = parsePhone(typed, { region: plan.region })
        expect(parsed, typed).toMatchObject({ status: 'valid', e164, region: plan.region, callingCode: plan.callingCode, type, error: null })
      }
    }
  })

  // Written by hand from the corpus format rules (data/phone/EG.json, SA.json `formats`), not computed.
  const expectedDisplay: Record<string, [international: string, national: string]> = {
    '+201001234567': ['+20 10 01234567', '010 01234567'],
    '+20234567890': ['+20 2 34567890', '02 34567890'],
    '+208001234567': ['+20 800 123 4567', '0800 123 4567'],
    '+209001234567': ['+20 900 123 4567', '0900 123 4567'],
    '+966512345678': ['+966 51 234 5678', '051 234 5678'],
    '+966112345678': ['+966 11 234 5678', '011 234 5678'],
    '+9668001234567': ['+966 800 123 4567', '800 123 4567'],
    '+966925012345': ['+966 9250 12345', '9250 12345'],
    '+966920012345': ['+966 9200 12345', '9200 12345'],
  }

  test.each(examples)('PHN-05 corpus example $plan.region $type $nsn is displayed in the groups the corpus gives', ({ plan, nsn }) => {
    const e164 = `+${plan.callingCode}${nsn}`
    const want = expectedDisplay[e164]
    expect(want).toBeDefined()
    const [international, national] = want as [string, string]
    expect(formatPhone(e164)).toBe(international.replace(/ /g, NBSP))
    expect(formatPhone(e164, { style: 'international' })).toBe(international.replace(/ /g, NBSP))
    expect(formatPhone(e164, { style: 'national' })).toBe(national.replace(/ /g, NBSP))
    // `national` in the parse result is the same dialling form without separators.
    expect(parsePhone(e164).national).toBe(national.replace(/ /g, ''))
    // Both display forms read back to the same value.
    expect(parsePhone(formatPhone(e164)).e164).toBe(e164)
    expect(parsePhone(formatPhone(e164, { style: 'national' }), { region: plan.region }).e164).toBe(e164)
  })

  test('PHN-06 every example is classified as its own type and as no other', () => {
    for (const { plan, type, nsn } of examples) {
      expect(parsePhone(`+${plan.callingCode}${nsn}`).type).toBe(type)
      for (const other of plan.types.filter((t) => t.type !== type)) {
        const only = parsePhone(`+${plan.callingCode}${nsn}`, { types: [other.type] })
        expect(only.status).toBe('invalid')
        expect(only.error?.recognized).toEqual({ region: plan.region, type, e164: `+${plan.callingCode}${nsn}` })
      }
    }
  })
})

describe('display', () => {
  test('PHN-07 groups are joined with U+00A0 and no ASCII space, in every style and numbering system', () => {
    for (const style of ['international', 'national'] as const) {
      for (const numerals of ['latn', 'arab', 'arabext'] as const) {
        const shown = formatPhone('+966512345678', { style, numerals })
        expect(shown).not.toContain(' ')
        expect(shown).toContain(NBSP)
        expect(shown).not.toMatch(/[\u200e\u200f\u2066-\u2069]/)
      }
    }
    expect(formatPhone('+201012345678', { numerals: 'arab' })).toBe(`+٢٠${NBSP}١٠${NBSP}١٢٣٤٥٦٧٨`)
    expect(formatPhone('+201012345678', { style: 'national', numerals: 'arab' })).toBe(`٠١٠${NBSP}١٢٣٤٥٦٧٨`)
    expect(formatPhone('+201012345678', { style: 'national', numerals: 'arabext' })).toBe(`۰۱۰${NBSP}۱۲۳۴۵۶۷۸`)
  })

  test('PHN-08 isolate wraps the number in LRI … PDI and the isolated text still parses to the same value', () => {
    const shown = formatPhone('+201012345678', { isolate: true })
    expect(shown).toBe(`\u2066+20${NBSP}10${NBSP}12345678\u2069`)
    expect(parsePhone(shown)).toMatchObject({ status: 'valid', e164: '+201012345678', bidiControlsRemoved: 2 })
  })

  test('PHN-09 the corpus grouping differs from formatPhoneEG, which is left as it was', () => {
    // The existing function: the owner's 2-4-4 grouping, pinned by FM-F03.
    expect(formatPhoneEG('+201012345678')).toBe(`+20${NBSP}10${NBSP}1234${NBSP}5678`)
    // The plan-driven function: libphonenumber's 2-8 grouping, as the corpus records it.
    expect(formatPhone('+201012345678')).toBe(`+20${NBSP}10${NBSP}12345678`)
    // Either display parses to the same stored value.
    expect(parsePhone(formatPhoneEG('+201012345678')).e164).toBe(parsePhone(formatPhone('+201012345678')).e164)
  })

  test('PHN-10 a value that is not a valid EG or SA number is returned unchanged, never regrouped', () => {
    for (const value of ['+971501234567', '+14155552671', '+2010123', 'hello', '', '01012345678', '+20 10 1234 567O']) {
      expect(formatPhone(value)).toBe(value)
      expect(formatPhone(value, { style: 'national', numerals: 'arab', isolate: true })).toBe(value)
    }
  })
})

describe('unsupported regions are reported, not judged', () => {
  test('PHN-11 a calling code the corpus knows but has no plan for: unsupported with the calling code', () => {
    const uae = parsePhone('+971 50 123 4567', { region: 'EG' })
    expect(uae).toMatchObject({ status: 'unsupported', e164: null, region: null, callingCode: '971', type: null, national: null })
    expect(uae.error).toMatchObject({ code: 'unsupported-region', callingCode: '971', regions: ['AE'] })
    expect(parsePhone('00971501234567', { region: 'SA' })).toMatchObject({ status: 'unsupported', callingCode: '971' })
    // +212 is shared by Morocco and Western Sahara in the corpus.
    expect(parsePhone('+212612345678').error).toMatchObject({ code: 'unsupported-region', callingCode: '212', regions: ['MA', 'EH'] })
  })

  test('PHN-12 every non-EG/SA calling code in the table gives unsupported for any digits after it', () => {
    const r = rng(11)
    const others = PHONE_CALLING_CODES.filter((c) => !c.supported)
    expect(others).toHaveLength(20)
    for (const code of others) {
      for (let i = 0; i < 25; i++) {
        const parsed = parsePhone(`+${code.callingCode}${randomDigits(r, Math.floor(r() * 11))}`)
        expect(parsed.status).toBe('unsupported')
        expect(parsed.callingCode).toBe(code.callingCode)
        expect(parsed.e164).toBeNull()
      }
    }
  })

  test('PHN-13 a calling code outside the corpus is unsupported with no calling code: its length is not guessed', () => {
    for (const text of ['+14155552671', '+442071838750', '+33 1 23 45 67 89', '+211912345678']) {
      const parsed = parsePhone(text, { region: 'EG' })
      expect(parsed).toMatchObject({ status: 'unsupported', callingCode: null, e164: null })
      expect(parsed.error?.code).toBe('unsupported-region')
      expect(parsed.error?.callingCode).toBeUndefined()
    }
  })

  test('PHN-14 a region without a plan: national input is unsupported, international EG/SA input is still read', () => {
    const local = parsePhone('0501234567', { region: 'AE' })
    expect(local).toMatchObject({ status: 'unsupported', e164: null, region: null, callingCode: null })
    expect(local.error).toMatchObject({ code: 'unsupported-region', regions: ['AE'] })
    expect(parsePhone('+201012345678', { region: 'AE' })).toMatchObject({ status: 'valid', region: 'EG' })
  })
})

describe('input as people write it', () => {
  test('PHN-15 pasted bidi controls are removed and counted (RLM, LRM, ALM, embeddings, isolates)', () => {
    expect(parsePhone(`${RLM}01012345678`, { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+201012345678', bidiControlsRemoved: 1 })
    expect(parsePhone(`${LRM}+20 10 1234 5678${LRM}`)).toMatchObject({ status: 'valid', e164: '+201012345678', bidiControlsRemoved: 2 })
    expect(parsePhone('\u202a+966 51 234 5678\u202c')).toMatchObject({ status: 'valid', e164: '+966512345678', bidiControlsRemoved: 2 })
    expect(parsePhone('\u2066٠٥١٢٣٤٥٦٧٨\u2069', { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+966512345678', bidiControlsRemoved: 2 })
    expect(parsePhone(`${ALM}٠٥١ ٢٣٤${RLM} ٥٦٧٨`, { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+966512345678', bidiControlsRemoved: 2 })
  })

  test('PHN-16 Arabic-Indic, Extended Arabic-Indic and mixed digit systems give the same value', () => {
    const want = { status: 'valid', e164: '+201012345678' }
    expect(parsePhone('٠١٠١٢٣٤٥٦٧٨', { region: 'EG' })).toMatchObject(want)
    expect(parsePhone('۰۱۰۱۲۳۴۵۶۷۸', { region: 'EG' })).toMatchObject(want)
    expect(parsePhone('0101234567٨', { region: 'EG' })).toMatchObject(want)
    expect(parsePhone('+٢٠ ١٠ ١٢٣٤ ٥٦٧٨')).toMatchObject(want)
    expect(parsePhone('٠٠٢٠١٠١٢٣٤٥٦٧٨', { region: 'EG' })).toMatchObject(want)
    expect(parsePhone('۰۰۹۶۶۵۱۲۳۴۵۶۷۸', { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+966512345678', region: 'SA' })
  })

  test('PHN-17 separators: spaces, U+00A0, U+202F, dashes, dots, parentheses; a slash is not one', () => {
    for (const text of ['010 1234 5678', '010\u00a01234\u00a05678', '010\u202f1234\u202f5678', '010-1234-5678', '010.1234.5678', '(010) 1234 5678', ' 01012345678 ']) {
      expect(parsePhone(text, { region: 'EG' }), text).toMatchObject({ status: 'valid', e164: '+201012345678' })
    }
    expect(parsePhone('٠١٠/١٢٣٤/٥٦٧٨', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: '/' })
  })

  test('PHN-18 the trunk zero after the calling code is rejected as too-long, with the repaired number offered', () => {
    for (const text of ['+2001012345678', '+20 (0) 10 1234 5678', '00200 1012345678']) {
      const parsed = parsePhone(text, { region: 'EG' })
      expect(parsed, text).toMatchObject({ status: 'invalid', e164: null, callingCode: '20' })
      expect(parsed.error).toMatchObject({ code: 'too-long', suggestions: ['+201012345678'] })
      expect(parsed.error?.fix.en).toContain('+201012345678')
    }
    expect(parsePhone('+966 0512345678').error).toMatchObject({ code: 'too-long', suggestions: ['+966512345678'] })
  })

  test('PHN-19 letters, look-alikes, a second plus and Arabic words are invalid-character with the character', () => {
    expect(parsePhone('010-1234-567O', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: 'O' })
    expect(parsePhone('010l2345678', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: 'l' })
    expect(parsePhone('++201012345678').error).toMatchObject({ code: 'invalid-character', char: '+' })
    expect(parsePhone('20+1012345678', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: '+' })
    expect(parsePhone('٠١٠ ١٢٣٤ ٥٦٧٨ تحويلة 12', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: 'ت' })
    expect(parsePhone('010 1234 567📞', { region: 'EG' }).error).toMatchObject({ code: 'invalid-character', char: '📞' })
    expect(parsePhone('010-1234-567O', { region: 'EG' }).error?.message.ar).toContain('يشبه الرقم 0')
  })

  test('PHN-20 too-short, too-long and invalid-prefix follow the plan', () => {
    const eg = (text: string) => parsePhone(text, { region: 'EG' })
    expect(eg('0101234567').error?.code).toBe('too-short') // a mobile with a digit missing
    expect(eg('010123456789').error?.code).toBe('too-long')
    expect(eg('01312345678').error?.code).toBe('invalid-prefix') // 013 is not a mobile prefix and 0131… is not a landline
    expect(eg('0712345678').error?.code).toBe('invalid-prefix') // nothing in Egypt starts with 7
    expect(eg('0712345').error?.code).toBe('too-short') // …but 7 digits are fewer than any Egyptian number has
    expect(eg('0').error?.code).toBe('too-short')
    expect(eg('---').error?.code).toBe('too-short')
    expect(eg('+').error?.code).toBe('too-short')
    expect(eg('+2').error?.code).toBe('too-short')
    expect(eg('+20').error?.code).toBe('too-short')
    expect(eg('+0201012345678').error?.code).toBe('invalid-prefix')
    expect(eg('+2010123456781234567').error?.code).toBe('too-long') // more than 15 digits is not E.164
    const sa = (text: string) => parsePhone(text, { region: 'SA' })
    expect(sa('051234567').error?.code).toBe('too-short')
    expect(sa('05123456789').error?.code).toBe('too-long')
    expect(sa('0212345678').error?.code).toBe('invalid-prefix')
    expect(sa('0579912345').error?.code).toBe('invalid-prefix') // 5799 is outside 579[0-8]
    expect(sa('0579812345')).toMatchObject({ status: 'valid', type: 'mobile' })
  })

  test('PHN-21 a full plan reads landlines and service numbers that parsePhoneEG does not', () => {
    expect(parsePhone('02 2345 6789', { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+20223456789', type: 'fixedLine', national: '0223456789' })
    expect(parsePhone('03 4567890', { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+2034567890', type: 'fixedLine' })
    expect(parsePhone('0800 123 4567', { region: 'EG' })).toMatchObject({ status: 'valid', type: 'tollFree' })
    expect(parsePhone('011 234 5678', { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+966112345678', type: 'fixedLine' })
    expect(parsePhone('9200 12345', { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+966920012345', type: 'sharedCost', national: '920012345' })
    expect(parsePhone('800 123 4567', { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+9668001234567', type: 'tollFree', national: '8001234567' })
  })
})

describe('nothing is guessed', () => {
  test('PHN-22 a national number without a region is region-required, with every supported reading offered', () => {
    // 050… matches an Egyptian fixed-line pattern (5[05]) and the Saudi mobile pattern.
    const both = parsePhone('0501234567')
    expect(both).toMatchObject({ status: 'invalid', e164: null, region: null })
    expect(both.error).toMatchObject({ code: 'region-required', suggestions: ['+20501234567', '+966501234567'] })
    expect(parsePhone('01012345678').error).toMatchObject({ code: 'region-required', suggestions: ['+201012345678'] })
    expect(parsePhone('0712345').error?.code).toBe('region-required')
    expect(parsePhone('0712345').error?.suggestions).toBeUndefined()
    // "00" is the international prefix of a region; without a region it is not assumed.
    expect(parsePhone('00201012345678').error?.code).toBe('region-required')
    // With the region the same digits are read.
    expect(parsePhone('0501234567', { region: 'EG' })).toMatchObject({ status: 'valid', region: 'EG', type: 'fixedLine' })
    expect(parsePhone('0501234567', { region: 'SA' })).toMatchObject({ status: 'valid', region: 'SA', type: 'mobile' })
    expect(parsePhone('0501234567', { region: 'sa' })).toMatchObject({ status: 'valid', region: 'SA' })
    expect(formatPartial('0501234', 'sa').text).toBe(`050${NBSP}123${NBSP}4`)
  })

  test('PHN-23 the default region does not limit international numbers; `regions` and `types` do', () => {
    expect(parsePhone('+966512345678', { region: 'EG' })).toMatchObject({ status: 'valid', region: 'SA' })
    const onlyEgypt = parsePhone('+966512345678', { region: 'EG', regions: ['EG'] })
    expect(onlyEgypt).toMatchObject({ status: 'invalid', e164: null, callingCode: '966' })
    expect(onlyEgypt.error).toMatchObject({ code: 'invalid-prefix', callingCode: '966', recognized: { region: 'SA', type: 'mobile', e164: '+966512345678' } })
    expect(onlyEgypt.error?.fix.en).toContain('Egypt (+20)')
    expect(onlyEgypt.error?.fix.ar).toContain('مصر')
    const onlyMobiles = parsePhone('02 2345 6789', { region: 'EG', types: ['mobile'] })
    expect(onlyMobiles.error).toMatchObject({ code: 'too-short', recognized: { region: 'EG', type: 'fixedLine', e164: '+20223456789' } })
    expect(onlyMobiles.error?.message.en).toContain('landline')
    expect(onlyMobiles.error?.message.ar).toContain('أرضي')
    // An unsupported region stays unsupported under a restriction: it is not turned into "invalid".
    expect(parsePhone('+971501234567', { region: 'EG', regions: ['EG'] }).status).toBe('unsupported')
    expect(parsePhone('01012345678', { region: 'EG', regions: ['SA'] }).error).toMatchObject({ code: 'invalid-prefix', recognized: { region: 'EG' } })
  })

  test('PHN-24 two valid readings of bare digits are reported as ambiguous with both suggestions (synthetic plan)', () => {
    // No such collision exists in the EG and SA plans (PHN-27 searches for one); this plan is built to have it.
    const plan: PhonePlan = {
      region: 'EG',
      name: { ar: 'تجربة', en: 'Test' },
      callingCode: '20',
      internationalPrefix: '00',
      nationalPrefix: '0',
      confidence: 'unverified',
      types: [
        { type: 'fixedLine', pattern: '2\\d{9}', partial: '2?|2\\d{0,9}', lengths: [10], example: '2012345678' },
        { type: 'mobile', pattern: '1\\d{7}', partial: '1?|1\\d{0,7}', lengths: [8], example: '12345678' },
      ],
      formats: [],
    }
    const tables = { plans: { EG: plan }, callingCodes: [{ callingCode: '20', regions: ['EG'], supported: true, confidence: 'unverified' as const }] }
    const parsed = parsePhoneWith(tables, '2012345678', { region: 'EG' })
    expect(parsed).toMatchObject({ status: 'invalid', e164: null })
    expect(parsed.error).toMatchObject({ code: 'ambiguous', suggestions: ['+202012345678', '+2012345678'] })
    // Each unambiguous way of writing either number is still read.
    expect(parsePhoneWith(tables, '02012345678', { region: 'EG' }).e164).toBe('+202012345678')
    expect(parsePhoneWith(tables, '+2012345678', { region: 'EG' }).e164).toBe('+2012345678')
  })

  test('PHN-25 every error has a code, a message and a fix in Arabic and English; Arabic text isolates LTR fragments', () => {
    const cases: [string, Parameters<typeof parsePhone>[1], string][] = [
      ['010x', { region: 'EG' }, 'invalid-character'],
      ['0101234567', { region: 'EG' }, 'too-short'],
      ['010123456789', { region: 'EG' }, 'too-long'],
      ['+2001012345678', undefined, 'too-long'],
      ['0712345678', { region: 'EG' }, 'invalid-prefix'],
      ['+0123', undefined, 'invalid-prefix'],
      ['+966512345678', { regions: ['EG'] }, 'invalid-prefix'],
      ['+971501234567', undefined, 'unsupported-region'],
      ['+14155552671', undefined, 'unsupported-region'],
      ['0501234567', { region: 'AE' }, 'unsupported-region'],
      ['0501234567', undefined, 'region-required'],
    ]
    for (const [text, options, code] of cases) {
      const error = parsePhone(text, options).error
      expect(error?.code, text).toBe(code)
      for (const part of [error?.message, error?.fix]) {
        expect(part?.ar, text).toMatch(/[\u0621-\u064a]/)
        expect(part?.en, text).toMatch(/^[\x20-\x7e]+$/)
        // In the Arabic text a "+" never stands outside an LTR isolate, and isolates are balanced.
        const ar = part?.ar ?? ''
        expect((ar.match(/[\u2066\u2068]/g) ?? []).length).toBe((ar.match(/\u2069/g) ?? []).length)
        expect(ar.replace(/[\u2066\u2068][^\u2069]*\u2069/g, '')).not.toMatch(/\+\d/)
      }
    }
    expect(parsePhone('0101234567', { region: 'EG' }).error?.fix.en).toBe('Complete the number. Example: 01001234567')
    expect(parsePhone('051234567', { region: 'SA' }).error?.fix.ar).toBe('أكمل الرقم. مثال: \u20660512345678\u2069')
  })
})

describe('generated tables', () => {
  test('PHN-26 only EG and SA are compiled; 22 corpus regions contribute a prefix-free calling code', () => {
    expect(PHONE_REGIONS).toEqual(['EG', 'SA'])
    expect(Object.keys(PHONE_PLANS)).toEqual(['EG', 'SA'])
    expect(PHONE_CALLING_CODES).toHaveLength(22)
    expect(PHONE_CALLING_CODES.filter((c) => c.supported).map((c) => c.regions)).toEqual([['EG'], ['SA']])
    for (const a of PHONE_CALLING_CODES) {
      expect(a.confidence).toBe('verified')
      for (const b of PHONE_CALLING_CODES) if (a !== b) expect(b.callingCode.startsWith(a.callingCode)).toBe(false)
    }
    for (const plan of plans) {
      expect(plan.confidence).toBe('verified')
      expect(plan.internationalPrefix).toBe('00')
      expect(plan.nationalPrefix).toBe('0')
    }
  })

  test('PHN-27 derived partial patterns equal a brute-force model for every prefix of up to 5 digits', () => {
    for (const plan of plans) {
      for (const t of plan.types) {
        const full = new RegExp(`^(?:${t.pattern})$`)
        const partial = new RegExp(`^(?:${t.partial})$`)
        // Naive model: a prefix is viable when some 5-digit head beginning with it, padded with zeros, is a number.
        const viable = new Set<string>()
        for (let n = 0; n < 100_000; n++) {
          const head = String(n).padStart(5, '0')
          if (t.lengths.some((length) => full.test(head + '0'.repeat(length - 5)))) for (let k = 0; k <= 5; k++) viable.add(head.slice(0, k))
        }
        expect(viable.size).toBeGreaterThan(5)
        for (let k = 0; k <= 5; k++) {
          for (let n = 0; n < 10 ** k; n++) {
            const prefix = k === 0 ? '' : String(n).padStart(k, '0')
            if (partial.test(prefix) !== viable.has(prefix)) throw new Error(`${plan.region}.${t.type}: partial pattern wrong on "${prefix}"`)
          }
        }
      }
      // No number of the plan starts with the trunk prefix, and no 5-digit head makes the two bare readings collide.
      for (let n = 0; n < 100_000; n++) {
        const head = String(n).padStart(5, '0')
        for (const length of [8, 9, 10, 11, 12, 13]) {
          const digits = head + '0'.repeat(length - 5)
          const bare = naiveType(plan, digits)
          if (bare !== null && digits.startsWith('0')) throw new Error(`${plan.region}: ${digits} starts with the trunk prefix`)
          // Every valid number has a display format: the national significant number is cut into at least two groups.
          if (bare !== null && formatPhone(`+${plan.callingCode}${digits}`).split(NBSP).length < 3) throw new Error(`${plan.region}: no format for ${digits}`)
          if (bare !== null && digits.startsWith(plan.callingCode) && naiveType(plan, digits.slice(plan.callingCode.length)) !== null) {
            throw new Error(`${plan.region}: ${digits} is ambiguous`)
          }
        }
      }
    }
  })
})

describe('corpus fixtures beyond the EG contract', () => {
  const cases = PHONE_FIXTURE_SETS.flatMap((s) => s.cases)

  test('PHN-28 format-only cases (PI-040 … PI-042): cleaning gives the expected string, with no claim of validity', () => {
    const formatOnly = cases.filter((c) => c.expected?.kind === 'format-only')
    expect(formatOnly.map((c) => c.id)).toEqual(['PI-040', 'PI-041', 'PI-042'])
    for (const c of formatOnly) {
      const cleaned = cleanPhoneInput(c.text)
      expect(cleaned).toMatchObject({ status: 'cleaned', text: c.expected?.kind === 'format-only' ? c.expected.e164 : null, error: null })
    }
    expect(cleanPhoneInput('')).toMatchObject({ status: 'empty', text: null })
    expect(cleanPhoneInput('05x')).toMatchObject({ status: 'invalid', text: null, error: { code: 'invalid-character', char: 'x' } })
    // +966501234567 happens to be a valid SA mobile under the plan; +971… is unsupported and stays unjudged.
    expect(parsePhone('+966 50 123 4567', { region: 'SA' })).toMatchObject({ status: 'valid', e164: '+966501234567' })
    expect(parsePhone('+971-50-123-4567', { region: 'AE' })).toMatchObject({ status: 'unsupported', callingCode: '971' })
  })

  test('PHN-29 cases the corpus leaves without an expectation (PI-043 … PI-046): what this package answers', () => {
    const open = cases.filter((c) => c.expected === null)
    expect(open.map((c) => c.id)).toEqual(['PI-043', 'PI-044', 'PI-045', 'PI-046'])
    const answer = Object.fromEntries(open.map((c) => [c.id, parsePhone(c.text, { region: c.region })]))
    // These are this package's readings under the SA plan, not corpus-backed expectations.
    expect(answer['PI-043']).toMatchObject({ status: 'valid', e164: '+966501234567' }) // 00 read as SA's international prefix
    expect(answer['PI-044']).toMatchObject({ status: 'valid', e164: '+966501234567' }) // national form, Arabic-Indic digits
    expect(answer['PI-045']).toMatchObject({ status: 'unsupported', e164: null }) // AE has no plan
    expect(answer['PI-046']).toMatchObject({ status: 'valid', e164: '+966501234567' }) // calling code without "+"
  })
})

describe('as you type', () => {
  const typing = (digits: string, region?: PhoneRegion) => Array.from({ length: digits.length }, (_, i) => formatPartial(digits.slice(0, i + 1), region).text.replace(/\u00a0/g, '_'))

  test('PHN-30 an Egyptian mobile typed digit by digit, national and international', () => {
    expect(typing('01012345678', 'EG')).toEqual(['0', '01', '010', '010_1', '010_12', '010_123', '010_1234', '010_12345', '010_123456', '010_1234567', '010_12345678'])
    expect(typing('+201012345678', 'EG')).toEqual([
      '+', '+2', '+20', '+20_1', '+20_10', '+20_10_1', '+20_10_12', '+20_10_123', '+20_10_1234', '+20_10_12345', '+20_10_123456', '+20_10_1234567', '+20_10_12345678',
    ])
    expect(formatPartial('00201012345678', 'EG').text).toBe(`00${NBSP}20${NBSP}10${NBSP}12345678`)
    expect(formatPartial('0223456789', 'EG').text).toBe(`02${NBSP}23456789`)
    expect(formatPartial('08001234567', 'EG').text).toBe(`0800${NBSP}123${NBSP}4567`)
  })

  test('PHN-31 a Saudi mobile, unified number and toll-free number typed digit by digit', () => {
    expect(typing('0512345678', 'SA')).toEqual(['0', '05', '051', '051_2', '051_23', '051_234', '051_234_5', '051_234_56', '051_234_567', '051_234_5678'])
    expect(typing('920012345', 'SA')).toEqual(['9', '92', '920', '9200', '9200_1', '9200_12', '9200_123', '9200_1234', '9200_12345'])
    expect(formatPartial('8001234567', 'SA').text).toBe(`800${NBSP}123${NBSP}4567`)
    expect(formatPartial('+966512345678').text).toBe(`+966${NBSP}51${NBSP}234${NBSP}5678`)
    expect(formatPartial('512345678', 'SA').text).toBe(`51${NBSP}234${NBSP}5678`)
  })

  test('PHN-32 what was typed is kept: digit system, extra digits, unsupported codes; only separators are placed', () => {
    expect(formatPartial('٠١٠١٢٣٤', 'EG')).toEqual({ text: `٠١٠${NBSP}١٢٣٤`, caret: 8, digits: '0101234', formatted: true })
    expect(formatPartial('۰۵۱۲۳', 'SA').text).toBe(`۰۵۱${NBSP}۲۳`)
    expect(formatPartial('٠١٠١٢٣٤', 'EG', { numerals: 'latn' }).text).toBe(`010${NBSP}1234`)
    expect(formatPartial('0101234', 'EG', { numerals: 'arab' }).text).toBe(`٠١٠${NBSP}١٢٣٤`)
    // One digit too many: grouping is dropped rather than a digit.
    expect(formatPartial('010123456789', 'EG')).toMatchObject({ text: '010123456789', digits: '010123456789' })
    // A calling code without a plan: the code is set apart, the rest is left alone.
    expect(formatPartial('+971501234567', 'EG').text).toBe(`+971${NBSP}501234567`)
    expect(formatPartial('+14155552671', 'EG').text).toBe('+14155552671')
    // No region, national digits: nothing is known, nothing is grouped.
    expect(formatPartial('0101234').text).toBe('0101234')
    expect(formatPartial('0501234', 'AE').text).toBe('0501234')
    expect(formatPartial('', 'EG')).toEqual({ text: '', caret: 0, digits: null, formatted: true })
  })

  test('PHN-33 a character that is not part of a number leaves the input untouched', () => {
    expect(formatPartial('010 12x4', 'EG', { caret: 5 })).toEqual({ text: '010 12x4', caret: 5, digits: null, formatted: false })
    expect(formatPartial('0101+234', 'EG').formatted).toBe(false)
    expect(formatPhonePartial('010/1234', 'EG').formatted).toBe(false)
  })

  test('PHN-34 the caret stays after the same typed character when separators appear, move or disappear', () => {
    // Typing the 4th digit creates a separator before it: caret goes after the digit.
    expect(formatPartial('0101', 'EG', { caret: 4 })).toMatchObject({ text: `010${NBSP}1`, caret: 5 })
    // Inserting in the middle of "010 2345" at offset 4 ("010 |2345" + "1").
    expect(formatPartial(`010${NBSP}12345`, 'EG', { caret: 5 })).toMatchObject({ text: `010${NBSP}12345`, caret: 5 })
    // Deleting the "1" of "+20 10 1234" at the calling code boundary re-groups; caret stays after "+20".
    expect(formatPartial(`+20${NBSP}0${NBSP}1234`, 'EG', { caret: 3 })).toMatchObject({ caret: 3 })
    // Backspace over a separator: the field holds "0101234" with the caret after the third digit.
    expect(formatPartial('0101234', 'EG', { caret: 3 })).toMatchObject({ text: `010${NBSP}1234`, caret: 3 })
    // Caret at the start stays at the start; a caret outside the text is clamped.
    expect(formatPartial('0101234', 'EG', { caret: 0 }).caret).toBe(0)
    expect(formatPartial('0101234', 'EG', { caret: 99 }).caret).toBe(8)
    expect(formatPartial('0101234', 'EG', { caret: -3 }).caret).toBe(0)
    // Pasted with a bidi mark and ASCII spaces.
    expect(formatPartial(`${RLM}010 1234 5678`, 'EG')).toMatchObject({ text: `010${NBSP}12345678`, caret: 12, digits: '01012345678' })
    expect(mapPhoneCaret('01012345678', 5, `010${NBSP}12345678`)).toBe(6)
    expect(mapPhoneCaret(`+20${NBSP}10${NBSP}12345678`, 4, '+201012345678')).toBe(3)
    expect(mapPhoneCaret('٠١٠١٢٣', 0, `٠١٠${NBSP}١٢٣`)).toBe(0)
  })

  test('PHN-35 typing any corpus example to the end gives exactly the formatPhone display', () => {
    for (const plan of plans) {
      for (const t of plan.types) {
        const e164 = `+${plan.callingCode}${t.example}`
        const national = parsePhone(e164).national as string
        expect(formatPartial(national, plan.region).text).toBe(formatPhone(e164, { style: 'national' }))
        expect(formatPartial(e164, plan.region).text).toBe(formatPhone(e164))
        expect(formatPartial(e164).text).toBe(formatPhone(e164))
      }
    }
  })
})

describe('properties', () => {
  test('PHN-36 seed 20261223, 2000 cases: a random valid number survives parse → format → parse in every style and digit system', () => {
    const r = rng(20261223)
    for (let i = 0; i < 2000; i++) {
      const plan = pick(r, plans)
      const { nsn, type } = randomNumber(r, plan)
      const e164 = `+${plan.callingCode}${nsn}`
      const first = parsePhone(e164)
      expect(first).toMatchObject({ status: 'valid', e164, region: plan.region, type })
      expect(e164).toMatch(/^\+[1-9][0-9]{6,14}$/)
      for (const style of ['international', 'national'] as const) {
        for (const numerals of ['latn', 'arab', 'arabext'] as const) {
          const shown = formatPhone(e164, { style, numerals, isolate: r() < 0.3 })
          expect(shown).not.toContain(' ')
          const again = parsePhone(shown, { region: plan.region })
          if (again.e164 !== e164 || again.type !== type) throw new Error(`${e164} → ${JSON.stringify(shown)} → ${again.e164}`)
          // Digits are unchanged by formatting: removing separators gives the dialling string.
          const dial = style === 'national' ? first.national : e164
          expect(toPhoneNumerals(dial as string, numerals)).toBe(shown.replace(/[\u00a0\u2066\u2069]/g, ''))
        }
      }
    }
  })

  test('PHN-37 seed 7, 1000 cases: cutting a valid number short is too-short (or a shorter valid number); one digit more is too-long (or a longer valid number)', () => {
    const r = rng(7)
    for (let i = 0; i < 1000; i++) {
      const plan = pick(r, plans)
      const { nsn } = randomNumber(r, plan)
      const cutAt = Math.floor(r() * nsn.length)
      const shorter = nsn.slice(0, cutAt)
      const shortResult = parsePhone(`+${plan.callingCode}${shorter}`)
      if (naiveType(plan, shorter) !== null) expect(shortResult.status).toBe('valid')
      else if (shortResult.error?.code !== 'too-short') throw new Error(`${plan.region} ${shorter} (from ${nsn}): ${shortResult.error?.code}`)
      const longer = nsn + String(Math.floor(r() * 10))
      const longResult = parsePhone(`+${plan.callingCode}${longer}`)
      if (naiveType(plan, longer) !== null) expect(longResult.status).toBe('valid')
      else if (longResult.error?.code !== 'too-long') throw new Error(`${plan.region} ${longer}: ${longResult.error?.code}`)
      // Validity itself agrees with the naive model on a random digit string.
      const any = randomDigits(r, 7 + Math.floor(r() * 5))
      expect(parsePhone(`+${plan.callingCode}${any}`).status === 'valid').toBe(naiveType(plan, any) !== null)
    }
  })

  test('PHN-38 seed 99, 2000 cases: as-you-type output keeps the typed characters, is stable, and the caret counts the same characters', () => {
    const r = rng(99)
    const alphabet = ['0', '1', '2', '5', '8', '9', '٠', '١', '٥', '۹', '۲', ' ', '-', NBSP, '(', ')', '.', RLM]
    const isTyped = (ch: string) => /[0-9\u0660-\u0669\u06f0-\u06f9+]/.test(ch)
    for (let i = 0; i < 2000; i++) {
      const region = pick(r, ['EG', 'SA', undefined, 'AE'] as const)
      const lead = pick(r, ['', '', '0', '+', '+20', '+966', '00', '0020', '+971', '05', '01'])
      const input = lead + Array.from({ length: Math.floor(r() * 14) }, () => pick(r, alphabet)).join('')
      const caret = Math.floor(r() * (input.length + 1))
      const out = formatPartial(input, region, { caret })
      expect(out.formatted).toBe(true)
      // Naive model: the typed characters are exactly the digits and plus of the input, in order.
      const typed = [...input].filter(isTyped).join('')
      expect(out.text.replace(/\u00a0/g, '')).toBe(typed)
      expect(out.text).not.toContain(' ')
      expect(out.text).not.toMatch(/^\u00a0|\u00a0$|\u00a0\u00a0/)
      // Naive caret: the number of typed characters before the caret is the same before and after.
      const before = [...input.slice(0, caret)].filter(isTyped).length
      expect([...out.text.slice(0, out.caret)].filter(isTyped).length).toBe(before)
      if (out.caret > 0) expect(isTyped(out.text[out.caret - 1] as string)).toBe(true)
      // Formatting what was formatted changes nothing.
      const again = formatPartial(out.text, region, { caret: out.caret })
      expect(again.text).toBe(out.text)
      expect(again.caret).toBe(out.caret)
      expect(mapPhoneCaret(input, caret, out.text)).toBe(out.caret)
      // The formatted text means the same to the parser as the raw input.
      expect(parsePhone(out.text, { region }).e164).toBe(parsePhone(input, { region }).e164)
    }
  })

  test('PHN-39 budget: 20000 parses and 20000 formats finish well inside 2 seconds', () => {
    const r = rng(3)
    const numbers = Array.from({ length: 2000 }, () => {
      const plan = pick(r, plans)
      return { plan, e164: `+${plan.callingCode}${randomNumber(r, plan).nsn}` }
    })
    const start = performance.now()
    let valid = 0
    for (let round = 0; round < 10; round++) {
      for (const { plan, e164 } of numbers) {
        if (parsePhone(e164, { region: plan.region }).status === 'valid') valid++
        formatPhone(e164, { style: 'national', numerals: 'arab' })
      }
    }
    expect(valid).toBe(20000)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
