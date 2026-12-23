/**
 * @hayzo/arabic/bidi — adversarial suite written by the independent reviewer (prefix UBA, numbers 82–100).
 * Inputs the first suite did not try: mirrored characters whose UTF-16 length changes, lone surrogates, empty
 * and whitespace-only text, mixed digit systems, line separators, hostile controls, very long text, and the
 * symmetry between the two paragraph directions. Runs under node; no DOM.
 */
import { describe, expect, test } from 'vitest'
import { FSI, LRI, PDI, RLI, bidiClass, detectPunctuationDrift, detectReorderedDigitGroups, getRuns, isolate, reorderVisual, resolveLevels, visualOrder } from './index'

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
const levelsOf = (text: string, direction: 'ltr' | 'rtl' | 'auto') => Array.from(resolveLevels(text, direction).levels)
const apply = (text: string, fix: { start: number; end: number; replacement: string }) => text.slice(0, fix.start) + fix.replacement + text.slice(fix.end)
const DIRECTIONS = ['ltr', 'rtl', 'auto'] as const

const LRE = '\u202a'
const RLE = '\u202b'
const PDF = '\u202c'
const LRO = '\u202d'
const RLO = '\u202e'
const NBSP = '\u00a0'
/** U+221D PROPORTIONAL TO: its mirrored glyph is U+1DB10, outside the BMP (Unicode 18). */
const PROPORTIONAL = '\u221d'
const PROPORTIONAL_MIRRORED = '\u{1DB10}'
const LINE_SEPARATOR = '\u2028'

/** Everything hostile in one alphabet: all three digit systems, marks, every control, astral and broken characters. */
const HOSTILE = [
  ...'abZ',
  ...'ابلم',
  'א',
  ...'12',
  ...'٣٤',
  '۵',
  ' ',
  ' ',
  ' ',
  ...'.,-+%$:/()[!',
  '؟',
  '\u064e',
  '\u0651',
  '\u0640',
  LRI,
  RLI,
  FSI,
  PDI,
  LRE,
  RLE,
  PDF,
  LRO,
  RLO,
  '\u200e',
  '\u200f',
  '\u061c',
  '\u00ad',
  NBSP,
  '\n',
  '\r',
  '\t',
  '\f',
  LINE_SEPARATOR,
  '\u{10800}',
  '\u{1F600}',
  PROPORTIONAL,
  PROPORTIONAL_MIRRORED,
  '\ud800', // lone high surrogate
  '\udc00', // lone low surrogate
]
const hostileText = (r: () => number, max: number, alphabet: readonly string[] = HOSTILE) => {
  let out = ''
  for (let n = Math.floor(r() * max); n > 0; n--) out += pick(r, alphabet)
  return out
}

