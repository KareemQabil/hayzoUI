/**
 * @hayzo/arabic/shaping — adversarial suite written by the independent reviewer (prefix SHP, numbers 25–33).
 * Inputs the first suite did not try: decomposed (NFD) spellings of the hamza letters, marks that are not
 * tashkeel, a mark with no letter, empty and broken input, mixed digit systems, and very long lines.
 * Runs under node; no DOM. Unit-verified only: no device was used.
 */
import { describe, expect, test } from 'vitest'
import { prepareForDumbDisplay, shapeArabic, toPresentationForms } from './index'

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
const pick = <T>(r: () => number, items: readonly T[]): T => items[Math.floor(r() * items.length)]!
/** Code points in hex, for readable expectations. */
const hex = (text: string) => Array.from(text, (ch) => ch.codePointAt(0)!.toString(16).toUpperCase()).join(' ')

const MADDAH = '\u0653'
const HAMZA_ABOVE = '\u0654'
const HAMZA_BELOW = '\u0655'
const FATHA = '\u064e'
const KASRA = '\u0650'

describe('decomposed spellings (NFD)', () => {
  test('SHP-25 a letter spelled with a combining hamza or maddah is the same letter: shaped as أ ؤ إ آ ئ, never stripped as tashkeel', () => {
    // أحمد typed as ا + U+0654: alef-hamza isolated, hah initial, meem medial, dal final.
    expect(hex(toPresentationForms(`ا${HAMZA_ABOVE}حمد`))).toBe('FE83 FEA3 FEE4 FEAA')
    expect(toPresentationForms(`ا${HAMZA_ABOVE}حمد`)).toBe(toPresentationForms('أحمد'))
    // Stripping tashkeel must not turn سأل into سال, or مؤمن into مومن.
    expect(hex(toPresentationForms(`سا${HAMZA_ABOVE}ل`, { tashkeel: 'strip' }))).toBe('FEB3 FE84 FEDD')
    expect(hex(toPresentationForms(`مو${HAMZA_ABOVE}من`, { tashkeel: 'strip' }))).toBe('FEE3 FE86 FEE3 FEE6')
    expect(hex(toPresentationForms(`ي${HAMZA_ABOVE}`, { tashkeel: 'strip' }))).toBe('FE89')
    expect(prepareForDumbDisplay(`سا${HAMZA_ABOVE}ل مو${HAMZA_ABOVE}من`)).toBe(prepareForDumbDisplay('سأل مؤمن'))
    // Lam-alef ligatures see the composed alef.
    expect(hex(toPresentationForms(`لا${HAMZA_ABOVE}`))).toBe('FEF7')
    expect(hex(toPresentationForms(`لا${HAMZA_BELOW}`))).toBe('FEF9')
    expect(hex(toPresentationForms(`لا${MADDAH}`))).toBe('FEF5')
    // Canonical order puts the vowel between the letter and its hamza: أَ is ا + fatha + U+0654 in NFD.
    expect('أَ'.normalize('NFD')).toBe(`ا${FATHA}${HAMZA_ABOVE}`)
    expect(hex(toPresentationForms(`ا${FATHA}${HAMZA_ABOVE}`))).toBe('FE83 64E')
    expect(hex(toPresentationForms(`ا${KASRA}${HAMZA_BELOW}`, { tashkeel: 'strip' }))).toBe('FE87')
    // The composed letter points at its base letter.
    expect(shapeArabic(`ا${HAMZA_ABOVE}ب`)).toEqual({ text: '\ufe83\ufe8f', sourceIndex: [0, 2], unshaped: [] })
  })

  test('SHP-26 a hamza mark that composes with nothing stays a mark: kept, or stripped on request, and a blocked composition is left alone', () => {
    // ب has no composition with U+0654.
    expect(hex(toPresentationForms(`ب${HAMZA_ABOVE}`))).toBe('FE8F 654')
    expect(hex(toPresentationForms(`ب${HAMZA_ABOVE}`, { tashkeel: 'strip' }))).toBe('FE8F')
    // U+0610 has the combining class of U+0654 and blocks it — exactly as in NFC.
    const blocked = `ا\u0610${HAMZA_ABOVE}`
    expect(blocked.normalize('NFC')).toBe(blocked)
    expect(hex(toPresentationForms(blocked))).toBe('FE8D 610 654')
    // Stripping the blocking mark does not unblock the composition: both marks go, the letter stays a plain alef.
    expect(hex(toPresentationForms(blocked, { tashkeel: 'strip' }))).toBe('FE8D')
    // A letter in between ends the chance: the mark belongs to the second letter.
    expect(hex(toPresentationForms(`اب${HAMZA_ABOVE}`))).toBe('FE8D FE8F 654')
    // Only one mark composes; a second one is an ordinary mark.
    expect(hex(toPresentationForms(`ا${HAMZA_ABOVE}${HAMZA_ABOVE}`))).toBe('FE83 654')
  })

  test('SHP-27 NFC and NFD spellings of the same text are shaped to the same letters (seed 20270201, 1000 cases)', () => {
    const r = rng(20270201)
    const alphabet = [...'ابلموي', ...'أإآؤئ', ...'ةىءه', ' ', 'a', '1', FATHA, KASRA, '\u0651', '\u0652', '\u0670', MADDAH, HAMZA_ABOVE, HAMZA_BELOW]
    let decomposed = 0
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(r() * 10); k > 0; k--) text += pick(r, alphabet)
      const nfc = text.normalize('NFC')
      const nfd = text.normalize('NFD')
      if (nfc !== nfd) decomposed++
      // Without tashkeel the two spellings give the same string, code point for code point.
      expect(hex(toPresentationForms(nfd, { tashkeel: 'strip' })), hex(text)).toBe(hex(toPresentationForms(nfc, { tashkeel: 'strip' })))
      expect(prepareForDumbDisplay(nfd, 'rtl'), hex(text)).toBe(prepareForDumbDisplay(nfc, 'rtl'))
      // With tashkeel kept, the marks may come in another order; the two results are still canonically the same text.
      const fold = (shaped: string) => shaped.normalize('NFKC')
      expect(hex(fold(toPresentationForms(nfd))), hex(text)).toBe(hex(fold(toPresentationForms(nfc))))
    }
    expect(decomposed).toBeGreaterThan(500)
  })
})

