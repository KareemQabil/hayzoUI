/**
 * Cross-check of the plan-driven parsePhone against the existing parsePhoneEG (../phone.ts, arabic.phone.eg.v1,
 * Egyptian mobiles only) on every corpus fixture with an Egyptian expectation: the 6 harvested cases (PH-F01 …
 * PH-F06, the same cases as src/knowledge/fixtures.ts) and the 27 authored ones (PI-001 … PI-027).
 *
 * Two readings are checked:
 *   - "the same contract": { region: 'EG', regions: ['EG'], types: ['mobile'] } — identical status, value and
 *     error code on all 33 fixtures;
 *   - "the full plan": { region: 'EG' } — identical wherever parsePhoneEG accepts, and identical rejections except
 *     the two fixtures whose number is real but outside the old contract (a Cairo landline, a Saudi mobile).
 */
import { describe, expect, test } from 'vitest'
import { normalizeDigits } from '../digits'
import { nationalPhoneEG, parsePhoneEG, formatPhoneEG } from '../phone.ts'
import { PHONE_FIXTURE_SETS, type PhoneFixtureCase } from './generated/phone-fixtures'
import { parsePhone, toPhoneNumerals } from './index'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SAME_CONTRACT = { region: 'EG', regions: ['EG'], types: ['mobile'] } as const
const egyptian: PhoneFixtureCase[] = PHONE_FIXTURE_SETS.flatMap((s) => s.cases).filter(
  (c) => c.region === 'EG' && (c.expected?.kind === 'valid' || c.expected?.kind === 'invalid'),
)