describe('maps and mirroring', () => {
  test('UBA-82 a mirrored character of another UTF-16 length (U+221D ↔ U+1DB10) keeps both maps in step with the visual string', () => {
    // One code unit becomes two.
    const grows = `ا ${PROPORTIONAL} ب`
    const grown = reorderVisual(grows, resolveLevels(grows, 'rtl'), { mirror: true })
    expect(grown.text).toBe(`ب ${PROPORTIONAL_MIRRORED} ا`)
    expect(grown.text).toHaveLength(6)
    expect(grown.visualToLogical).toEqual([4, 3, 2, 2, 1, 0])
    expect(grown.logicalToVisual).toEqual([5, 4, 2, 1, 0])
    // Two code units become one.
    const shrinks = `ا ${PROPORTIONAL_MIRRORED} ب`
    const shrunk = reorderVisual(shrinks, resolveLevels(shrinks, 'rtl'), { mirror: true })
    expect(shrunk.text).toBe(`ب ${PROPORTIONAL} ا`)
    expect(shrunk.visualToLogical).toEqual([5, 4, 2, 1, 0])
    expect(shrunk.logicalToVisual).toEqual([4, 3, 2, 2, 1, 0])
    // Without mirroring nothing changes length and the maps are exact inverses.
    const plain = reorderVisual(grows, resolveLevels(grows, 'rtl'))
    expect(plain.text).toBe(`ب ${PROPORTIONAL} ا`)
    expect(plain.visualToLogical).toEqual([4, 3, 2, 1, 0])
    // The character after the mirrored one is still found where the map says it is.
    expect(grown.text[grown.logicalToVisual[4]!]).toBe('ب')
    expect(grown.text[grown.logicalToVisual[0]!]).toBe('ا')
    expect(visualOrder(`(${PROPORTIONAL})`, 'rtl')).toBe(`(${PROPORTIONAL_MIRRORED})`)
    // A detector that reads the drawn text through the maps is not thrown off by it.
    const drift = detectPunctuationDrift(`${PROPORTIONAL} C++ ب`)
    expect(drift.map((f) => [f.text, f.expected, f.actual])).toEqual([['C++', 'C++', '++C']])
    // … and reports the mirrored character whole, once: neither half a surrogate pair nor the same character twice.
    expect(detectReorderedDigitGroups(`12${PROPORTIONAL}34`, 'rtl', { separators: 'any' })[0]!.visual).toBe(`34${PROPORTIONAL_MIRRORED}12`)
    expect(detectReorderedDigitGroups(`12${PROPORTIONAL_MIRRORED}34`, 'rtl', { separators: 'any' })[0]!.visual).toBe(`34${PROPORTIONAL}12`)
  })

  test('UBA-99 visualOrder drops each of the twelve directional controls, the Arabic letter mark included, and nothing else invisible', () => {
    const controls = ['\u200e', '\u200f', '\u061c', LRE, RLE, PDF, LRO, RLO, LRI, RLI, FSI, PDI]
    expect(controls).toHaveLength(12)
    for (const control of controls) {
      expect(visualOrder(`a${control}`, 'ltr'), control.codePointAt(0)!.toString(16)).toBe('a')
      const stripped = reorderVisual(`a${control}b`, [0, 0, 0], { stripControls: true })
      expect(stripped.text).toBe('ab')
      expect(stripped.logicalToVisual).toEqual([0, -1, 1])
      expect(stripped.visualToLogical).toEqual([0, 2])
    }
    // Joiners, the soft hyphen and the no-break space are not directional controls: they stay.
    for (const kept of ['\u200c', '\u200d', '\u00ad', NBSP, '\u2060']) expect(visualOrder(`a${kept}b`, 'ltr')).toBe(`a${kept}b`)
  })

  test('UBA-83 both maps are as long as their string and stay in range for any text and any options (seed 20270101, 1000 cases)', () => {
    const r = rng(20270101)
    for (let n = 0; n < 1000; n++) {
      const text = hostileText(r, 18)
      const resolved = resolveLevels(text, pick(r, DIRECTIONS))
      for (const mirror of [false, true]) {
        for (const stripControls of [false, true]) {
          const visual = reorderVisual(text, resolved, { mirror, stripControls })
          expect(visual.visualToLogical, text).toHaveLength(visual.text.length)
          expect(visual.logicalToVisual, text).toHaveLength(text.length)
          for (const offset of visual.visualToLogical) expect(offset >= 0 && offset < text.length, text).toBe(true)
          for (const position of visual.logicalToVisual) expect(position >= -1 && position < visual.text.length, text).toBe(true)
          if (!stripControls) expect(visual.logicalToVisual.includes(-1), text).toBe(false)
          // Each logical unit that is drawn is drawn where the map says, by a unit that points back at its character.
          for (let i = 0; i < text.length; i++) {
            const position = visual.logicalToVisual[i]!
            if (position < 0) continue
            if (mirror) expect(Math.abs(visual.visualToLogical[position]! - i) <= 1, text).toBe(true)
            else expect(visual.visualToLogical[position], text).toBe(i)
          }
        }
      }
    }
  })

  test('UBA-84 empty and whitespace-only text: no levels, no runs, no findings, and nothing is invented', () => {
    for (const direction of DIRECTIONS) {
      expect(resolveLevels('', direction).levels).toHaveLength(0)
      expect(resolveLevels('', direction).paragraphs).toEqual([])
      expect(reorderVisual('', resolveLevels('', direction))).toEqual({ text: '', visualToLogical: [], logicalToVisual: [] })
      expect(getRuns('', [])).toEqual([])
      expect(visualOrder('', direction)).toBe('')
      expect(isolate('', direction)).toBe('')
      expect(detectReorderedDigitGroups('', direction)).toEqual([])
      expect(detectPunctuationDrift('', direction)).toEqual([])
      for (const blank of [' ', '   ', '\t', ' \t ', '\n', '\r\n', ' \n ', NBSP, '\u200f', `${RLI}${PDI}`]) {
        expect(detectReorderedDigitGroups(blank, direction), JSON.stringify(blank)).toEqual([])
        expect(detectPunctuationDrift(blank, direction), JSON.stringify(blank)).toEqual([])
        expect(resolveLevels(blank, direction).levels, JSON.stringify(blank)).toHaveLength(blank.length)
      }
    }
    // Whitespace alone is at the paragraph level (L1) and is drawn as it is.
    expect(levelsOf('   ', 'rtl')).toEqual([1, 1, 1])
    expect(levelsOf('   ', 'auto')).toEqual([0, 0, 0])
    expect(visualOrder('   ', 'rtl')).toBe('   ')
  })

  test('UBA-85 lone surrogates are ordinary left-to-right characters: nothing throws, pairs are never invented or split', () => {
    expect(levelsOf('a\ud83db', 'ltr')).toEqual([0, 0, 0])
    expect(levelsOf('ا\udc00ب', 'rtl')).toEqual([1, 2, 1])
    expect(visualOrder('ا\udc00ب', 'rtl')).toBe('ب\udc00ا')
    // A reversed low + high must not be glued into a pair by the reordering: units keep their identity.
    const text = 'ا\udc00\ud83dب' // low then high, both level 2 → drawn low, high (left to right), between the letters
    const visual = reorderVisual(text, resolveLevels(text, 'rtl'))
    expect(visual.text).toBe('ب\udc00\ud83dا')
    expect(visual.visualToLogical).toEqual([3, 1, 2, 0])
    expect(isolate('\ud83d')).toBe(`${FSI}\ud83d${PDI}`)
    expect(detectPunctuationDrift('\ud83d++ ب')).toHaveLength(1)
  })
})

