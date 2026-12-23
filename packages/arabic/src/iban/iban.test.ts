/**
 * @hayzo/arabic/iban — unit suite (node). Test ids IBN-01 … IBN-25.
 */
import { describe, expect, test } from 'vitest'
// The README import, through the package subpath a consumer uses.
import { formatIban as formatIbanFromPackage, validateIban as validateIbanFromPackage } from '@hayzo/arabic/iban'
import { NBSP } from '../digits'
import { formatIban, formatIbanPartial, IBAN_COUNTRIES, IBAN_SUPPORTED_COUNTRIES, ibanCheckDigits, validateIban } from './index'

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

/** Naive model of ISO 7064 MOD 97-10: the whole rearranged IBAN as one big integer. */
function naiveMod97(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  return Number(BigInt([...rearranged].map((c) => (/[0-9]/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('')) % 97n)
}

const DIGITS = '0123456789'
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
/** A random well-formed IBAN of a table country, built from its class string and the naive check-digit rule. */
function randomIban(r: () => number, country: string): string {
  const spec = IBAN_COUNTRIES[country]
  if (!spec?.classes) throw new Error(`no structure for ${country}`)
  const bban = [...spec.classes.slice(4)].map((cls) => pick(r, [...(cls === 'n' ? DIGITS : cls === 'a' ? LETTERS : DIGITS + LETTERS)])).join('')
  const check = String(98 - naiveMod97(`${country}00${bban}`)).padStart(2, '0')
  return `${country}${check}${bban}`
}

const toArab = (s: string) => s.replace(/[0-9]/g, (d) => String.fromCodePoint(0x0660 + Number(d)))
const toArabExt = (s: string) => s.replace(/[0-9]/g, (d) => String.fromCodePoint(0x06f0 + Number(d)))
const LRM = '\u200e'
const RLM = '\u200f'
const EG_EXAMPLE = 'EG380019000500000000263180002'
const SA_EXAMPLE = 'SA0380000000608010167519'

describe('smallest usage', () => {
  test('IBN-01 the README snippet: one import, one call; valid means well-formed', () => {
    const iban = validateIbanFromPackage('SA03 8000 0000 6080 1016 7519')
    expect(iban.status).toBe('valid')
    expect(iban.iban).toBe('SA0380000000608010167519')
    expect(formatIbanFromPackage('sa0380000000608010167519')).toBe('\u2066SA03\u00a08000\u00a00000\u00a06080\u00a01016\u00a07519\u2069')
    expect(validateIbanFromPackage).toBe(validateIban)
    expect(formatIbanFromPackage).toBe(formatIban)

    expect(iban).toEqual({
      status: 'valid',
      iban: 'SA0380000000608010167519',
      country: 'SA',
      supported: true,
      confidence: 'verified',
      checksum: 'pass',
      bankCode: '80',
      branchCode: null,
      accountNumber: '000000608010167519',
      nationalCheckDigits: null,
      bidiControlsRemoved: 0,
      error: null,
    })
  })

  test('IBN-02 empty input is empty, not invalid', () => {
    expect(validateIban('')).toMatchObject({ status: 'empty', iban: null, error: null })
    expect(validateIban(` \u00a0${RLM} `)).toMatchObject({ status: 'empty', bidiControlsRemoved: 1 })
  })
})

describe('EG and SA (supported regions)', () => {
  test('IBN-03 the corpus example for EG is well-formed; bank, branch and account are read from the corpus segments', () => {
    expect(IBAN_COUNTRIES.EG?.example).toBe(EG_EXAMPLE)
    expect(validateIban(EG_EXAMPLE)).toMatchObject({
      status: 'valid',
      iban: EG_EXAMPLE,
      country: 'EG',
      supported: true,
      confidence: 'verified',
      checksum: 'pass',
      bankCode: '0019',
      branchCode: '0005',
      accountNumber: '00000000263180002',
      nationalCheckDigits: null,
    })
  })

  test('IBN-04 the corpus example for SA is well-formed; bank code and account are read, there is no branch segment', () => {
    expect(IBAN_COUNTRIES.SA?.example).toBe(SA_EXAMPLE)
    expect(validateIban(SA_EXAMPLE)).toMatchObject({ status: 'valid', country: 'SA', supported: true, bankCode: '80', branchCode: null, accountNumber: '000000608010167519' })
  })

  test('IBN-05 only EG and SA are marked supported, and both records are verified with complete segments', () => {
    expect(IBAN_SUPPORTED_COUNTRIES).toEqual(['EG', 'SA'])
    expect(Object.values(IBAN_COUNTRIES).filter((c) => c.supported).map((c) => c.country)).toEqual(['EG', 'SA'])
    expect(IBAN_COUNTRIES.EG).toMatchObject({ length: 29, confidence: 'verified', swiftRegistered: true, segmentsComplete: true })
    expect(IBAN_COUNTRIES.SA).toMatchObject({ length: 24, confidence: 'verified', swiftRegistered: true, segmentsComplete: true })
    expect(IBAN_COUNTRIES.EG?.classes).toBe('aa' + 'n'.repeat(27))
    expect(IBAN_COUNTRIES.SA?.classes).toBe('aannnn' + 'c'.repeat(18))
  })

  test('IBN-06 any case, spaces of any kind, Arabic-Indic and Extended digits give the same electronic format', () => {
    const forms = [
      'SA03 8000 0000 6080 1016 7519',
      'sa03 8000 0000 6080 1016 7519',
      'Sa0380000000608010167519',
      `SA03${NBSP}8000${NBSP}0000${NBSP}6080${NBSP}1016${NBSP}7519`,
      'SA03\u202f8000\u202f0000\u202f6080\u202f1016\u202f7519',
      '  SA03\t8000 0000  6080 1016 7519\n',
      toArab('SA03 8000 0000 6080 1016 7519'),
      toArabExt('SA03 8000 0000 6080 1016 7519'),
      'SA٠٣ 8000 ۰۰۰۰ 6080 ١٠١٦ 7519',
    ]
    for (const form of forms) expect(validateIban(form), form).toMatchObject({ status: 'valid', iban: SA_EXAMPLE, bidiControlsRemoved: 0 })
    expect(validateIban(toArab('EG38 0019 0005 0000 0000 2631 8000 2'))).toMatchObject({ status: 'valid', iban: EG_EXAMPLE })
    expect(validateIban(toArabExt(EG_EXAMPLE.toLowerCase()))).toMatchObject({ status: 'valid', iban: EG_EXAMPLE })
  })

  test('IBN-07 pasted values with RLM, LRM, ALM, embeddings and isolates: controls are removed and counted', () => {
    expect(validateIban(`${RLM}${SA_EXAMPLE}`)).toMatchObject({ status: 'valid', iban: SA_EXAMPLE, bidiControlsRemoved: 1 })
    expect(validateIban(`${LRM}SA03 8000 0000 6080 1016 7519${LRM}`)).toMatchObject({ status: 'valid', iban: SA_EXAMPLE, bidiControlsRemoved: 2 })
    expect(validateIban(`\u202aEG38 0019 0005 0000 0000 2631 8000 2\u202c`)).toMatchObject({ status: 'valid', iban: EG_EXAMPLE, bidiControlsRemoved: 2 })
    expect(validateIban(`\u061cSA03 8000${RLM} 0000 6080${LRM} 1016 7519`)).toMatchObject({ status: 'valid', iban: SA_EXAMPLE, bidiControlsRemoved: 3 })
    // The output of formatIban (isolated) is itself accepted.
    expect(validateIban(formatIban(EG_EXAMPLE))).toMatchObject({ status: 'valid', iban: EG_EXAMPLE, bidiControlsRemoved: 2 })
  })
})

describe('rejections say what is wrong', () => {
  test('IBN-08 wrong length: too-short and too-long with the expected and actual lengths', () => {
    const short = validateIban(SA_EXAMPLE.slice(0, -1))
    expect(short).toMatchObject({ status: 'invalid', iban: null, country: 'SA', supported: true })
    expect(short.error).toMatchObject({ code: 'too-short', expectedLength: 24, actualLength: 23 })
    expect(validateIban(EG_EXAMPLE + '0').error).toMatchObject({ code: 'too-long', expectedLength: 29, actualLength: 30 })
    expect(validateIban('SA').error).toMatchObject({ code: 'too-short', expectedLength: 24, actualLength: 2 })
    expect(validateIban('S').error).toMatchObject({ code: 'too-short', actualLength: 1 })
    expect(short.error?.fix.en).toBe('A SA IBAN has 24 characters; this one has 23.')
  })

  test('IBN-09 wrong character class: the position, the character and what was expected', () => {
    // SA: positions 5–6 (bank code) are digits.
    const letterInBank = validateIban('SA038A000000608010167519')
    expect(letterInBank.status).toBe('invalid')
    expect(letterInBank.error).toMatchObject({ code: 'invalid-structure', position: 5, char: 'A', expected: 'n' })
    // EG is digits throughout.
    expect(validateIban('EG38001900050000000026318000X').error).toMatchObject({ code: 'invalid-structure', position: 28, char: 'X', expected: 'n' })
    // Check digits are digits.
    expect(validateIban('SAX380000000608010167519').error).toMatchObject({ code: 'invalid-structure', position: 2, expected: 'n' })
    // BH: positions 5–8 are letters (bank code).
    expect(validateIban('BH67BM1G00001299123456').error).toMatchObject({ code: 'invalid-structure', position: 6, char: '1', expected: 'a' })
  })

  test('IBN-10 wrong check digits: invalid-checksum; 00, 01 and 99 are never accepted', () => {
    const wrong = validateIban('SA0480000000608010167519')
    expect(wrong).toMatchObject({ status: 'invalid', checksum: 'fail', country: 'SA' })
    expect(wrong.error?.code).toBe('invalid-checksum')
    // A BBAN whose correct check digits are 98 also satisfies the remainder test with 01; one with 02, with 99.
    const r = rng(1)
    let seen98 = 0
    let seen02 = 0
    for (let i = 0; i < 4000 && (seen98 === 0 || seen02 === 0); i++) {
      const iban = randomIban(r, 'EG')
      const check = iban.slice(2, 4)
      if (check !== '98' && check !== '02') continue
      const alias = `EG${check === '98' ? '01' : '99'}${iban.slice(4)}`
      expect(naiveMod97(alias)).toBe(1)
      expect(validateIban(alias)).toMatchObject({ status: 'invalid', checksum: 'fail', error: { code: 'invalid-checksum' } })
      expect(validateIban(iban).status).toBe('valid')
      if (check === '98') seen98++
      else seen02++
    }
    expect(seen98).toBeGreaterThan(0)
    expect(seen02).toBeGreaterThan(0)
    expect(validateIban(`EG00${EG_EXAMPLE.slice(4)}`).error?.code).toBe('invalid-checksum')
  })

  test('IBN-11 characters that are not letters or digits: invalid-character with the character', () => {
    expect(validateIban('SA03-8000-0000-6080-1016-7519').error).toMatchObject({ code: 'invalid-character', char: '-' })
    expect(validateIban('IBAN: SA0380000000608010167519').error).toMatchObject({ code: 'invalid-character', char: ':' })
    expect(validateIban('الآيبان SA0380000000608010167519').error).toMatchObject({ code: 'invalid-character', char: 'ا' })
    expect(validateIban('SA03 8000 0000 6080 1016 751٫').error).toMatchObject({ code: 'invalid-character', char: '٫' })
    expect(validateIban('SA03 8000 0000 6080 1016 751ـ').error).toMatchObject({ code: 'invalid-character', char: 'ـ' }) // tatweel
    expect(validateIban('ŞA0380000000608010167519').error).toMatchObject({ code: 'invalid-character', char: 'Ş' })
    expect(validateIban('SA03 8000 💳').error).toMatchObject({ code: 'invalid-character', char: '💳' })
  })

  test('IBN-12 a missing country code, or the word IBAN typed in front, is invalid-country with a fix', () => {
    expect(validateIban('0380000000608010167519').error?.code).toBe('invalid-country')
    expect(validateIban('S10380000000608010167519').error?.code).toBe('invalid-country')
    const labelled = validateIban('IBAN SA03 8000 0000 6080 1016 7519')
    expect(labelled).toMatchObject({ status: 'invalid', country: null })
    expect(labelled.error?.code).toBe('invalid-country')
    expect(labelled.error?.message.en).toBe('The word "IBAN" is not part of the number.')
    expect(labelled.error?.fix.ar).toContain('احذفها')
  })

  test('IBN-13 every error has a message and a fix in Arabic and English; LTR fragments in Arabic are isolated', () => {
    const inputs = ['SA03-8000', '0380', 'IBAN SA03', 'S', 'SA03', EG_EXAMPLE + '1', 'SA038A000000608010167519', 'SA0480000000608010167519', 'DE89370400440532013000', 'DZ3512341234123412341234']
    const codes = inputs.map((input) => {
      const error = validateIban(input).error
      expect(error, input).not.toBeNull()
      for (const part of [error?.message, error?.fix]) {
        expect(part?.ar, input).toMatch(/[\u0621-\u064a]/)
        expect(part?.en, input).toMatch(/^[\x20-\x7e]+$/)
        const ar = part?.ar ?? ''
        expect((ar.match(/[\u2066\u2068]/g) ?? []).length).toBe((ar.match(/\u2069/g) ?? []).length)
        // No Latin letters outside an isolate in the Arabic text.
        expect(ar.replace(/[\u2066\u2068][^\u2069]*\u2069/g, '')).not.toMatch(/[A-Za-z]/)
      }
      return error?.code
    })
    expect(codes).toEqual([
      'invalid-character', 'invalid-country', 'invalid-country', 'too-short', 'too-short', 'too-long', 'invalid-structure', 'invalid-checksum', 'unsupported-country', 'structure-unknown',
    ])
    // No message ever says the account exists or does not exist.
    for (const input of [...inputs, SA_EXAMPLE]) {
      const error = validateIban(input).error
      expect(`${error?.message.en} ${error?.fix.en}`).not.toMatch(/exist/i)
    }
  })
})

describe('other countries: labelled, never guessed', () => {
  const table = Object.values(IBAN_COUNTRIES)

  test('IBN-14 the table is the 21 corpus records: 15 verified, 6 needs-review, DZ without a structure, no SY', () => {
    expect(table).toHaveLength(21)
    expect(table.filter((c) => c.confidence === 'verified').map((c) => c.country)).toEqual(['AE', 'BH', 'EG', 'IQ', 'KW', 'LB', 'LY', 'MR', 'OM', 'PS', 'QA', 'SA', 'SD', 'SO', 'YE'])
    expect(table.filter((c) => c.confidence === 'needs-review').map((c) => c.country)).toEqual(['DJ', 'DZ', 'JO', 'KM', 'MA', 'TN'])
    expect(table.filter((c) => !c.swiftRegistered).map((c) => c.country)).toEqual(['DZ', 'KM', 'MA'])
    expect(IBAN_COUNTRIES.DZ).toMatchObject({ length: null, classes: null, example: null })
    expect(IBAN_COUNTRIES.DZ?.lengthClaims).toEqual([{ value: 24, confidence: 'needs-review' }, { value: 26, confidence: 'needs-review' }])
    expect(IBAN_COUNTRIES.SY).toBeUndefined()
    for (const c of table) if (c.classes !== null) expect(c.classes).toHaveLength(c.length as number)
  })

  const withExample = table.filter((c) => c.example !== null)
  test.each(withExample)('IBN-15 corpus example of $country is well-formed and carries the corpus confidence ($confidence)', (c) => {
    const checked = validateIban(c.example as string)
    expect(checked).toMatchObject({ status: 'valid', iban: c.example, country: c.country, confidence: c.confidence, supported: c.supported, checksum: 'pass' })
    expect(naiveMod97(c.example as string)).toBe(1)
    // Bank fields are handed out only from verified records.
    if (c.confidence === 'verified') expect(checked.bankCode).not.toBeNull()
    else expect([checked.bankCode, checked.branchCode, checked.accountNumber, checked.nationalCheckDigits]).toEqual([null, null, null, null])
  })

  test('IBN-16 18 countries have a registry example; needs-review countries validate structurally but give no bank fields', () => {
    expect(withExample).toHaveLength(18)
    const tn = validateIban('TN59 1000 6035 1835 9847 8831')
    expect(tn).toMatchObject({ status: 'valid', supported: false, confidence: 'needs-review', bankCode: null, accountNumber: null })
    // The unofficial examples the corpus keeps as claims for KM and MA pass the structural check; still needs-review.
    for (const country of ['KM', 'MA']) {
      for (const claim of IBAN_COUNTRIES[country]?.unofficialExamples ?? []) {
        expect(claim.confidence).toBe('needs-review')
        expect(validateIban(claim.value)).toMatchObject({ status: 'valid', supported: false, confidence: 'needs-review', bankCode: null })
      }
    }
    expect(validateIban('AE07 0331 2345 6789 0123 456')).toMatchObject({ status: 'valid', supported: false, confidence: 'verified', bankCode: '033' })
  })

  test('IBN-17 a country without a known structure (DZ) is unsupported: checksum reported, nothing else claimed', () => {
    for (const claim of IBAN_COUNTRIES.DZ?.unofficialExamples ?? []) {
      const checked = validateIban(claim.value)
      expect(checked).toMatchObject({ status: 'unsupported', iban: null, country: 'DZ', supported: false, confidence: 'needs-review', checksum: 'pass' })
      expect(checked.error?.code).toBe('structure-unknown')
    }
    expect(IBAN_COUNTRIES.DZ?.unofficialExamples).toHaveLength(2)
    expect(validateIban('DZ3612341234123412341234')).toMatchObject({ status: 'unsupported', checksum: 'fail' })
  })

  test('IBN-18 a country outside the table is unsupported whatever its checksum; it is never called valid or invalid', () => {
    const german = validateIban('DE89 3704 0044 0532 0130 00')
    expect(german).toMatchObject({ status: 'unsupported', iban: null, country: 'DE', supported: false, confidence: null, checksum: 'pass', bankCode: null })
    expect(german.error?.code).toBe('unsupported-country')
    expect(validateIban('DE88 3704 0044 0532 0130 00')).toMatchObject({ status: 'unsupported', checksum: 'fail' })
    expect(validateIban('SY12 3456')).toMatchObject({ status: 'unsupported', country: 'SY', confidence: null })
    expect(validateIban('ZZ')).toMatchObject({ status: 'unsupported', country: 'ZZ', checksum: null })
  })
})

describe('display', () => {
  test('IBN-19 formatIban: groups of four joined with U+00A0, upper-case ASCII, isolated LTR by default', () => {
    expect(formatIban(EG_EXAMPLE)).toBe(`\u2066EG38${NBSP}0019${NBSP}0005${NBSP}0000${NBSP}0000${NBSP}2631${NBSP}8000${NBSP}2\u2069`)
    expect(formatIban(EG_EXAMPLE, { isolate: false })).toBe(`EG38${NBSP}0019${NBSP}0005${NBSP}0000${NBSP}0000${NBSP}2631${NBSP}8000${NBSP}2`)
    expect(formatIban(toArab('sa03 8000 0000 6080 1016 7519'), { isolate: false })).toBe(`SA03${NBSP}8000${NBSP}0000${NBSP}6080${NBSP}1016${NBSP}7519`)
    expect(formatIban(`${RLM}SA03 8000`, { isolate: false })).toBe(`SA03${NBSP}8000`)
    for (const text of [formatIban(SA_EXAMPLE), formatIban(EG_EXAMPLE), formatIban('QA58DOHB00001234567890ABCDEFG')]) {
      expect(text).not.toContain(' ')
      expect(text.startsWith('\u2066') && text.endsWith('\u2069')).toBe(true)
      expect(text).not.toMatch(/\u00a0\u2069|\u2066\u00a0/)
    }
  })

  test('IBN-20 formatIban formats without judging, and leaves anything that is not letters and digits untouched', () => {
    expect(formatIban('')).toBe('')
    expect(formatIban('SA03')).toBe('\u2066SA03\u2069')
    expect(formatIban('SA0480000000608010167519', { isolate: false })).toBe(`SA04${NBSP}8000${NBSP}0000${NBSP}6080${NBSP}1016${NBSP}7519`) // wrong check digits, still displayed
    expect(formatIban('SA03-8000')).toBe('SA03-8000')
    expect(formatIban('حسابي')).toBe('حسابي')
  })

  test('IBN-21 formatIbanPartial: typing, pasting and the caret', () => {
    const typed = 'sa0380000'
    expect(Array.from({ length: typed.length }, (_, i) => formatIbanPartial(typed.slice(0, i + 1)).text.replace(/\u00a0/g, '_'))).toEqual([
      'S', 'SA', 'SA0', 'SA03', 'SA03_8', 'SA03_80', 'SA03_800', 'SA03_8000', 'SA03_8000_0',
    ])
    expect(formatIbanPartial('SA038', { caret: 5 })).toEqual({ text: `SA03${NBSP}8`, caret: 6, value: 'SA038', formatted: true })
    expect(formatIbanPartial('SA03', { caret: 4 })).toMatchObject({ text: 'SA03', caret: 4 })
    expect(formatIbanPartial(`SA03${NBSP}8000`, { caret: 2 }).caret).toBe(2)
    expect(formatIbanPartial(`SA03${NBSP}8000`, { caret: 5 }).caret).toBe(4)
    expect(formatIbanPartial(`${RLM}sa٠٣ ٨٠٠٠`)).toEqual({ text: `SA03${NBSP}8000`, caret: 9, value: 'SA038000', formatted: true })
    expect(formatIbanPartial('')).toEqual({ text: '', caret: 0, value: null, formatted: true })
    expect(formatIbanPartial('SA03-8', { caret: 3 })).toEqual({ text: 'SA03-8', caret: 3, value: null, formatted: false })
    // Letters outside ASCII are not folded into ASCII letters.
    expect(formatIbanPartial('ıban').formatted).toBe(false)
    expect(formatIbanPartial(SA_EXAMPLE).text).toBe(formatIban(SA_EXAMPLE, { isolate: false }))
  })
})

describe('properties', () => {
  test('IBN-22 seed 20261223, 2000 cases: a random well-formed EG or SA IBAN survives validate → format → validate, in any digit system', () => {
    const r = rng(20261223)
    for (let i = 0; i < 2000; i++) {
      const country = pick(r, IBAN_SUPPORTED_COUNTRIES)
      const iban = randomIban(r, country)
      const first = validateIban(iban)
      if (first.status !== 'valid' || first.iban !== iban) throw new Error(`${iban}: ${first.status} ${first.error?.code}`)
      // Agreement with the naive check-digit rule and with the exported helper.
      expect(ibanCheckDigits(country, iban.slice(4))).toBe(iban.slice(2, 4))
      const shown = formatIban(iban, { isolate: r() < 0.5 })
      expect(shown.replace(/[\u00a0\u2066\u2069]/g, '')).toBe(iban)
      const variant = pick(r, [shown, toArab(shown), toArabExt(shown), shown.toLowerCase(), `${RLM}${shown}${LRM}`, shown.replace(/\u00a0/g, ' ')])
      const again = validateIban(variant)
      if (again.iban !== iban) throw new Error(`${JSON.stringify(variant)}: ${again.status}`)
      // The parts concatenate back to the BBAN.
      expect(`${again.bankCode ?? ''}${again.branchCode ?? ''}${again.accountNumber ?? ''}`).toBe(iban.slice(4))
    }
  })

  test('IBN-23 seed 42, 3000 cases: changing any single digit to another digit, or any BBAN letter to another letter, is always rejected', () => {
    const r = rng(42)
    let letterCases = 0
    const countries = Object.values(IBAN_COUNTRIES).filter((c) => c.classes !== null).map((c) => c.country)
    for (let i = 0; i < 3000; i++) {
      // Two cases in three are EG or SA; the rest walk the other countries of the table.
      const country = r() < 0.67 ? pick(r, IBAN_SUPPORTED_COUNTRIES) : pick(r, countries)
      const iban = randomIban(r, country)
      expect(validateIban(iban).status).toBe('valid')
      const digitPositions = [...iban].map((ch, at) => (/[0-9]/.test(ch) ? at : -1)).filter((at) => at >= 0)
      const at = pick(r, digitPositions)
      const replacement = pick(r, [...DIGITS].filter((d) => d !== iban[at]))
      const corrupted = iban.slice(0, at) + replacement + iban.slice(at + 1)
      const checked = validateIban(corrupted)
      if (checked.status !== 'invalid') throw new Error(`${iban} → ${corrupted}: ${checked.status}`)
      expect(checked.iban).toBeNull()
      expect(naiveMod97(corrupted)).not.toBe(1)
      // Letters exist only in alphanumeric BBANs (SA and others); the country code itself is left alone.
      const letterPositions = [...iban].map((ch, p) => (p >= 4 && /[A-Z]/.test(ch) ? p : -1)).filter((p) => p >= 0)
      if (letterPositions.length > 0) {
        const p = pick(r, letterPositions)
        const other = pick(r, [...LETTERS].filter((l) => l !== iban[p]))
        const wrongLetter = iban.slice(0, p) + other + iban.slice(p + 1)
        if (validateIban(wrongLetter).status !== 'invalid') throw new Error(`${iban} → ${wrongLetter} accepted`)
        letterCases++
      }
    }
    expect(letterCases).toBeGreaterThan(500)
  })

  test('IBN-24 seed 43, 2000 cases: swapping two different neighbouring digits is always rejected; validity equals the naive model on random strings', () => {
    const r = rng(43)
    for (let i = 0; i < 2000; i++) {
      const country = pick(r, IBAN_SUPPORTED_COUNTRIES)
      const iban = randomIban(r, country)
      const pairs = [...iban].map((_, at) => at).filter((at) => at >= 2 && at + 1 < iban.length && /[0-9]/.test(iban[at] as string) && /[0-9]/.test(iban[at + 1] as string) && iban[at] !== iban[at + 1])
      if (pairs.length > 0) {
        const at = pick(r, pairs)
        const swapped = iban.slice(0, at) + iban[at + 1] + iban[at] + iban.slice(at + 2)
        if (validateIban(swapped).status !== 'invalid') throw new Error(`${iban} → ${swapped} accepted`)
      }
      // A random string of the right shape: valid exactly when the naive remainder is 1 and the check digits are 02–98.
      const spec = IBAN_COUNTRIES[country]
      const random = country + [...(spec?.classes ?? '').slice(2)].map((cls) => pick(r, [...(cls === 'n' ? DIGITS : DIGITS + LETTERS)])).join('')
      const check = Number(random.slice(2, 4))
      expect(validateIban(random).status === 'valid').toBe(naiveMod97(random) === 1 && check >= 2 && check <= 98)
    }
  })

  test('IBN-25 budget: 20000 validations and 20000 formats finish well inside 2 seconds', () => {
    const r = rng(9)
    const ibans = Array.from({ length: 2000 }, () => randomIban(r, pick(r, IBAN_SUPPORTED_COUNTRIES)))
    const start = performance.now()
    let valid = 0
    for (let round = 0; round < 10; round++) {
      for (const iban of ibans) {
        if (validateIban(iban).status === 'valid') valid++
        formatIban(iban)
      }
    }
    expect(valid).toBe(20000)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