describe('marks and visual order', () => {
  test('SHP-28 every mark follows its letter in the output, tashkeel or not: Hebrew points and variation selectors too (L3)', () => {
    // שָׁלוֹם: shin + qamats + shin dot, lamed, vav + holam, final mem. Not tashkeel, so not stripped — and not left in front.
    const shalom = '\u05e9\u05b8\u05c1\u05dc\u05d5\u05b9\u05dd'
    expect(hex(prepareForDumbDisplay(shalom))).toBe('5DD 5D5 5B9 5DC 5E9 5B8 5C1')
    expect(prepareForDumbDisplay(shalom, 'auto', { tashkeel: 'keep' })).toBe(prepareForDumbDisplay(shalom))
    // A check mark with its variation selector at the end of an Arabic line.
    expect(hex(prepareForDumbDisplay('تم \u2714\ufe0f', 'rtl'))).toBe('2714 FE0F 20 FEE2 FE97')
    // Marks on a letter of a left-to-right run are already after it.
    expect(prepareForDumbDisplay('cafe\u0301', 'rtl')).toBe('cafe\u0301')
  })

  test('SHP-29 a mark with no letter before it stays on its own line: it is never moved across a line break', () => {
    // Logical: fatha, meem, line break, beh. The fatha has no base; visually it is the last character of line 1.
    expect(hex(prepareForDumbDisplay(`${FATHA}م\nب`, 'rtl', { tashkeel: 'keep' }))).toBe('FEE1 64E A FE8F')
    expect(hex(prepareForDumbDisplay(`${FATHA}\n${FATHA}`, 'rtl', { tashkeel: 'keep' }))).toBe('64E A 64E')
    expect(hex(prepareForDumbDisplay(`م${FATHA}\r\nب${KASRA}`, 'rtl', { tashkeel: 'keep' }))).toBe('FEE1 64E D A FE8F 650')
  })

  test('SHP-30 a mirrored character whose UTF-16 length changes (∝ → U+1DB10) does not shift the marks after it', () => {
    expect(hex(prepareForDumbDisplay(`م${FATHA} \u221d`, 'rtl', { tashkeel: 'keep' }))).toBe('1DB10 20 FEE1 64E')
    expect(hex(prepareForDumbDisplay(`\u221d م${FATHA}ب${KASRA}`, 'rtl', { tashkeel: 'keep' }))).toBe('FE90 650 FEE3 64E 20 1DB10')
  })

  test('SHP-31 lam-alef with something in between: tashkeel does not prevent the ligature; ZWNJ, ZWJ and tatweel do', () => {
    expect(hex(toPresentationForms(`ل${FATHA}ا`))).toBe('FEFB 64E')
    expect(shapeArabic(`ل${FATHA}ا`).sourceIndex).toEqual([0, 1])
    expect(hex(toPresentationForms('ل\u200cا'))).toBe('FEDD 200C FE8D')
    expect(hex(toPresentationForms('ل\u200dا'))).toBe('FEDF 200D FE8E')
    expect(hex(toPresentationForms('ل\u0640ا'))).toBe('FEDF 640 FE8E')
    expect(hex(toPresentationForms('لا', { lamAlef: false }))).toBe('FEDF FE8E')
    // Two lams: only the second takes the alef. An alef never joins the letter after it.
    expect(hex(toPresentationForms('للا'))).toBe('FEDF FEFC')
    expect(hex(toPresentationForms('لال'))).toBe('FEFB FEDD')
  })
})