describe('resolver, cases outside the conformance data', () => {
  test('UBA-86 the two directions are mirror images: swapping L↔R letters and LRI↔RLI, LRE↔RLE, LRO↔RLO in the opposite paragraph raises every level by one and reverses the order (seed 20270102, 1000 cases)', () => {
    const r = rng(20270102)
    // No FSI and no 'auto': "first strong, else left-to-right" is the one rule that is not symmetric.
    const alphabet = ['a', 'b', 'א', 'ב', ' ', ' ', '!', '(', ')', '[', ']', LRI, RLI, PDI, LRE, RLE, LRO, RLO, PDF]
    const swap: Record<string, string> = { a: 'א', b: 'ב', א: 'a', ב: 'b', [LRI]: RLI, [RLI]: LRI, [LRE]: RLE, [RLE]: LRE, [LRO]: RLO, [RLO]: LRO }
    for (let n = 0; n < 1000; n++) {
      const text = hostileText(r, 16, alphabet)
      const mirrored = Array.from(text, (ch) => swap[ch] ?? ch).join('')
      const ltr = resolveLevels(text, 'ltr')
      const rtl = resolveLevels(mirrored, 'rtl')
      expect(Array.from(rtl.levels), JSON.stringify(text)).toEqual(Array.from(ltr.levels, (level) => level + 1))
      expect(reorderVisual(mirrored, rtl).visualToLogical, JSON.stringify(text)).toEqual(reorderVisual(text, ltr).visualToLogical.reverse())
    }
  })

  test('UBA-87 the bracket stack holds 63 openers (BD16): a 64th stops pairing for the rest of the sequence', () => {
    // RTL paragraph, «a((…(b)…))»: a pair that encloses the opposite direction takes the direction before it (L).
    const nested = (depth: number) => `a${'('.repeat(depth)}b${')'.repeat(depth)}`
    expect(levelsOf(nested(1), 'rtl')).toEqual([2, 2, 2, 2])
    expect(new Set(levelsOf(nested(63), 'rtl'))).toEqual(new Set([2]))
    // With 64 openers nothing is paired: the closers are plain neutrals between «b» and the end of the RTL paragraph.
    const overflow = levelsOf(nested(64), 'rtl')
    expect(overflow.slice(0, 66)).toEqual(new Array(66).fill(2))
    expect(overflow.slice(66)).toEqual(new Array(64).fill(1))
  })

  test('UBA-100 a mark after a bracket follows the bracket (N0), and a PDI forgets the embeddings that overflowed inside its isolate (X6a)', () => {
    // LTR paragraph, «א(ב)» + combining acute + « a». The pair encloses R and R comes before it, so both brackets
    // become R; the mark after «)» goes with it (level 1) instead of falling to the paragraph like the space.
    expect(levelsOf('א(ב)\u0301 a', 'ltr')).toEqual([1, 1, 1, 1, 1, 0, 0])
    // 62 LREs reach level 124 and an RLI reaches 125, the deepest level. The LRE inside the isolate overflows.
    // The PDI closes the isolate and with it that overflow, so the PDF that follows closes the 62nd LRE: «a» is at 122.
    const deep = `${LRE.repeat(62)}${RLI}${LRE}x${PDI}${PDF}a`
    const levels = levelsOf(deep, 'ltr')
    expect(levels[64]).toBe(126) // «x» inside the isolate: the overflowed LRE opened nothing, so L at level 125 goes to 126
    expect(levels.at(-1)).toBe(122)
  })

  test('UBA-88 paragraphs are independent: resolving two paragraphs together equals resolving each alone, controls included (seed 20270103, 1000 cases)', () => {
    const r = rng(20270103)
    const noBreak = HOSTILE.filter((ch) => ch !== '\n' && ch !== '\r')
    for (let n = 0; n < 1000; n++) {
      const first = hostileText(r, 12, noBreak) + pick(r, ['\n', '\r\n', '\u2029', '\r'])
      const second = hostileText(r, 12, noBreak)
      for (const direction of DIRECTIONS) {
        const together = resolveLevels(first + second, direction)
        const expected = [...levelsOf(first, direction), ...levelsOf(second, direction)]
        expect(Array.from(together.levels), JSON.stringify(first + second)).toEqual(expected)
        expect(together.paragraphs[0], JSON.stringify(first + second)).toEqual({ start: 0, end: first.length, level: resolveLevels(first, direction).paragraphLevel })
        if (second !== '') expect(together.paragraphs[1]!.level).toBe(resolveLevels(second, direction).paragraphLevel)
        // An embedding, override or isolate left open in the first paragraph ends with it.
        expect(reorderVisual(first + second, together).text).toBe(reorderVisual(first, resolveLevels(first, direction)).text + reorderVisual(second, resolveLevels(second, direction)).text)
      }
    }
  })

  test('UBA-89 getRuns tiles the text for arbitrary levels: every code unit is in exactly one run of its own level (seed 20270104, 1000 cases)', () => {
    const r = rng(20270104)
    for (let n = 0; n < 1000; n++) {
      const text = hostileText(r, 14, [...'ab ', 'ا', '\u{1F600}', '\n'])
      const levels: number[] = []
      for (let i = 0; i < text.length; ) {
        const level = Math.floor(r() * 5)
        const size = text.codePointAt(i)! > 0xffff ? 2 : 1
        for (let u = 0; u < size; u++) levels.push(level)
        i += size
      }
      const seen = new Array<number>(text.length).fill(0)
      for (const run of getRuns(text, levels)) {
        expect(run.end > run.start).toBe(true)
        expect(run.text).toBe(text.slice(run.start, run.end))
        expect(run.direction).toBe(run.level % 2 === 1 ? 'rtl' : 'ltr')
        for (let i = run.start; i < run.end; i++) {
          seen[i]!++
          expect(levels[i], JSON.stringify(text)).toBe(run.level)
        }
      }
      expect(seen, JSON.stringify(text)).toEqual(new Array<number>(text.length).fill(1))
    }
  })

  test('UBA-90 calling twice gives the same answer: nothing is remembered between calls', () => {
    const samples = ['هاتف: 010 1234 5678', 'أكتب بلغة C++ يوميًا', `a${RLO}b${PDF} (مصر) ٣٤ ${PROPORTIONAL}`, '']
    for (const text of samples) {
      for (const direction of DIRECTIONS) {
        expect(resolveLevels(text, direction)).toEqual(resolveLevels(text, direction))
        expect(visualOrder(text, direction)).toBe(visualOrder(text, direction))
        expect(detectReorderedDigitGroups(text, direction)).toEqual(detectReorderedDigitGroups(text, direction))
        expect(detectPunctuationDrift(text, direction)).toEqual(detectPunctuationDrift(text, direction))
      }
    }
    // The result of one call is not aliased by the next.
    const first = resolveLevels('abc', 'rtl')
    first.levels.fill(9)
    expect(levelsOf('abc', 'rtl')).toEqual([2, 2, 2])
  })
})

