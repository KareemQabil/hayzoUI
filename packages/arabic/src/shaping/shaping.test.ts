/**
 * @hayzo/arabic/shaping — unit suite (prefix SHP). Runs under node; no DOM.
 * Code points are written out so that the expectations do not depend on how an editor renders them.
 */
import { describe, expect, test } from 'vitest'
import { BidiError } from '../bidi'
import { UNICODE_VERSION, prepareForDumbDisplay, shapeArabic, toPresentationForms } from './index'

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
/** "FEE3 FEA4" for a string. */
const hex = (text: string) => [...text].map((ch) => ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ')
const shaped = (text: string, options?: Parameters<typeof toPresentationForms>[1]) => hex(toPresentationForms(text, options))

describe('smallest usage', () => {
  test('SHP-01 the README snippet: one call gives the line a device without Arabic support must print', () => {
    // فاتورة رقم 123 → left to right: 123, space, رقم reversed and shaped, space, فاتورة reversed and shaped.
    expect(hex(prepareForDumbDisplay('فاتورة رقم 123'))).toBe('0031 0032 0033 0020 FEE2 FED7 FEAD 0020 FE93 FEAD FEEE FE97 FE8E FED3')
  })
})

describe('toPresentationForms', () => {
  test('SHP-02 محمد: initial, medial, medial, final', () => {
    expect(shaped('محمد')).toBe('FEE3 FEA4 FEE4 FEAA')
  })

  test('SHP-03 الله is shaped letter by letter; the special ligature U+FDF2 is not produced (documented limit)', () => {
    // alef isolated, lam initial, lam medial, heh final.
    expect(shaped('الله')).toBe('FE8D FEDF FEE0 FEEA')
    expect(toPresentationForms('الله')).not.toContain('\ufdf2')
    // An already encoded ligature passes through.
    expect(shaped('\ufdf2')).toBe('FDF2')
  })

  test('SHP-04 لا: lam + alef become the mandatory ligature, isolated or final, for all four alefs', () => {
    expect(shaped('لا')).toBe('FEFB')
    expect(shaped('لأ')).toBe('FEF7')
    expect(shaped('لإ')).toBe('FEF9')
    expect(shaped('لآ')).toBe('FEF5')
    expect(shaped('بلا')).toBe('FE91 FEFC') // beh initial + ligature final
    expect(shaped('سلام')).toBe('FEB3 FEFC FEE1') // the letter after the ligature starts again: meem isolated
    expect(shaped('الآن')).toBe('FE8D FEF5 FEE5')
    expect(shaped('الإجمالي')).toBe('FE8D FEF9 FE9F FEE4 FE8E FEDF FEF2')
    // Only alef, alef-hamza and alef-madda ligate: lam + alef wasla is two letters.
    expect(shaped('لٱ')).toBe('FEDF FB51')
    // Without the ligature: lam initial + alef final.
    expect(shaped('لا', { lamAlef: false })).toBe('FEDF FE8E')
    expect(shaped('بلا', { lamAlef: false })).toBe('FE91 FEE0 FE8E')
  })

  test('SHP-05 مصر and فاتورة: right-joining letters (ا د ذ ر ز و ة) end a joined group', () => {
    expect(shaped('مصر')).toBe('FEE3 FEBC FEAE')
    expect(shaped('فاتورة')).toBe('FED3 FE8E FE97 FEEE FEAD FE93')
    expect(shaped('دار')).toBe('FEA9 FE8D FEAD') // nothing joins: three isolated forms
    expect(shaped('وزارة')).toBe('FEED FEAF FE8D FEAD FE93')
    expect(shaped('ب')).toBe('FE8F')
    expect(shaped('بب')).toBe('FE91 FE90')
    expect(shaped('ببب')).toBe('FE91 FE92 FE90')
  })

  test('SHP-06 hamza forms: ء never joins, ئ joins on both sides, أ ؤ إ only to the right', () => {
    expect(shaped('ماء')).toBe('FEE3 FE8E FE80')
    expect(shaped('شيء')).toBe('FEB7 FEF2 FE80')
    expect(shaped('سئل')).toBe('FEB3 FE8C FEDE')
    expect(shaped('سأل')).toBe('FEB3 FE84 FEDD')
    expect(shaped('مؤمن')).toBe('FEE3 FE86 FEE3 FEE6')
    expect(shaped('إن')).toBe('FE87 FEE5')
    // ة and ى: final or isolated.
    expect(shaped('مدرسة')).toBe('FEE3 FEAA FEAD FEB3 FE94')
    expect(shaped('على')).toBe('FECB FEE0 FEF0')
  })

  test('SHP-07 tashkeel never breaks joining; it is passed through after its letter, or stripped on request', () => {
    expect(shaped('مُحَمَّد')).toBe('FEE3 064F FEA4 064E FEE4 064E 0651 FEAA')
    expect(shaped('مُحَمَّد', { tashkeel: 'keep' })).toBe('FEE3 064F FEA4 064E FEE4 064E 0651 FEAA')
    expect(shaped('مُحَمَّد', { tashkeel: 'strip' })).toBe('FEE3 FEA4 FEE4 FEAA')
    // A mark between lam and alef does not stop the ligature; it follows it.
    expect(shaped('لَا')).toBe('FEFB 064E')
    expect(shaped('لَا', { tashkeel: 'strip' })).toBe('FEFB')
    // Superscript alef (U+0670) and Quranic marks are tashkeel too.
    expect(shaped('هٰذا', { tashkeel: 'strip' })).toBe('FEEB FEAC FE8D')
    // Marks on Latin letters are not Arabic tashkeel and stay.
    expect(toPresentationForms('e\u0301', { tashkeel: 'strip' })).toBe('e\u0301')
  })

  test('SHP-08 tatweel and ZWJ cause joining, ZWNJ prevents it', () => {
    expect(shaped('ـب')).toBe('0640 FE90')
    expect(shaped('بـ')).toBe('FE91 0640')
    expect(shaped('بـب')).toBe('FE91 0640 FE90')
    expect(shaped('ب\u200d')).toBe('FE91 200D')
    expect(shaped('ب\u200cب')).toBe('FE8F 200C FE8F')
    expect(shaped('می\u200cخواهم').split(' ').slice(0, 3)).toEqual(['FEE3', 'FBFD', '200C']) // Persian: yeh is final before ZWNJ
  })

  test('SHP-09 Latin letters, digits of all three systems, punctuation and spaces are untouched and separate words', () => {
    expect(shaped('بيت Bيت')).toBe('FE91 FEF4 FE96 0020 0042 FEF3 FE96')
    expect(shaped('ب1ب')).toBe('FE8F 0031 FE8F')
    expect(toPresentationForms('Total: 150 EGP')).toBe('Total: 150 EGP')
    expect(toPresentationForms('٠١٢٣٤٥٦٧٨٩ ۰۱۲۳ 0123')).toBe('٠١٢٣٤٥٦٧٨٩ ۰۱۲۳ 0123')
    expect(shaped('مصر، 2026')).toBe('FEE3 FEBC FEAE 060C 0020 0032 0030 0032 0036')
    expect(toPresentationForms('')).toBe('')
  })

  test("SHP-10 forms: letters outside Forms-B (ڤ پ چ گ) use Forms-A by default; with forms 'B' they stay unjoined and are reported", () => {
    expect(shaped('ڤودافون')).toBe('FB6C FEEE FEA9 FE8D FED3 FEEE FEE5')
    expect(shaped('ڤودافون', { forms: 'B' })).toBe('06A4 FEED FEA9 FE8D FED3 FEEE FEE5')
    expect(shapeArabic('ڤودافون').unshaped).toEqual([])
    expect(shapeArabic('ڤودافون', { forms: 'B' }).unshaped).toEqual([{ index: 0, char: 'ڤ' }])
    expect(shaped('چگپ')).toBe('FB7C FB95 FB57')
    // Arabic-language text needs Forms-B only: same result either way, nothing reported.
    for (const word of ['محمد', 'على', 'فاتورة', 'الإجمالي', 'مدرسة']) {
      expect(toPresentationForms(word, { forms: 'B' })).toBe(toPresentationForms(word))
      expect(shapeArabic(word, { forms: 'B' }).unshaped).toEqual([])
    }
    // Alef maksura followed by a letter needs an initial/medial form that only Forms-A has.
    expect(shaped('ىب')).toBe('FBE8 FE90')
    expect(shaped('ىب', { forms: 'B' })).toBe('FEEF FE8F')
    expect(shapeArabic('ىب', { forms: 'B' }).unshaped).toEqual([{ index: 0, char: 'ى' }])
  })

  test('SHP-11 shapeArabic maps every output code unit back to its source; a ligature points at its lam', () => {
    const result = shapeArabic('سلام a')
    expect(hex(result.text)).toBe('FEB3 FEFC FEE1 0020 0061')
    expect(result.sourceIndex).toEqual([0, 1, 3, 4, 5])
    expect(shapeArabic('مُد', { tashkeel: 'strip' }).sourceIndex).toEqual([0, 2])
    expect(shapeArabic('a\u{1F600}ب').sourceIndex).toEqual([0, 1, 2, 3])
  })

  test('SHP-12 text that is already in presentation forms passes through: shaping twice is shaping once', () => {
    for (const text of ['محمد', 'الله', 'لا إله إلا الله', 'فاتورة رقم ١٢٣', 'مُحَمَّد', 'ڤودافون Vodafone']) {
      const once = toPresentationForms(text)
      expect(toPresentationForms(once)).toBe(once)
    }
  })

  test('SHP-13 the generated table is Unicode 18.0.0', () => {
    expect(UNICODE_VERSION).toBe('18.0.0')
  })
})

describe('prepareForDumbDisplay', () => {
  test('SHP-14 a receipt line mixed with Latin and digits: Arabic reversed and shaped, Latin and numbers left to right', () => {
    // الإجمالي: 150 EGP → EGP 150 :يلامجإلا (left to right)
    expect(hex(prepareForDumbDisplay('الإجمالي: 150 EGP'))).toBe('0045 0047 0050 0020 0031 0035 0030 0020 003A FEF2 FEDF FE8E FEE4 FE9F FEF9 FE8D')
    // مصر alone: reh final, sad medial, meem initial.
    expect(hex(prepareForDumbDisplay('مصر'))).toBe('FEAE FEBC FEE3')
    expect(hex(prepareForDumbDisplay('لا'))).toBe('FEFB')
    expect(hex(prepareForDumbDisplay('الله'))).toBe('FEEA FEE0 FEDF FE8D')
    // Pure Latin is untouched.
    expect(prepareForDumbDisplay('Total: 150 EGP')).toBe('Total: 150 EGP')
    expect(prepareForDumbDisplay('')).toBe('')
  })

  test('SHP-15 brackets are mirrored, and Arabic-Indic and Extended digits keep their order', () => {
    expect(hex(prepareForDumbDisplay('كتاب (جديد) 12.5'))).toBe('0031 0032 002E 0035 0020 0028 FEAA FEF3 FEAA FE9F 0029 0020 FE8F FE8E FE98 FEDB')
    expect(hex(prepareForDumbDisplay('رقم ١٢٣'))).toBe('0661 0662 0663 0020 FEE2 FED7 FEAD')
    expect(hex(prepareForDumbDisplay('رقم ۱۲۳'))).toBe('06F1 06F2 06F3 0020 FEE2 FED7 FEAD')
  })

  test('SHP-16 direction: auto follows the first strong character; rtl keeps a line that starts with Latin or digits right to left', () => {
    // «3 قطع»: under auto the digit does not decide, the Arabic word does → RTL line, number on the right.
    expect(hex(prepareForDumbDisplay('3 قطع'))).toBe('FECA FEC4 FED7 0020 0033')
    // «USB كابل»: auto → LTR line (Latin first); rtl → the Arabic reading order.
    expect(hex(prepareForDumbDisplay('USB كابل'))).toBe('0055 0053 0042 0020 FEDE FE91 FE8E FEDB')
    expect(hex(prepareForDumbDisplay('USB كابل', 'rtl'))).toBe('FEDE FE91 FE8E FEDB 0020 0055 0053 0042')
    expect(prepareForDumbDisplay('Total: 150.', 'rtl')).toBe('.Total: 150')
    expect(prepareForDumbDisplay('abc', 'ltr')).toBe('abc')
  })

  test('SHP-17 tashkeel is stripped by default; with keep each mark is emitted after its letter (L3)', () => {
    expect(hex(prepareForDumbDisplay('مُحَمَّد'))).toBe('FEAA FEE4 FEA4 FEE3')
    // Left to right: dal; meem + fatha + shadda; hah + fatha; meem + damma.
    expect(hex(prepareForDumbDisplay('مُحَمَّد', 'auto', { tashkeel: 'keep' }))).toBe('FEAA FEE4 064E 0651 FEA4 064E FEE3 064F')
    expect(hex(prepareForDumbDisplay('لَا', 'auto', { tashkeel: 'keep' }))).toBe('FEFB 064E')
    // A mark on a Latin letter in the same line keeps its place.
    expect(prepareForDumbDisplay('e\u0301 مد', 'ltr', { tashkeel: 'keep' })).toBe(`e\u0301 ${String.fromCodePoint(0xfeaa, 0xfee3)}`)
  })

  test('SHP-18 invisible controls and joiners are dropped, and each line is prepared on its own', () => {
    // FSI … PDI and LRM are dropped. (The isolate hides its Arabic from "auto"; the LRM makes the line LTR.)
    expect(hex(prepareForDumbDisplay('\u2068مصر\u2069 \u200eok'))).toBe('FEAE FEBC FEE3 0020 006F 006B')
    expect(hex(prepareForDumbDisplay('\u2068مصر\u2069 \u200eok', 'rtl'))).toBe('006F 006B 0020 FEAE FEBC FEE3')
    expect(hex(prepareForDumbDisplay('ب\u200cب'))).toBe('FE8F FE8F')
    expect(hex(prepareForDumbDisplay('ب\u200d'))).toBe('FE91')
    expect(prepareForDumbDisplay('مصر\nTotal\nمصر 5').split('\n').map(hex)).toEqual(['FEAE FEBC FEE3', '0054 006F 0074 0061 006C', '0035 0020 FEAE FEBC FEE3'])
  })

  test('SHP-19 an invalid direction is a BidiError with a code and a fix', () => {
    expect(() => prepareForDumbDisplay('مصر', 'right' as never)).toThrow(BidiError)
    expect(() => prepareForDumbDisplay('مصر', 'right' as never)).toThrowError(/bidi\/invalid-direction.*'rtl'/)
  })
})

// ---------------------------------------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------------------------------------

/** Dual-joining letters with their four Forms-B code points [isolated, final, initial, medial], written by hand. */
const DUAL: Array<[string, number, number, number, number]> = [
  ['ب', 0xfe8f, 0xfe90, 0xfe91, 0xfe92],
  ['ت', 0xfe95, 0xfe96, 0xfe97, 0xfe98],
  ['س', 0xfeb1, 0xfeb2, 0xfeb3, 0xfeb4],
  ['ع', 0xfec9, 0xfeca, 0xfecb, 0xfecc],
  ['ك', 0xfed9, 0xfeda, 0xfedb, 0xfedc],
  ['م', 0xfee1, 0xfee2, 0xfee3, 0xfee4],
  ['ن', 0xfee5, 0xfee6, 0xfee7, 0xfee8],
  ['ه', 0xfee9, 0xfeea, 0xfeeb, 0xfeec],
  ['ي', 0xfef1, 0xfef2, 0xfef3, 0xfef4],
]
/** Right-joining letters [isolated, final]. */
const RIGHT: Array<[string, number, number]> = [
  ['ا', 0xfe8d, 0xfe8e],
  ['د', 0xfea9, 0xfeaa],
  ['ر', 0xfead, 0xfeae],
  ['و', 0xfeed, 0xfeee],
  ['ة', 0xfe93, 0xfe94],
]

describe('properties', () => {
  test('SHP-20 words of dual- and right-joining letters match a naive model of the joining rules (seed 20261223, 1000 cases)', () => {
    // Naive model: a letter joins the one before it when that one is dual-joining; it joins the one after it
    // when it is itself dual-joining and another letter follows in the word. No lam, so no ligature.
    const r = rng(20261223)
    const letters = [...DUAL.map((d) => d[0]), ...RIGHT.map((d) => d[0])]
    const isDual = (ch: string | undefined) => ch !== undefined && DUAL.some((d) => d[0] === ch)
    for (let n = 0; n < 1000; n++) {
      const words: string[] = []
      for (let w = 1 + Math.floor(r() * 3); w > 0; w--) {
        let word = ''
        for (let k = 1 + Math.floor(r() * 7); k > 0; k--) word += pick(r, letters)
        words.push(word)
      }
      const expected: number[] = []
      for (const [w, word] of words.entries()) {
        if (w > 0) expected.push(0x20)
        const chars = [...word]
        for (const [i, ch] of chars.entries()) {
          const before = i > 0 && isDual(chars[i - 1])
          const after = isDual(ch) && i + 1 < chars.length
          const dual = DUAL.find((d) => d[0] === ch)
          if (dual) expected.push(before ? (after ? dual[4] : dual[2]) : after ? dual[3] : dual[1])
          else {
            const right = RIGHT.find((d) => d[0] === ch)!
            expected.push(before ? right[2] : right[1])
          }
        }
      }
      const text = words.join(' ')
      expect(toPresentationForms(text), text).toBe(String.fromCodePoint(...expected))
      // Tashkeel sprinkled after letters does not change any form.
      let marked = ''
      for (const ch of text) marked += ch + (ch !== ' ' && r() < 0.4 ? pick(r, ['\u064e', '\u064f', '\u0650', '\u0651', '\u0652', '\u064b']) : '')
      expect(toPresentationForms(marked, { tashkeel: 'strip' }), marked).toBe(String.fromCodePoint(...expected))
      expect(toPresentationForms(marked).replace(/[\u064b-\u0652]/g, ''), marked).toBe(String.fromCodePoint(...expected))
    }
  })

  test('SHP-21 compatibility normalisation (NFKC) of the shaped text gives back the original letters (seed 20261224, 1000 cases)', () => {
    // An oracle that does not share code with the module: the platform's Unicode normalisation.
    const r = rng(20261224)
    const alphabet = [...'ابتثجحخدذرزسشصضطظعغفقكلمنهويءآأؤإئىة', ...'لالا', ...'  ', ...'abc', ...'123', ...'٤٥٦', ...'۷۸', ...'.,-()', 'ـ']
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(r() * 30); k > 0; k--) text += pick(r, alphabet)
      const result = shapeArabic(text)
      expect(result.text.normalize('NFKC'), text).toBe(text.normalize('NFKC'))
      expect(result.text.length).toBeLessThanOrEqual(text.length)
      expect(result.sourceIndex).toHaveLength(result.text.length)
      expect(result.unshaped).toEqual([])
      // Idempotent.
      expect(toPresentationForms(result.text)).toBe(result.text)
      // No Arabic base letter that has presentation forms is left over.
      expect(/[\u0621-\u063a\u0641-\u064a]/.test(result.text), text).toBe(false)
    }
  })

  test('SHP-22 prepareForDumbDisplay keeps exactly the shaped characters, only reordered (seed 20261225, 1000 cases)', () => {
    const r = rng(20261225)
    const alphabet = [...'ابتجدرسصطعفقكلمنهوي', ...'لا', ...'   ', ...'abcXYZ', ...'0123', ...'٤٥٦', ...'.,:-/%', '\u064e', '\u0651']
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(r() * 30); k > 0; k--) text += pick(r, alphabet)
      const direction = pick(r, ['ltr', 'rtl', 'auto'] as const)
      const logical = toPresentationForms(text, { tashkeel: 'strip' })
      const visual = prepareForDumbDisplay(text, direction)
      expect([...visual].sort(), text).toEqual([...logical].sort())
      expect(/[\u064b-\u0652]/.test(visual)).toBe(false)
      // With tashkeel kept: the same characters as the shaped text with its marks.
      const kept = prepareForDumbDisplay(text, direction, { tashkeel: 'keep' })
      expect([...kept].sort(), text).toEqual([...toPresentationForms(text)].sort())
    }
  })

  test('SHP-23 text without Arabic letters is returned unchanged by toPresentationForms (seed 20261226, 600 cases)', () => {
    const r = rng(20261226)
    const alphabet = [...'abcdefXYZ 0123456789.,:;!?-+/%$#@()[]', ...'٠١٢٣٤٥٦٧٨٩', ...'۰۱۲۳', '\u00e9', '\u4e2d', '\u{1F600}', '\n', '\u05d0']
    for (let n = 0; n < 600; n++) {
      let text = ''
      for (let k = Math.floor(r() * 40); k > 0; k--) text += pick(r, alphabet)
      expect(toPresentationForms(text)).toBe(text)
      expect(shapeArabic(text).sourceIndex).toEqual(Array.from({ length: text.length }, (_, i) => i))
    }
  })

  test('SHP-24 budget: a 2 000-line receipt (about 80 000 code units) is prepared in well under 2 s', () => {
    const line = 'فاتورة ضريبية رقم 2026-0148 — الإجمالي: 1,234.50 ج.م (شامل الضريبة)\n'
    const text = line.repeat(2000)
    const started = performance.now()
    const out = prepareForDumbDisplay(text, 'rtl')
    const elapsed = performance.now() - started
    expect(out.split('\n')).toHaveLength(2001)
    expect(elapsed).toBeLessThan(2000)
  })
})
