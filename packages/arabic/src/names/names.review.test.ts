// @hayzo/arabic/names — adversarial cases added in review: decoration around a name, presentation forms,
// letters whose upper case is two letters, noise. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { scanInvisibles } from '../security'
import { graphemeLength } from '../text'
import { detectNameScript, initials, normalizeNameForMatch, splitName } from './index'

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

const ZWNJ = '\u200c'

describe('names — review', () => {
  test('NAM-23 a part with nothing to read — an emoji, a dash, a list number, a bidi mark — is neither the first nor the last name', () => {
    expect(initials('🌹 سارة أحمد')).toBe(`س${ZWNJ}أ`)
    expect(initials('سارة أحمد ❤️')).toBe(`س${ZWNJ}أ`)
    expect(initials('- سامي الحلبي')).toBe(`س${ZWNJ}ح`)
    expect(initials('١. سامي الحلبي')).toBe(`س${ZWNJ}ح`)
    expect(initials('1. Sara Haddad')).toBe('SH')
    expect(initials('Sara Haddad 🌹')).toBe('SH')
    expect(initials('★ Sara ★ Haddad ★')).toBe('SH')
    expect(initials('\u200f سامي الحلبي \u200f')).toBe(`س${ZWNJ}ح`)
    // Decoration next to a particle does not hide the name behind it.
    expect(initials('خالد بن 🌹 ماجد')).toBe(`خ${ZWNJ}م`)
    expect(initials('شركة 🌟 النور', { kind: 'business' })).toBe('ن')
    expect(initials('★ ★ LLC', { kind: 'business' })).toBe('L')
    // splitName still reports every token: the parts are the words as written.
    expect(splitName('🌹 سارة أحمد').parts.map((p) => p.text)).toEqual(['🌹', 'سارة', 'أحمد'])
  })

  test('NAM-24 presentation forms give the letter, not a glyph with its join drawn in: «ﺳﺎﻣﻲ» is «س», a lam-alef ligature is «ل», and the article is still skipped', () => {
    // U+FEB3 is SEEN INITIAL FORM: shown alone it carries a dangling connector.
    expect(initials('\ufeb3\ufe8e\ufee3\ufef2')).toBe('س')
    expect(initials('\ufefb\ufee3\ufef4\ufe94 \ufeb3\ufe8e\ufee3\ufef2')).toBe(`ل${ZWNJ}س`)
    expect(initials('\ufe8d\ufedf\ufecc\ufe98\ufef4\ufe92\ufef2')).toBe('ع')
    for (const name of ['\ufeb3\ufe8e\ufee3\ufef2 \ufe8d\ufedf\ufea4\ufee0\ufe92\ufef2', '\ufefb\ufee3\ufef4\ufe94']) {
      expect(/[\ufb50-\ufdff\ufe70-\ufefc]/u.test(initials(name)), name).toBe(false)
    }
    // The stored name is not rewritten: parts are still slices of it.
    const name = '\ufeb3\ufe8e\ufee3\ufef2'
    expect(splitName(name).parts[0]?.text).toBe(name)
  })

  test('NAM-25 an initial is one letter even when upper-casing would make two: «ß» stays «ß», a dz digraph becomes its capital', () => {
    expect(initials('ßen')).toBe('ß')
    expect(initials('ǆon')).toBe('Ǆ')
    expect(graphemeLength(initials('ßen ßen'))).toBe(2)
    expect(initials('éric zola')).toBe('ÉZ')
    expect(initials('e\u0301ric zola').normalize('NFC')).toBe('ÉZ')
  })

  test('NAM-26 property (seed 77, 3000 noisy names from words, particles, titles, emoji, brackets and marks): never a throw; at most two letters; only letters; never empty while a readable word stands outside the brackets; the ZWNJ we add is legitimate; parts are trimmed slices in order', () => {
    const rand = mulberry32(77)
    const tokens = ['عبد', 'الله', 'أبو', 'بكر', 'بن', 'آل', 'محمد', 'الدين', 'نور', 'د.', 'م/', 'Dr.', 'Sara', 'al', 'El-Din', '(', ')', '(x)', '😀', '-', '١', '\u200f', 'ال', 'السيد/', 'شركة', 'LLC', '\ufefb\ufee3\ufef2', 'İ', 'ß', ' ', 'سَامِي', 'ـ']
    for (let n = 0; n < 3000; n++) {
      let name = ''
      for (let k = 0, len = Math.floor(rand() * 7); k < len; k++) name += (tokens[Math.floor(rand() * tokens.length)] as string) + (rand() < 0.8 ? ' ' : '')
      const where = JSON.stringify(name)
      const split = splitName(name)
      let last = -1
      for (const part of [...split.honorifics, ...split.parts]) {
        expect(name.slice(part.start, part.end), where).toBe(part.text)
        expect(part.text !== '' && part.text.trim() === part.text && part.start >= last, where).toBe(true)
        last = part.end
      }
      expect(split.first, where).toBe(split.parts[0]?.text ?? null)
      const outside = name.replace(/\([^()]*\)/gu, '').replace(/\u0640/gu, '')
      for (const kind of ['person', 'business'] as const) {
        const result = initials(name, { kind })
        expect(graphemeLength(result.replaceAll(ZWNJ, '')), `${kind} ${where} → ${result}`).toBeLessThanOrEqual(2)
        expect(/^[\p{L}\p{M}\u200c]*$/u.test(result), `${kind} ${where} → ${result}`).toBe(true)
        if (/\p{L}/u.test(outside)) expect(result, `${kind} ${where}`).not.toBe('')
        for (const invisible of scanInvisibles(result)) expect(invisible.verdict, `${kind} ${where} → ${result}`).toBe('legitimate')
        // The key is a fixed point: normalising a key gives the key.
        const key = normalizeNameForMatch(name, { kind })
        expect(normalizeNameForMatch(key), `${kind} ${where}`).toBe(key)
      }
    }
  })

  test('NAM-27 empty, whitespace-only and letterless input: no parts, null first and last, empty initials and key, script none', () => {
    for (const name of ['', ' ', '\t\n', '\u00a0', '\u200f', '\u200c', '١٢٣', '—', '😀', '\u064e\u0651', 'ـ', '()', '( )']) {
      const split = splitName(name)
      expect([split.first, split.last, split.honorifics.length, split.aliases.length], JSON.stringify(name)).toEqual([split.parts[0]?.text ?? null, null, 0, 0])
      expect(initials(name), JSON.stringify(name)).toBe('')
      expect(initials(name, { kind: 'business' }), JSON.stringify(name)).toBe('')
      expect(detectNameScript(name), JSON.stringify(name)).toBe('none')
    }
    for (const name of ['', ' ', '\t\n', '\u00a0', '\u200f', '\u200c', '—', '\u064e\u0651', 'ـ']) expect(normalizeNameForMatch(name), JSON.stringify(name)).toBe('')
    expect(splitName('').parts).toEqual([])
    expect(splitName('   ').first).toBeNull()
  })

  test('NAM-28 digits of the three systems, tashkeel, tatweel and bidi marks around a name change neither its key nor its initials', () => {
    const plain = 'سامي الحلبي 2'
    const key = normalizeNameForMatch(plain)
    for (const variant of ['سَامِي الحَلَبِيّ ٢', 'ســامي الحلبـي ۲', '\u200fسامي\u200f الحلبي\u200e 2', '\u202bسامي الحلبي\u202c ٢', 'سامي  الحلبي\u00a02']) {
      expect(normalizeNameForMatch(variant), JSON.stringify(variant)).toBe(key)
      expect(initials(variant), JSON.stringify(variant)).toBe(`س${ZWNJ}ح`)
    }
  })
})