describe('isolate, hostile input', () => {
  test('UBA-91 isolate is idempotent and opaque for any content, stray controls included (seed 20270105, 1000 cases)', () => {
    const r = rng(20270105)
    // No tab or line break inside: those are separators that no isolate can contain (documented limit).
    const inner = HOSTILE.filter((ch) => !'\n\r\t\f'.includes(ch) && ch !== LINE_SEPARATOR)
    for (let n = 0; n < 1000; n++) {
      const content = hostileText(r, 14, inner)
      const direction = pick(r, DIRECTIONS)
      const wrapped = isolate(content, direction)
      expect(isolate(wrapped, direction), JSON.stringify(content)).toBe(wrapped)
      if (content === '') continue
      // Whatever is inside, the text around the isolate gets the levels it gets around a harmless isolate.
      const paragraph = pick(r, ['ltr', 'rtl'] as const)
      const before = pick(r, ['abc ', 'مصر ', '12 ', ''])
      const after = pick(r, [' def', ' عمر', ' 34', ' !'])
      const hostile = levelsOf(before + wrapped + after, paragraph)
      const harmless = levelsOf(before + isolate('x', direction) + after, paragraph)
      expect(hostile.slice(0, before.length), JSON.stringify(content)).toEqual(harmless.slice(0, before.length))
      expect(hostile.slice(-after.length), JSON.stringify(content)).toEqual(harmless.slice(-after.length))
    }
  })
})

