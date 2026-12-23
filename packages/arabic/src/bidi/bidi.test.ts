/**
 * @hayzo/arabic/bidi — unit suite (prefix UBA). Runs under node; no DOM.
 * Conformance data and corpus fixtures are in conformance.test.ts and corpus.test.ts.
 */
import { describe, expect, test } from 'vitest'
import { BidiError, UNICODE_VERSION, bidiClass, getRuns, reorderVisual, resolveLevels, visualOrder } from './index'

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
const levelsOf = (text: string, direction?: 'ltr' | 'rtl' | 'auto') => Array.from(resolveLevels(text, direction ?? 'auto').levels)

const LRE = '\u202a'
const RLE = '\u202b'
const PDF = '\u202c'
const LRO = '\u202d'
const RLO = '\u202e'
const LRI = '\u2066'
const RLI = '\u2067'
const FSI = '\u2068'
const PDI = '\u2069'
const LRM = '\u200e'

describe('smallest usage', () => {
  test('UBA-01 the README snippet: visualOrder gives the string as it is drawn', () => {
    expect(visualOrder('اشتريت iPhone')).toBe('iPhone تيرتشا')
  })
})

describe('resolveLevels', () => {
  test('UBA-02 Latin is level 0 and Arabic level 1 in their own paragraphs; opposite text is one level deeper', () => {
    expect(levelsOf('abc')).toEqual([0, 0, 0])
    expect(levelsOf('مصر')).toEqual([1, 1, 1])
    expect(levelsOf('abc', 'rtl')).toEqual([2, 2, 2])
    expect(levelsOf('مصر', 'ltr')).toEqual([1, 1, 1])
    // Arabic sentence with a Latin word: the word is level 2, the space before it stays with the paragraph.
    expect(levelsOf('اشتريت iPhone')).toEqual([1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2])
  })

  test('UBA-03 auto takes the first strong character, skips isolates, and falls back to left-to-right', () => {
    expect(resolveLevels('123 مرحبا').paragraphLevel).toBe(1)
    expect(resolveLevels('Hi مرحبا').paragraphLevel).toBe(0)
    expect(resolveLevels('… 123').paragraphLevel).toBe(0)
    expect(resolveLevels('').paragraphLevel).toBe(0)
    expect(resolveLevels('', 'rtl').paragraphLevel).toBe(1)
    expect(resolveLevels('').levels).toHaveLength(0)
    // The Arabic letter is inside an isolate, so it does not decide the paragraph (P2).
    expect(resolveLevels(`${RLI}م${PDI} abc`).paragraphLevel).toBe(0)
    // An unclosed isolate hides everything after it.
    expect(resolveLevels(`${LRI}مصر`).paragraphLevel).toBe(0)
    // Options object and shorthand are the same call.
    expect(resolveLevels('abc', { paragraphDirection: 'rtl' }).levels).toEqual(resolveLevels('abc', 'rtl').levels)
  })

  test('UBA-04 one level per UTF-16 code unit: both halves of a surrogate pair carry the same level', () => {
    // U+1E900 ADLAM CAPITAL LETTER ALIF is a right-to-left letter outside the BMP; U+1F600 is a neutral emoji.
    const text = 'a\u{1E900}\u{1F600}b'
    expect(text).toHaveLength(6)
    expect(levelsOf(text, 'ltr')).toEqual([0, 1, 1, 0, 0, 0])
    expect(reorderVisual(text, resolveLevels(text, 'ltr')).text).toBe(text) // a single RTL letter: nothing to swap
    const two = '\u{1E900}\u{1E901}'
    expect(reorderVisual(two, resolveLevels(two)).text).toBe('\u{1E901}\u{1E900}') // pairs stay intact
  })

  test('UBA-05 explicit embeddings and overrides (X1–X8): an RLO reverses Latin letters', () => {
    expect(visualOrder(`invoice${RLO}fdp.exe`, 'ltr')).toBe('invoiceexe.pdf') // the file-name spoof
    expect(levelsOf(`a${RLE}b${PDF}c`, 'ltr')).toEqual([0, 0, 2, 2, 0])
    expect(levelsOf(`${LRO}مصر${PDF}`, 'rtl').slice(1, 4)).toEqual([2, 2, 2])
    expect(visualOrder(`${LRO}مصر${PDF}`, 'rtl')).toBe('مصر')
    // A PDF with nothing to close is ignored.
    expect(levelsOf(`a${PDF}b`, 'ltr')).toEqual([0, 0, 0])
  })

  test('UBA-06 isolates (LRI, RLI, FSI) do not leak direction in or out', () => {
    // Without isolation the number follows the Arabic name; with it the name is a neutral object.
    expect(visualOrder('Posted by سامي: 3 comments', 'ltr')).not.toBe(visualOrder(`Posted by ${FSI}سامي${PDI}: 3 comments`, 'ltr'))
    expect(visualOrder(`Posted by ${FSI}سامي${PDI}: 3 comments`, 'ltr')).toBe('Posted by يماس: 3 comments')
    // FSI picks the direction from its content.
    expect(levelsOf(`${FSI}abc${PDI}`, 'rtl').slice(1, 4)).toEqual([2, 2, 2])
    expect(levelsOf(`${FSI}مصر${PDI}`, 'ltr').slice(1, 4)).toEqual([1, 1, 1])
    // Explicit isolates.
    expect(levelsOf(`${RLI}abc${PDI}`, 'ltr').slice(1, 4)).toEqual([2, 2, 2])
    expect(levelsOf(`${LRI}مصر${PDI}`, 'rtl').slice(1, 4)).toEqual([3, 3, 3])
    // A PDI closes embeddings opened inside the isolate (X6a).
    expect(levelsOf(`${RLI}${LRE}a${PDI}b`, 'ltr').at(-1)).toBe(0)
  })

  test('UBA-07 numbers (W1–W7): Latin digits after Arabic letters behave as Arabic numbers', () => {
    // After AL, EN becomes AN (W2); the comma and the point are CS between numbers of one kind (W4).
    expect(levelsOf('السعر 1,234.50', 'rtl').slice(6)).toEqual([2, 2, 2, 2, 2, 2, 2, 2])
    // «-» is ES: it joins European numbers only. After Arabic text the digits are AN and the groups swap.
    expect(visualOrder('هاتف: 010-1234-5678', 'rtl')).toBe('5678-1234-010 :فتاه')
    // In a Latin context the same number stays in order (W7 turns the digits into L).
    expect(visualOrder('Tel: 010-1234-5678', 'ltr')).toBe('Tel: 010-1234-5678')
    // ET next to EN joins it (W5): the percent stays on the right of a number that follows Latin text …
    expect(visualOrder('OFF 50%', 'rtl')).toBe('OFF 50%')
    // … but not of a number that follows Arabic text, where the digits are AN.
    expect(visualOrder('خصم 50%', 'rtl')).toBe('%50 مصخ')
    // Arabic-Indic and Extended Arabic-Indic digits.
    expect(bidiClass('٥')).toBe('AN')
    expect(bidiClass('۵')).toBe('EN')
    expect(levelsOf('٠١٠', 'ltr')).toEqual([2, 2, 2])
    expect(levelsOf('۰۱۰', 'ltr')).toEqual([0, 0, 0])
  })

  test('UBA-08 tashkeel and tatweel take the level of their letter (W1)', () => {
    expect(levelsOf('مُحَمَّد', 'ltr')).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
    expect(levelsOf('a\u0651b', 'rtl')).toEqual([2, 2, 2]) // a mark on a Latin letter follows the Latin letter
    expect(levelsOf('كـتاب', 'ltr')).toEqual([1, 1, 1, 1, 1])
    expect(visualOrder('مُدّ')).toBe('\u0651د\u064fم') // reversed code points; a shaping engine re-attaches the marks
  })

  test('UBA-09 paired brackets (N0) follow their content or their context, and canonical equivalents pair up', () => {
    // UAX #9 examples: brackets around RTL text inside an RTL paragraph, Latin after them.
    expect(visualOrder('אב(גד[&ef].)gh', 'rtl')).toBe('gh(.[ef&]דג)בא')
    // Arabic sentence, Latin in parentheses: the parentheses stay with the sentence and are mirrored into place.
    expect(visualOrder('مرحبًا (Hello) بالعالم', 'rtl')).toBe('ملاعلاب (Hello) اًبحرم')
    // Latin sentence quoting Arabic in parentheses.
    expect(levelsOf('a (مصر) b', 'ltr')).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 0])
    // U+2329 pairs with U+3009 (canonical equivalent of U+232A): both resolve with the Latin letter inside.
    expect(levelsOf('\u2329a\u3009', 'rtl')).toEqual([1, 2, 1])
    expect(levelsOf('a\u2329b\u3009', 'rtl')).toEqual([2, 2, 2, 2]) // context before is L: brackets become L
    // An unmatched bracket is an ordinary neutral.
    expect(levelsOf('a) مصر', 'ltr')).toEqual([0, 0, 0, 1, 1, 1])
  })

  test('UBA-10 neutrals (N1–N2) take the surrounding direction, otherwise the paragraph direction', () => {
    expect(levelsOf('مصر و مصر', 'ltr')).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1])
    expect(levelsOf('ab مصر', 'ltr')).toEqual([0, 0, 0, 1, 1, 1])
    expect(levelsOf('ab مصر', 'rtl')).toEqual([2, 2, 1, 1, 1, 1])
    // The classic: a Latin word followed by punctuation in an RTL paragraph.
    expect(visualOrder('أستخدم C++', 'rtl')).toBe('++C مدختسأ')
  })

  test('UBA-11 trailing whitespace and segment separators return to the paragraph level (L1)', () => {
    expect(levelsOf('مصر  ', 'ltr')).toEqual([1, 1, 1, 0, 0])
    expect(levelsOf('abc  ', 'rtl')).toEqual([2, 2, 2, 1, 1])
    expect(levelsOf('مصر \tمصر', 'ltr')).toEqual([1, 1, 1, 0, 0, 1, 1, 1]) // whitespace before a tab, and the tab
    expect(levelsOf(`مصر ${PDI}`, 'ltr').slice(3)).toEqual([0, 0]) // isolate formatting at the end is reset too
  })

  test('UBA-12 paragraphs are resolved separately; CR LF is one separator', () => {
    const text = 'abc\nمصر\r\nabc مصر'
    const resolved = resolveLevels(text)
    expect(resolved.paragraphs).toEqual([
      { start: 0, end: 4, level: 0 },
      { start: 4, end: 9, level: 1 },
      { start: 9, end: 16, level: 0 },
    ])
    expect(Array.from(resolved.levels)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1])
    expect(resolved.paragraphLevel).toBe(0)
    // Explicit direction applies to every paragraph.
    expect(resolveLevels(text, 'rtl').paragraphs.map((p) => p.level)).toEqual([1, 1, 1])
  })

  test('UBA-13 nesting deeper than 125 levels overflows without failing, and no level exceeds 126', () => {
    const deep = RLE.repeat(200) + 'a' + PDF.repeat(200) + 'b'
    const levels = levelsOf(deep, 'ltr')
    expect(Math.max(...levels)).toBe(126) // 125 is the deepest embedding; the Latin letter is one above it
    expect(levels.at(-1)).toBe(0)
    const isolates = RLI.repeat(200) + 'a' + PDI.repeat(200) + 'b'
    expect(Math.max(...levelsOf(isolates, 'ltr'))).toBeLessThanOrEqual(126)
    expect(levelsOf(isolates, 'ltr').at(-1)).toBe(0)
  })

  test('UBA-14 characters removed by X9 keep a level (that of the character before them)', () => {
    expect(levelsOf(`مصر${LRM}`, 'rtl')).toEqual([1, 1, 1, 2]) // LRM is a strong L, not removed
    expect(levelsOf(`a${RLE}${PDF}b`, 'ltr')).toEqual([0, 0, 0, 0])
    expect(levelsOf(`${RLE}a`, 'ltr')).toEqual([0, 2])
    expect(levelsOf('a\u00adb', 'rtl')).toEqual([2, 2, 2]) // soft hyphen (BN)
  })
})