describe('hostile input', () => {
  test('SHP-32 empty, whitespace-only and broken input: nothing is invented and nothing throws', () => {
    expect(shapeArabic('')).toEqual({ text: '', sourceIndex: [], unshaped: [] })
    expect(toPresentationForms('')).toBe('')
    for (const direction of ['ltr', 'rtl', 'auto'] as const) {
      expect(prepareForDumbDisplay('', direction)).toBe('')
      expect(prepareForDumbDisplay('   ', direction)).toBe('   ')
      expect(prepareForDumbDisplay('\n\n', direction)).toBe('\n\n')
      expect(prepareForDumbDisplay('\u200f\u200e\u2067\u2069', direction)).toBe('') // controls only
    }
    // A lone surrogate is not a letter: it separates the two meems, and is passed through.
    expect(hex(toPresentationForms('م\ud83dم'))).toBe('FEE1 D83D FEE1')
    // Characters outside the BMP keep both code units, and the map counts them.
    expect(shapeArabic('\u{1F600}م')).toEqual({ text: '\u{1F600}\ufee1', sourceIndex: [0, 1, 2], unshaped: [] })
    // Mixed digit systems on one Arabic line: every number keeps its own digit order, the words run right to left.
    expect(prepareForDumbDisplay('رقم ١٢٣ و 456 و ۷۸۹', 'rtl')).toBe('۷۸۹ \ufeed 456 \ufeed ١٢٣ \ufee2\ufed7\ufead')
    // A Latin line is the same in both directions when it has no neutral at its edges.
    expect(prepareForDumbDisplay('Total: 150', 'rtl')).toBe('Total: 150')
    expect(prepareForDumbDisplay('Total: 150', 'ltr')).toBe('Total: 150')
  })

  test('SHP-33 extreme length: a 340 000-unit line with tashkeel kept is prepared without overflowing the call stack', () => {
    const unit = 'مُحَمَّد abc 123 '
    const line = unit.repeat(20000)
    const prepared = prepareForDumbDisplay(line, 'rtl', { tashkeel: 'keep' })
    expect(prepared).toHaveLength(line.length)
    // The first word is at the right edge, each letter followed by its marks.
    expect(hex(prepared.slice(-8))).toBe('FEAA FEE4 64E 651 FEA4 64E FEE3 64F')
    expect(prepareForDumbDisplay(line, 'rtl')).toHaveLength(line.length - 4 * 20000)
  })
})