describe('detectors, hostile input', () => {
  test('UBA-92 mixed digit systems: Arabic-Indic, European and Extended groups in one number are reported with a verified LTR isolate', () => {
    const text = '٠١٠ 1234 ۵۶۷۸'
    const [finding] = detectReorderedDigitGroups(text)
    expect(finding!.groups.map((g) => g.text)).toEqual(['٠١٠', '1234', '۵۶۷۸'])
    expect(finding!.visual).toBe('۵۶۷۸ 1234 ٠١٠')
    // A no-break space is not enough here (AN CS EN does not join, W4): the only verified fix is the isolate.
    expect(visualOrder(text.replaceAll(' ', NBSP), 'rtl')).not.toBe(text.replaceAll(' ', NBSP))
    expect(finding!.fix).toEqual({ start: 0, end: 13, replacement: `${LRI}${text}${PDI}`, kind: 'isolate-ltr' })
    expect(visualOrder(apply(text, finding!.fix!), 'rtl')).toBe(text)
    expect(detectReorderedDigitGroups(apply(text, finding!.fix!))).toEqual([])
    // Digits of two systems typed without a separator are one group and are never split.
    expect(detectReorderedDigitGroups('12٣٤')).toEqual([])
    expect(detectReorderedDigitGroups('رقم 12٣٤ ۵۶')[0]!.groups.map((g) => g.text)).toEqual(['12٣٤', '۵۶'])
  })

  test('UBA-93 a line separator or form feed between digit groups is a line break, not a space: no finding, and never a no-break space in its place', () => {
    for (const lineBreak of [LINE_SEPARATOR, '\f', '\n', '\r\n', '\u2029', '\u0085']) {
      for (const separators of ['space', 'any'] as const) {
        expect(detectReorderedDigitGroups(`010${lineBreak}1234`, 'rtl', { separators }), JSON.stringify(lineBreak)).toEqual([])
        expect(detectReorderedDigitGroups(`هاتف ٠١٠${lineBreak}١٢٣٤`, 'rtl', { separators }), JSON.stringify(lineBreak)).toEqual([])
      }
    }
    // Groups on one side of the break are still reported, and the fix leaves the break alone.
    const text = `010 1234${LINE_SEPARATOR}5678`
    const findings = detectReorderedDigitGroups(text)
    expect(findings.map((f) => f.logical)).toEqual(['010 1234'])
    expect(apply(text, findings[0]!.fix!)).toBe(`010${NBSP}1234${LINE_SEPARATOR}5678`)
  })

  test('UBA-94 a fix verified inside its paragraph holds in the whole text: applying it removes the finding, on many lines (seed 20270106, 600 cases)', () => {
    const r = rng(20270106)
    const words = ['هاتف', 'C++', 'abc', '010', '1234', '5678', '٥٦٧', '٨٩', '-50', '50%', 'مصر،', 'Hello!', '(x)', `${RLI}ab${PDI}`, `a${PDI}`, `${LRE}b`, 'و', '\u200f']
    let digitFixes = 0
    let driftFixes = 0
    for (let n = 0; n < 600; n++) {
      let text = ''
      for (let lines = 1 + Math.floor(r() * 4); lines > 0; lines--) {
        for (let k = 1 + Math.floor(r() * 6); k > 0; k--) text += pick(r, words) + pick(r, [' ', ' ', '  ', NBSP, ''])
        if (lines > 1) text += pick(r, ['\n', '\r\n', '\u2029'])
      }
      const direction = pick(r, DIRECTIONS)
      for (const finding of detectReorderedDigitGroups(text, direction)) {
        expect(finding.logical).toBe(text.slice(finding.start, finding.end))
        expect(/[\n\r\u2029]/.test(finding.logical), JSON.stringify(text)).toBe(false)
        if (finding.fix === null) continue
        digitFixes++
        const shift = finding.fix.kind === 'isolate-ltr' ? 1 : 0
        const again = detectReorderedDigitGroups(apply(text, finding.fix), direction)
        expect(again.some((f) => f.groups[0]!.start === finding.groups[0]!.start + shift), JSON.stringify(text)).toBe(false)
      }
      for (const finding of detectPunctuationDrift(text, direction)) {
        expect(finding.text).toBe(text.slice(finding.start, finding.end))
        if (finding.fix === null) continue
        driftFixes++
        const again = detectPunctuationDrift(apply(text, finding.fix), direction)
        expect(again.some((f) => f.start === finding.start + 1 && f.end === finding.end + 1), JSON.stringify(text)).toBe(false)
      }
    }
    // The property is not vacuous.
    expect(digitFixes).toBeGreaterThan(50)
    expect(driftFixes).toBeGreaterThan(150)
  })

  test('UBA-95 neither detector throws on any text, and every finding points at its own text (seed 20270107, 1000 cases)', () => {
    const r = rng(20270107)
    for (let n = 0; n < 1000; n++) {
      const text = hostileText(r, 20)
      const direction = pick(r, DIRECTIONS)
      for (const separators of ['space', 'any'] as const) {
        for (const finding of detectReorderedDigitGroups(text, direction, { separators })) {
          expect(finding.logical, JSON.stringify(text)).toBe(text.slice(finding.start, finding.end))
          expect(finding.groups.length >= 2).toBe(true)
          expect(/[\n\r\f\u2028]/.test(finding.logical), JSON.stringify(text)).toBe(false)
          if (finding.fix?.kind === 'no-break-space') expect(finding.fix.replacement, JSON.stringify(text)).toHaveLength(finding.end - finding.start)
        }
      }
      for (const finding of detectPunctuationDrift(text, direction)) {
        expect(finding.text, JSON.stringify(text)).toBe(text.slice(finding.start, finding.end))
        expect(finding.expected).not.toBe(finding.actual)
        // A finding starts and ends on a word, never on a separator (a no-break space is CS: part of the word).
        expect(['WS', 'B', 'S'], JSON.stringify(text)).not.toContain(bidiClass(finding.text))
        expect(['WS', 'B', 'S'], JSON.stringify(text)).not.toContain(bidiClass(text.slice(finding.end - 1, finding.end)))
      }
    }
  })

  test('UBA-98 a sentence mark typed after a space («هل» ؟) is left out of the finding together with that space', () => {
    // LTR paragraph. The closing quote follows the Arabic question mark (an Arabic letter for the algorithm) and is
    // mirrored: the reader sees ««له. The finding is the quoted word alone — no trailing space, no question mark.
    const text = 'Ask: «هل» ؟ now'
    expect(visualOrder(text, 'ltr')).toBe('Ask: «؟ «له now')
    const findings = detectPunctuationDrift(text, 'ltr')
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ start: 5, end: 9, text: '«هل»', direction: 'rtl', expected: '«له»', actual: '««له' })
    expect(findings[0]!.fix).toEqual({ start: 5, end: 9, replacement: `${RLI}«هل»${PDI}`, kind: 'isolate-rtl' })
    expect(visualOrder(apply(text, findings[0]!.fix!), 'ltr')).toBe('Ask: «له» ؟ now')
    expect(detectPunctuationDrift(apply(text, findings[0]!.fix!), 'ltr')).toEqual([])
  })

  test('UBA-96 budget: 2 000 lines with one finding each are checked by both detectors in well under 5 s (each fix is verified inside its own line)', () => {
    const phones = 'هاتف 010 1234 ثم\n'.repeat(2000)
    const code = 'أكتب C++ يوميًا\n'.repeat(2000)
    const started = performance.now()
    const digits = detectReorderedDigitGroups(phones)
    const drift = detectPunctuationDrift(code)
    const elapsed = performance.now() - started
    expect(digits).toHaveLength(2000)
    expect(drift).toHaveLength(2000)
    expect(digits.every((f) => f.fix?.kind === 'no-break-space')).toBe(true)
    expect(drift.every((f) => f.fix?.kind === 'isolate-ltr')).toBe(true)
    // The last finding is located in the whole text, not in its line.
    expect(digits[1999]!.start).toBe(1999 * 17 + 5)
    expect(drift[1999]!.start).toBe(1999 * 16 + 5)
    expect(elapsed).toBeLessThan(5000)
  })

  test('UBA-97 extreme length: 300 000 code units in one paragraph resolve, reorder and isolate without overflowing anything', () => {
    const text = 'مُحَمَّد (abc) 123 ٤٥٦ '.repeat(13044) // 23 code units each
    expect(text.length).toBeGreaterThan(300_000)
    const resolved = resolveLevels(text, 'rtl')
    expect(resolved.paragraphs).toEqual([{ start: 0, end: text.length, level: 1 }])
    const visual = reorderVisual(text, resolved, { mirror: true })
    expect(visual.text).toHaveLength(text.length)
    expect(visual.text.endsWith('د\u0651\u064eم\u064eح\u064fم')).toBe(true) // the first word, reversed, at the right edge
    expect(isolate(text)).toHaveLength(text.length + 2)
    expect(getRuns(text, resolved).length).toBeGreaterThan(13044)
  })
})