describe('reorderVisual, getRuns, visualOrder', () => {
  test('UBA-15 reorderVisual returns the visual string and index maps in both directions', () => {
    const text = 'ab مصر'
    const visual = reorderVisual(text, resolveLevels(text, 'ltr'))
    expect(visual.text).toBe('ab رصم')
    expect(visual.visualToLogical).toEqual([0, 1, 2, 5, 4, 3])
    expect(visual.logicalToVisual).toEqual([0, 1, 2, 5, 4, 3])
    // The plain levels array is accepted as well as the whole result.
    expect(reorderVisual(text, resolveLevels(text, 'ltr').levels).text).toBe('ab رصم')
    expect(reorderVisual(text, [0, 0, 0, 1, 1, 1]).text).toBe('ab رصم')
    expect(reorderVisual('', resolveLevels('')).text).toBe('')
  })

  test('UBA-16 mirroring (L4) is opt-in in reorderVisual and applies to odd levels only', () => {
    const text = '(مصر) [a]'
    const levels = resolveLevels(text, 'rtl')
    expect(reorderVisual(text, levels).text).toBe(']a[ )رصم(') // the code points only change places
    expect(reorderVisual(text, levels, { mirror: true }).text).toBe('[a] (رصم)') // what the reader sees
    expect(visualOrder('أ < ب', 'rtl')).toBe('ب > أ') // odd level: mirrored
    expect(visualOrder('a < b', 'rtl')).toBe('a < b') // between two Latin letters the sign is at an even level
    expect(visualOrder('a < b', 'ltr')).toBe('a < b')
  })

  test('UBA-17 stripControls drops the twelve directional controls and marks them -1 in the map', () => {
    const text = `a${RLI}مص${PDI}${LRM}b`
    const kept = reorderVisual(text, resolveLevels(text, 'ltr'))
    expect(kept.text).toHaveLength(text.length)
    const stripped = reorderVisual(text, resolveLevels(text, 'ltr'), { stripControls: true })
    expect(stripped.text).toBe('aصمb')
    expect(stripped.logicalToVisual).toEqual([0, -1, 2, 1, -1, -1, 3])
    expect(stripped.visualToLogical).toEqual([0, 3, 2, 6])
  })

  test('UBA-18 each line is reordered on its own and its separator stays at the end', () => {
    expect(visualOrder('مصر\nabc\nمصر 12', 'rtl')).toBe('رصم\nabc\n12 رصم')
    expect(visualOrder('مصر\r\nمصر')).toBe('رصم\r\nرصم')
    // The letter of rule L2, on request: the separator carries the paragraph level and moves with the line.
    const text = 'مصر\n'
    expect(reorderVisual(text, resolveLevels(text), { separators: 'reorder' }).text).toBe('\nرصم')
  })

  test('UBA-19 getRuns returns level runs in visual order with logical ranges', () => {
    const text = 'اشتريت iPhone 15 أمس'
    expect(getRuns(text, resolveLevels(text))).toEqual([
      { start: 16, end: 20, level: 1, direction: 'rtl', text: ' أمس' },
      { start: 7, end: 16, level: 2, direction: 'ltr', text: 'iPhone 15' },
      { start: 0, end: 7, level: 1, direction: 'rtl', text: 'اشتريت ' },
    ])
    expect(getRuns('', resolveLevels(''))).toEqual([])
    expect(getRuns('ab\nمصر', resolveLevels('ab\nمصر')).map((r) => [r.text, r.direction])).toEqual([
      ['ab', 'ltr'],
      ['\n', 'ltr'],
      ['مصر', 'rtl'],
    ])
    // CR LF: one run per character, so that drawing the runs in sequence never swaps the pair.
    expect(getRuns('مصر\r\n', resolveLevels('مصر\r\n')).map((r) => r.text)).toEqual(['مصر', '\r', '\n'])
  })

  test('UBA-20 drawing the runs of getRuns one after the other gives the string of reorderVisual', () => {
    for (const [text, direction] of [
      ['اشتريت iPhone 15 أمس', 'rtl'],
      ['Posted by سامي: 3 comments', 'ltr'],
      ['هاتف: ٠١٠ ١٢٣٤ ٥٦٧٨ (داخلي)', 'rtl'],
      ['ab\nمصر 12\r\nxyz', 'auto'],
    ] as const) {
      const levels = resolveLevels(text, direction)
      const drawn = getRuns(text, levels)
        .map((run) => (run.direction === 'rtl' ? [...run.text].reverse().join('') : run.text))
        .join('')
      expect(drawn).toBe(reorderVisual(text, levels).text)
    }
  })
})