describe('parsePhone agrees with parsePhoneEG on the Egyptian fixtures', () => {
  test('PHN-40 the fixture sets are the ones the corpus has: 6 harvested (verified) and 34 authored (needs-review), 33 with an EG expectation', () => {
    expect(PHONE_FIXTURE_SETS.map((s) => [s.id, s.confidence, s.cases.length])).toEqual([
      ['phones-harvested', 'verified', 6],
      ['phone-inputs', 'needs-review', 34],
    ])
    expect(egyptian).toHaveLength(33)
    expect(egyptian.filter((c) => c.expected?.kind === 'valid')).toHaveLength(21)
    expect(egyptian.filter((c) => c.expected?.kind === 'invalid')).toHaveLength(12)
  })

  test.each(egyptian)('PHN-41 $id: parsePhoneEG still gives the corpus expectation', (c) => {
    const old = parsePhoneEG(c.text)
    if (c.expected?.kind === 'valid') expect(old).toMatchObject({ status: 'valid', e164: c.expected.e164, error: null })
    else expect(old).toMatchObject({ status: 'invalid', e164: null, error: { code: c.expected?.kind === 'invalid' ? c.expected.error : '' } })
  })

  test.each(egyptian)('PHN-42 $id: under the same contract (EG mobiles only) parsePhone equals parsePhoneEG', (c) => {
    const old = parsePhoneEG(c.text)
    const now = parsePhone(c.text, SAME_CONTRACT)
    expect(now.status).toBe(old.status)
    expect(now.e164).toBe(old.e164)
    expect(now.error?.code ?? null).toBe(old.error?.code ?? null)
    expect(now.error?.char).toBe(old.error?.char)
    if (old.status === 'valid') expect(now).toMatchObject({ region: 'EG', type: 'mobile', callingCode: '20' })
  })

  test('PHN-43 under the full EG plan parsePhone equals parsePhoneEG on 31 fixtures; the 2 differences are numbers outside the old contract', () => {
    const different: string[] = []
    for (const c of egyptian) {
      const old = parsePhoneEG(c.text)
      const now = parsePhone(c.text, { region: 'EG' })
      const same = now.status === old.status && now.e164 === old.e164 && (now.error?.code ?? null) === (old.error?.code ?? null) && now.error?.char === old.error?.char
      if (!same) different.push(c.id)
      // Whatever the old function accepts, the new one accepts with the same value.
      if (old.status === 'valid') expect(now).toMatchObject({ status: 'valid', e164: old.e164, region: 'EG', type: 'mobile' })
    }
    expect(different).toEqual(['PI-021', 'PI-022'])
    // PI-021 «02 2345 6789»: a Cairo landline. Old contract: too-short. Full plan: a valid fixed line.
    expect(parsePhone('02 2345 6789', { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+20223456789', type: 'fixedLine' })
    // PI-022 «+966501234567» in an Egyptian field. Old contract: invalid-prefix. Full plan: a valid Saudi mobile.
    expect(parsePhone('+966501234567', { region: 'EG' })).toMatchObject({ status: 'valid', e164: '+966501234567', region: 'SA', type: 'mobile' })
    // Under the same contract both are rejected with the old codes, and the error says what the number is.
    expect(parsePhone('02 2345 6789', SAME_CONTRACT).error).toMatchObject({ code: 'too-short', recognized: { region: 'EG', type: 'fixedLine' } })
    expect(parsePhone('+966501234567', SAME_CONTRACT).error).toMatchObject({ code: 'invalid-prefix', recognized: { region: 'SA', type: 'mobile' } })
  })

  test('PHN-44 seed 20260314, 2000 cases: every way parsePhoneEG reads a random Egyptian mobile, parsePhone reads the same', () => {
    const r = rng(20260314)
    const separators = ['', ' ', '-', '.', '\u00a0', '\u202f']
    for (let i = 0; i < 2000; i++) {
      const nsn = '1' + ['0', '1', '2', '5'][Math.floor(r() * 4)] + String(Math.floor(r() * 1e8)).padStart(8, '0')
      const e164 = `+20${nsn}`
      const sep = separators[Math.floor(r() * separators.length)] as string
      const marks = r() < 0.2 ? '\u200f' : r() < 0.2 ? '\u200e' : ''
      const forms = [
        `0${nsn}`,
        nsn,
        `20${nsn}`,
        `0020${nsn}`,
        e164,
        `+20${sep}${nsn.slice(0, 2)}${sep}${nsn.slice(2, 6)}${sep}${nsn.slice(6)}`,
        `0${nsn.slice(0, 2)}${sep}${nsn.slice(2, 6)}${sep}${nsn.slice(6)}`,
        formatPhoneEG(e164),
        nationalPhoneEG(e164),
      ]
      for (const form of forms) {
        for (const numerals of ['latn', 'arab', 'arabext'] as const) {
          const typed = marks + toPhoneNumerals(form, numerals)
          const old = parsePhoneEG(typed)
          expect(old.e164).toBe(e164)
          for (const options of [{ region: 'EG' } as const, SAME_CONTRACT]) {
            const now = parsePhone(typed, options)
            if (now.e164 !== old.e164 || now.status !== 'valid' || now.type !== 'mobile') throw new Error(`${JSON.stringify(typed)}: ${now.status} ${now.e164}`)
          }
        }
      }
    }
  })

  test('PHN-45 seed 5, 5000 cases: on random typed strings the two functions accept exactly the same inputs with the same value', () => {
    const r = rng(5)
    const alphabet = ['0', '1', '2', '5', '9', '٠', '١', '٢', '۵', ' ', '-', '(', ')', '.', '+', 'O', '/', '\u200f']
    let valid = 0
    for (let i = 0; i < 5000; i++) {
      // Half of the cases start from a valid mobile and are edited once, so both outcomes are well represented.
      let text: string
      if (r() < 0.5) {
        const nsn = '1' + ['0', '1', '2', '5'][Math.floor(r() * 4)] + String(Math.floor(r() * 1e8)).padStart(8, '0')
        const form = [`0${nsn}`, nsn, `20${nsn}`, `0020${nsn}`, `+20${nsn}`][Math.floor(r() * 5)] as string
        const at = Math.floor(r() * (form.length + 1))
        const edit = r()
        const extra = alphabet[Math.floor(r() * alphabet.length)] as string
        text = edit < 0.3 ? form : edit < 0.55 ? form.slice(0, at) + extra + form.slice(at) : edit < 0.8 ? form.slice(0, at) + form.slice(at + 1) : form.slice(0, at) + extra + form.slice(at + 1)
      } else {
        text = Array.from({ length: Math.floor(r() * 16) }, () => alphabet[Math.floor(r() * alphabet.length)]).join('')
      }
      const old = parsePhoneEG(text)
      const now = parsePhone(text, SAME_CONTRACT)
      if (old.status === 'valid') valid++
      const sameAnswer = (old.status === 'valid') === (now.status === 'valid') && old.e164 === now.e164 && (old.status === 'empty') === (now.status === 'empty')
      if (!sameAnswer) throw new Error(`${JSON.stringify(text)}: parsePhoneEG ${old.status} ${old.e164}, parsePhone ${now.status} ${now.e164}`)
      // Character errors are found by the same cleaning step and name the same character.
      expect(now.error?.code === 'invalid-character').toBe(old.error?.code === 'invalid-character')
      if (old.error?.code === 'invalid-character') expect(now.error?.char).toBe(old.error.char)
      // Sanity of the naive side: the old function never accepts anything that is not an 01[0125] mobile.
      if (old.e164) expect(normalizeDigits(old.e164).text).toMatch(/^\+201[0125]\d{8}$/)
    }
    expect(valid).toBeGreaterThan(500)
  })
})