describe('errors and data', () => {
  test('UBA-21 an invalid direction is a BidiError with a code and a fix in Arabic and English', () => {
    let error: unknown
    try {
      resolveLevels('abc', { paragraphDirection: 'right' as never })
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(BidiError)
    const bidiError = error as BidiError
    expect(bidiError.code).toBe('bidi/invalid-direction')
    expect(bidiError.fix.en).toContain("'rtl'")
    expect(bidiError.fix.ar).toContain("'rtl'")
    expect(bidiError.messages.ar).toContain('right')
    expect(bidiError.message).toContain('bidi/invalid-direction')
    expect(() => visualOrder('abc', 'RTL' as never)).toThrow(BidiError)
  })

  test('UBA-22 levels that do not belong to the text are rejected with a code and a fix', () => {
    const levels = resolveLevels('abc')
    expect(() => reorderVisual('abcd', levels)).toThrowError(/bidi\/levels-length-mismatch/)
    expect(() => getRuns('ab', levels)).toThrowError(/resolveLevels/)
    expect(() => reorderVisual('ab', [0, 200])).toThrowError(/bidi\/invalid-level/)
    expect(() => reorderVisual('ab', [0, 0.5])).toThrowError(/bidi\/invalid-level/)
  })

  test('UBA-23 bidiClass reads the generated Unicode 18.0.0 table', () => {
    expect(UNICODE_VERSION).toBe('18.0.0')
    expect(bidiClass('a')).toBe('L')
    expect(bidiClass('ا')).toBe('AL')
    expect(bidiClass('א')).toBe('R')
    expect(bidiClass('1')).toBe('EN')
    expect(bidiClass('+')).toBe('ES')
    expect(bidiClass('%')).toBe('ET')
    expect(bidiClass(',')).toBe('CS')
    expect(bidiClass('\u00a0')).toBe('CS') // NO-BREAK SPACE: why it keeps digit groups together
    expect(bidiClass('\u202f')).toBe('CS') // NARROW NO-BREAK SPACE
    expect(bidiClass(' ')).toBe('WS')
    expect(bidiClass('\u064e')).toBe('NSM') // fatha
    expect(bidiClass('\u0640')).toBe('AL') // tatweel
    expect(bidiClass('٫')).toBe('AN') // Arabic decimal separator
    expect(bidiClass('٬')).toBe('AN') // Arabic thousands separator
    expect(bidiClass('،')).toBe('CS') // Arabic comma
    expect(bidiClass('\n')).toBe('B')
    expect(bidiClass('\t')).toBe('S')
    expect(bidiClass(RLI)).toBe('RLI')
    expect(bidiClass(LRO)).toBe('LRO')
    expect(bidiClass('\u{1E900}')).toBe('R')
    expect(bidiClass('\u{10FFFD}')).toBe('L') // private use
    expect(bidiClass('\u{10FFFF}')).toBe('BN') // noncharacter
    expect(bidiClass('')).toBe('L')
  })
})

// ---------------------------------------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------------------------------------

const ALPHABET = [
  ...'abcXYZ',
  ...'ابتثجحخدذرزسشصضطظعغفقكلمنهوي',
  ...'אבג',
  ...'0123456789',
  ...'٠١٢٣٤٥٦٧٨٩',
  ...'۰۱۲۳۴۵',
  ...' \t.,:;!?-+/%$#@',
  ...'()[]{}<>«»',
  '\u00a0',
  '\u202f',
  '٫',
  '٬',
  '،',
  '؟',
  '\u064e',
  '\u0651',
  '\u0640',
  '\u200c',
  '\u200d',
  '\u00ad',
  LRM,
  '\u200f',
  '\u061c',
  LRE,
  RLE,
  LRO,
  RLO,
  PDF,
  LRI,
  RLI,
  FSI,
  PDI,
  '\u{1F600}',
  '\u{1E900}',
  '\n',
]
const randomText = (r: () => number, max: number) => {
  let out = ''
  for (let n = Math.floor(r() * max); n > 0; n--) out += pick(r, ALPHABET)
  return out
}
const DIRECTIONS = ['ltr', 'rtl', 'auto'] as const

describe('properties', () => {
  test('UBA-24 levels stay within bounds for any text (seed 20261223, 1000 cases)', () => {
    const r = rng(20261223)
    for (let n = 0; n < 1000; n++) {
      const text = randomText(r, 40)
      const direction = pick(r, DIRECTIONS)
      const resolved = resolveLevels(text, direction)
      expect(resolved.levels).toHaveLength(text.length)
      for (const paragraph of resolved.paragraphs) {
        if (direction !== 'auto') expect(paragraph.level).toBe(direction === 'rtl' ? 1 : 0)
        for (let i = paragraph.start; i < paragraph.end; i++) {
          const level = resolved.levels[i]!
          expect(level).toBeGreaterThanOrEqual(paragraph.level)
          expect(level).toBeLessThanOrEqual(126)
        }
      }
      // Paragraphs tile the text.
      let at = 0
      for (const paragraph of resolved.paragraphs) {
        expect(paragraph.start).toBe(at)
        at = paragraph.end
      }
      expect(at).toBe(text.length)
    }
  })

  test('UBA-25 reorderVisual is a permutation and its maps are inverse of each other (seed 20261224, 1000 cases)', () => {
    const r = rng(20261224)
    for (let n = 0; n < 1000; n++) {
      const text = randomText(r, 40)
      const visual = reorderVisual(text, resolveLevels(text, pick(r, DIRECTIONS)))
      expect(visual.text).toHaveLength(text.length)
      expect([...visual.text].sort()).toEqual([...text].sort())
      expect([...visual.visualToLogical].sort((a, b) => a - b)).toEqual(Array.from({ length: text.length }, (_, i) => i))
      for (let v = 0; v < text.length; v++) {
        expect(visual.logicalToVisual[visual.visualToLogical[v]!]).toBe(v)
        expect(visual.text[v]).toBe(text[visual.visualToLogical[v]!])
      }
    }
  })

  test('UBA-26 applying the inverse map to the visual string gives back the logical string (seed 20261225, 1000 cases)', () => {
    const r = rng(20261225)
    for (let n = 0; n < 1000; n++) {
      const text = randomText(r, 60)
      const visual = reorderVisual(text, resolveLevels(text, pick(r, DIRECTIONS)))
      const back = new Array<string>(text.length)
      for (let v = 0; v < visual.text.length; v++) back[visual.visualToLogical[v]!] = visual.text[v]!
      expect(back.join('')).toBe(text)
      // And the other way: the logical-to-visual map rebuilds the visual string.
      const again = new Array<string>(text.length)
      for (let i = 0; i < text.length; i++) again[visual.logicalToVisual[i]!] = text[i]!
      expect(again.join('')).toBe(visual.text)
    }
  })

  test('UBA-27 pure left-to-right text is unchanged: all levels 0, same string (seed 20261226, 1000 cases)', () => {
    const r = rng(20261226)
    const latin = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?-+/%$#@()[]{}<>"\'\u00e9\u00fc\u4e2d\u6587\u{1F600}\n\t']
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(r() * 60); k > 0; k--) text += pick(r, latin)
      for (const direction of ['ltr', 'auto'] as const) {
        const resolved = resolveLevels(text, direction)
        expect(Array.from(resolved.levels).every((level) => level === 0)).toBe(true)
        expect(reorderVisual(text, resolved, { mirror: true, stripControls: true }).text).toBe(text)
        expect(visualOrder(text, direction)).toBe(text)
      }
    }
  })

  test('UBA-28 letters and spaces only: levels match a naive model written from the definitions (seed 20261227, 1000 cases)', () => {
    // Naive model for texts of Latin letters, Arabic letters and spaces in one paragraph:
    //   a letter is at the lowest level of its own direction that is ≥ the paragraph level;
    //   a run of spaces takes the direction both neighbours agree on (the paragraph direction stands in at
    //   either end), otherwise the paragraph direction; spaces at the end of the line are at the paragraph level.
    const model = (text: string, paragraph: 0 | 1): number[] => {
      const letter = (ch: string) => (ch === ' ' ? null : /[a-z]/.test(ch) ? 'L' : 'R')
      const levelOf = (dir: 'L' | 'R') => (dir === 'L' ? (paragraph === 0 ? 0 : 2) : 1)
      const base = paragraph === 0 ? 'L' : 'R'
      const out: number[] = []
      for (let i = 0; i < text.length; i++) {
        const own = letter(text[i]!)
        if (own !== null) {
          out.push(levelOf(own))
          continue
        }
        let before: 'L' | 'R' = base
        for (let j = i - 1; j >= 0; j--) {
          const d = letter(text[j]!)
          if (d !== null) {
            before = d
            break
          }
        }
        let after: 'L' | 'R' | 'end' = 'end'
        for (let j = i + 1; j < text.length; j++) {
          const d = letter(text[j]!)
          if (d !== null) {
            after = d
            break
          }
        }
        if (after === 'end') out.push(paragraph)
        else out.push(before === after ? levelOf(before) : paragraph)
      }
      return out
    }
    const r = rng(20261227)
    const letters = [...'abcde', ...'ابتثج', ' ', ' ']
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = 1 + Math.floor(r() * 24); k > 0; k--) text += pick(r, letters)
      for (const direction of ['ltr', 'rtl'] as const) {
        expect(levelsOf(text, direction), `${JSON.stringify(text)} ${direction}`).toEqual(model(text, direction === 'rtl' ? 1 : 0))
      }
    }
  })

  test('UBA-29 reordering matches a naive recursive model of rule L2 on arbitrary levels (seed 20261228, 1000 cases)', () => {
    // Naive L2: to draw a stretch at depth d, split it into maximal parts whose levels are all ≥ d + 1 and the
    // single characters below that; draw each deeper part recursively; if d is odd, draw the parts in reverse.
    const model = (indexes: number[], levels: number[], depth: number): number[] => {
      const parts: number[][] = []
      for (let i = 0; i < indexes.length; ) {
        if (levels[indexes[i]!]! <= depth) {
          parts.push([indexes[i]!])
          i++
          continue
        }
        let j = i
        while (j < indexes.length && levels[indexes[j]!]! > depth) j++
        parts.push(model(indexes.slice(i, j), levels, depth + 1))
        i = j
      }
      if (depth % 2 === 1) parts.reverse()
      return parts.flat()
    }
    const r = rng(20261228)
    for (let n = 0; n < 1000; n++) {
      const length = Math.floor(r() * 30)
      const levels = Array.from({ length }, () => Math.floor(r() * 5))
      const text = Array.from({ length }, (_, i) => String.fromCharCode(0x41 + (i % 26))).join('')
      expect(reorderVisual(text, levels).visualToLogical).toEqual(model(Array.from({ length }, (_, i) => i), levels, 0))
    }
  })

  test('UBA-30 an isolate is opaque: the text around it gets the same levels whatever is inside (seed 20261229, 600 cases)', () => {
    const r = rng(20261229)
    // No paragraph or segment separators inside: a tab is still a segment separator there, and rule L1 resets
    // the isolate initiator in front of it to the paragraph level.
    const inner = ALPHABET.filter((ch) => ch !== '\n' && ch !== '\t' && !/[\u2066-\u2069]/.test(ch))
    const outer = [...'abc', ...'ابت', ...'12', ...'٣٤', ' ', '.', '-', '(', ')']
    for (let n = 0; n < 600; n++) {
      let before = ''
      let after = ''
      let content = ''
      for (let k = Math.floor(r() * 8); k > 0; k--) before += pick(r, outer)
      for (let k = Math.floor(r() * 8); k > 0; k--) after += pick(r, outer)
      for (let k = Math.floor(r() * 12); k > 0; k--) content += pick(r, inner)
      const initiator = pick(r, [LRI, RLI, FSI])
      const direction = pick(r, ['ltr', 'rtl'] as const)
      const withContent = levelsOf(before + initiator + content + PDI + after, direction)
      const empty = levelsOf(before + initiator + PDI + after, direction)
      const label = JSON.stringify([before, initiator, content, after, direction]).replace(/[^\x20-\x7e]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'))
      expect(withContent.slice(0, before.length + 1), label).toEqual(empty.slice(0, before.length + 1))
      expect(withContent.slice(withContent.length - after.length - 1)).toEqual(empty.slice(empty.length - after.length - 1))
    }
  })

  test('UBA-31 budget: 100 000 code units of mixed text resolve and reorder in well under 2 s', () => {
    const line = 'اشتريت iPhone 15 بـ 1,234.50 ج.م (خصم 10%) يوم 2026-12-23 — رقم الطلب ORD-0148 ‏\u2068سامي\u2069.\n'
    const text = line.repeat(Math.ceil(100_000 / line.length))
    const started = performance.now()
    const resolved = resolveLevels(text, 'rtl')
    const visual = reorderVisual(text, resolved, { mirror: true })
    const elapsed = performance.now() - started
    expect(visual.text).toHaveLength(text.length)
    expect(elapsed).toBeLessThan(2000)
  })
})
