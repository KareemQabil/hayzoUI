/**
 * @hayzo/arabic/bidi — isolate helpers and diagnostics (prefix UBA). Runs under node; no DOM.
 */
import { describe, expect, test } from 'vitest'
import { BidiError, FSI, LRI, PDI, RLI, detectPunctuationDrift, detectReorderedDigitGroups, embedLtr, isolate, resolveLevels, stripIsolates, visualOrder } from './index'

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
const NBSP = '\u00a0'
const NNBSP = '\u202f'
const apply = (text: string, fix: { start: number; end: number; replacement: string }) => text.slice(0, fix.start) + fix.replacement + text.slice(fix.end)

describe('isolate helpers', () => {
  test('UBA-60 isolate wraps in FSI…PDI by default, LRI or RLI on request, and leaves an empty string empty', () => {
    expect(isolate('سامي')).toBe(`${FSI}سامي${PDI}`)
    expect(isolate('C++', 'ltr')).toBe(`${LRI}C++${PDI}`)
    expect(isolate('C++', 'rtl')).toBe(`${RLI}C++${PDI}`)
    expect(isolate('C++', 'auto')).toBe(`${FSI}C++${PDI}`)
    expect(isolate('')).toBe('')
    expect([FSI, LRI, RLI, PDI]).toEqual(['\u2068', '\u2066', '\u2067', '\u2069'])
  })

  test('UBA-61 the README sentence: an isolated name cannot pull the number that follows it', () => {
    const name = 'سامي'
    expect(visualOrder(`Posted by ${name}: 3 comments`, 'ltr')).toBe('Posted by 3 :يماس comments') // the defect
    expect(visualOrder(`Posted by ${isolate(name)}: 3 comments`, 'ltr')).toBe('Posted by يماس: 3 comments')
  })

  test('UBA-62 isolate is idempotent for the same kind and nests for a different kind', () => {
    expect(isolate(isolate('abc'))).toBe(isolate('abc'))
    expect(embedLtr(embedLtr('ORD-15'))).toBe(embedLtr('ORD-15'))
    expect(isolate(embedLtr('abc'))).toBe(`${FSI}${LRI}abc${PDI}${PDI}`)
    // Two isolates side by side are not "already one isolate".
    const two = `${FSI}a${PDI}${FSI}b${PDI}`
    expect(isolate(two)).toBe(`${FSI}${two}${PDI}`)
  })

  test('UBA-63 unmatched isolate characters inside the text are removed so they cannot break out of the wrapper', () => {
    expect(isolate(`a${PDI}b`)).toBe(`${FSI}ab${PDI}`)
    expect(isolate(`a${RLI}b`)).toBe(`${FSI}ab${PDI}`)
    expect(isolate(`a${RLI}b${PDI}c${PDI}`)).toBe(`${FSI}a${RLI}b${PDI}c${PDI}`) // the matched pair stays
    // With the stray PDI kept, the text after it would escape; with isolate() the outside is unaffected.
    const hostile = `سامي${PDI}\u202e`
    const levels = Array.from(resolveLevels(`abc ${isolate(hostile)} def`, 'ltr').levels)
    expect(levels.slice(-4)).toEqual([0, 0, 0, 0])
    expect(visualOrder(`abc ${isolate(hostile)} def`, 'ltr')).toBe('abc يماس def')
  })

  test('UBA-64 an isolate cannot span paragraphs: each line is wrapped on its own', () => {
    expect(isolate('abc\nمصر', 'ltr')).toBe(`${LRI}abc${PDI}\n${LRI}مصر${PDI}`)
    expect(isolate('abc\r\n\r\nxyz')).toBe(`${FSI}abc${PDI}\r\n\r\n${FSI}xyz${PDI}`)
    expect(isolate('\n')).toBe('\n')
  })

  test('UBA-65 embedLtr keeps an identifier in its own order inside an Arabic sentence', () => {
    expect(embedLtr('ORD-2024/15')).toBe(`${LRI}ORD-2024/15${PDI}`)
    expect(visualOrder('الرمز 123-ABC متاح', 'rtl')).toBe('حاتم ABC-123 زمرلا') // the defect
    expect(visualOrder(`الرمز ${embedLtr('123-ABC')} متاح`, 'rtl')).toBe('حاتم 123-ABC زمرلا')
    expect(embedLtr('')).toBe('')
  })

  test('UBA-66 stripIsolates removes the four isolate characters only', () => {
    expect(stripIsolates(isolate('سامي'))).toBe('سامي')
    expect(stripIsolates(embedLtr('ORD-15'))).toBe('ORD-15')
    expect(stripIsolates(`a\u200eb\u202ec${RLI}d${PDI}`)).toBe('a\u200eb\u202ecd')
    expect(stripIsolates('')).toBe('')
  })

  test('UBA-67 stripIsolates undoes isolate for text without isolate characters (seed 20261230, 600 cases)', () => {
    const r = rng(20261230)
    const alphabet = [...'abc XYZ', ...'ابت ثج', ...'012', ...'٣٤٥', ...'۶۷', ...'.,-+()', '\u064e', '\u0640', '\u200e', '\u202e', '\u202c', '\n']
    for (let n = 0; n < 600; n++) {
      let text = ''
      for (let k = Math.floor(r() * 20); k > 0; k--) text += pick(r, alphabet)
      const direction = pick(r, ['ltr', 'rtl', 'auto'] as const)
      const wrapped = isolate(text, direction)
      expect(stripIsolates(wrapped)).toBe(text)
      expect(isolate(wrapped, direction)).toBe(wrapped)
      // Isolate characters always come in matched pairs.
      expect((wrapped.match(/[\u2066-\u2068]/g) ?? []).length).toBe((wrapped.match(/\u2069/g) ?? []).length)
    }
  })

  test('UBA-68 an invalid direction is rejected with a code and a fix', () => {
    expect(() => isolate('abc', 'left' as never)).toThrow(BidiError)
    expect(() => isolate('abc', 'left' as never)).toThrowError(/bidi\/invalid-direction/)
    expect(() => detectReorderedDigitGroups('1 2', 'x' as never)).toThrowError(/bidi\/invalid-direction/)
    expect(() => detectPunctuationDrift('a.', 'x' as never)).toThrowError(/bidi\/invalid-direction/)
  })
})

describe('detectReorderedDigitGroups (rule R-BIDI-003)', () => {
  test('UBA-70 the README snippet: a phone number with ordinary spaces inside Arabic text is drawn with its groups reversed', () => {
    const findings = detectReorderedDigitGroups('هاتف: 010 1234 5678')
    expect(findings).toHaveLength(1)
    const finding = findings[0]!
    expect(finding.code).toBe('bidi/reordered-digit-groups')
    expect(finding.logical).toBe('010 1234 5678')
    expect(finding.visual).toBe('5678 1234 010')
    expect([finding.start, finding.end]).toEqual([6, 19])
    expect(finding.groups.map((g) => g.text)).toEqual(['010', '1234', '5678'])
    expect(finding.fix).toEqual({ start: 6, end: 19, replacement: `010${NBSP}1234${NBSP}5678`, kind: 'no-break-space' })
    expect(finding.message.en).toContain('U+00A0')
    expect(finding.message.ar).toContain('U+00A0')
    // The fix has the same length (caret positions stay valid) and removes the finding.
    const repaired = apply('هاتف: 010 1234 5678', finding.fix!)
    expect(repaired).toHaveLength('هاتف: 010 1234 5678'.length)
    expect(detectReorderedDigitGroups(repaired)).toEqual([])
    expect(visualOrder(repaired, 'rtl')).toBe(`010${NBSP}1234${NBSP}5678 :فتاه`)
  })

  test('UBA-71 the default direction is rtl: digits alone are reported, and are fine in an LTR paragraph', () => {
    expect(detectReorderedDigitGroups('010 1234 5678')).toHaveLength(1)
    expect(detectReorderedDigitGroups('010 1234 5678', 'rtl')).toHaveLength(1)
    expect(detectReorderedDigitGroups('010 1234 5678', 'ltr')).toEqual([])
    expect(detectReorderedDigitGroups('010 1234 5678', 'auto')).toEqual([]) // no strong character: resolves LTR
    expect(detectReorderedDigitGroups('Tel 010 1234 5678', 'rtl')).toEqual([]) // after Latin text the digits follow it
  })

  test('UBA-72 Arabic-Indic digits swap even in an LTR field and even inside an LTR isolate; U+00A0 and U+202F keep them', () => {
    const number = '٠١٠ ١٢٣٤ ٥٦٧٨'
    for (const direction of ['ltr', 'rtl'] as const) {
      const [finding] = detectReorderedDigitGroups(number, direction)
      expect(finding?.visual).toBe('٥٦٧٨ ١٢٣٤ ٠١٠')
      expect(finding?.fix?.kind).toBe('no-break-space')
    }
    expect(detectReorderedDigitGroups(embedLtr(number), 'rtl')).toHaveLength(1) // isolating does not help
    expect(detectReorderedDigitGroups(`٠١٠${NBSP}١٢٣٤${NBSP}٥٦٧٨`, 'ltr')).toEqual([])
    expect(detectReorderedDigitGroups(`١${NNBSP}٢٣٤٫٥٠`, 'rtl')).toEqual([])
    // Extended Arabic-Indic digits are European numbers for bidi: fine in LTR, swapped in RTL.
    expect(detectReorderedDigitGroups('۰۱۰ ۱۲۳۴', 'ltr')).toEqual([])
    expect(detectReorderedDigitGroups('۰۱۰ ۱۲۳۴', 'rtl')[0]?.visual).toBe('۱۲۳۴ ۰۱۰')
  })

  test('UBA-73 more than one space between groups cannot be fixed by U+00A0; the verified fix is an LTR isolate, or none', () => {
    const [latin] = detectReorderedDigitGroups('رقم 12  34', 'rtl')
    expect(latin?.fix).toEqual({ start: 4, end: 10, replacement: `${LRI}12  34${PDI}`, kind: 'isolate-ltr' })
    expect(detectReorderedDigitGroups(apply('رقم 12  34', latin!.fix!), 'rtl')).toEqual([])
    const [arabic] = detectReorderedDigitGroups('١٢  ٣٤', 'rtl')
    expect(arabic?.fix).toBeNull()
    expect(arabic?.message.en).toContain('Neither')
    expect(arabic?.message.ar).toContain('U+202F')
  })

  test('UBA-74 separate numbers and numbers split by words are separate chains', () => {
    expect(detectReorderedDigitGroups('من 10 إلى 20', 'rtl')).toEqual([])
    const findings = detectReorderedDigitGroups('هاتف 010 123 أو 011 456', 'rtl')
    expect(findings.map((f) => f.logical)).toEqual(['010 123', '011 456'])
    expect(detectReorderedDigitGroups('', 'rtl')).toEqual([])
    expect(detectReorderedDigitGroups('123', 'rtl')).toEqual([])
    expect(detectReorderedDigitGroups('12\n34', 'rtl')).toEqual([]) // different paragraphs
  })

  test("UBA-75 separators: 'any' also reports hyphenated numbers and dates; the default reports whitespace only", () => {
    expect(detectReorderedDigitGroups('التاريخ 2026-12-23', 'rtl')).toEqual([])
    const [date] = detectReorderedDigitGroups('التاريخ 2026-12-23', 'rtl', { separators: 'any' })
    expect(date?.logical).toBe('2026-12-23')
    expect(date?.visual).toBe('23-12-2026')
    expect(date?.fix?.kind).toBe('isolate-ltr')
    expect(detectReorderedDigitGroups(apply('التاريخ 2026-12-23', date!.fix!), 'rtl', { separators: 'any' })).toEqual([])
    // A slash is a common separator: the date stays one number and is not reported.
    expect(detectReorderedDigitGroups('التاريخ 2026/12/23', 'rtl', { separators: 'any' })).toEqual([])
    // Arabic-Indic digits with a hyphen: no verified fix exists.
    expect(detectReorderedDigitGroups('١٠-٢٠', 'rtl', { separators: 'any' })[0]?.fix).toBeNull()
  })
})

describe('detectPunctuationDrift', () => {
  test('UBA-76 the README snippet: «C++» in an Arabic sentence is drawn «++C», and the fix is an LTR isolate', () => {
    const text = 'أكتب بلغة C++ يوميًا'
    const findings = detectPunctuationDrift(text)
    expect(findings).toHaveLength(1)
    const finding = findings[0]!
    expect(finding.code).toBe('bidi/punctuation-drift')
    expect(finding.text).toBe('C++')
    expect(finding.direction).toBe('ltr')
    expect(finding.expected).toBe('C++')
    expect(finding.actual).toBe('++C')
    expect(finding.fix).toEqual({ start: 10, end: 13, replacement: `${LRI}C++${PDI}`, kind: 'isolate-ltr' })
    expect(finding.message.en).toContain('Isolate "C++" as LTR')
    expect(finding.message.ar).toContain('«C++»')
    const repaired = apply(text, finding.fix!)
    expect(detectPunctuationDrift(repaired)).toEqual([])
    expect(visualOrder(repaired, 'rtl')).toBe('اًيموي C++ ةغلب بتكأ')
  })

  test('UBA-77 signs attached to numbers: minus, currency symbol and percent drift after Arabic text', () => {
    const drawn = (text: string) => detectPunctuationDrift(text, 'rtl').map((f) => [f.text, f.actual])
    expect(drawn('الرصيد -50')).toEqual([['-50', '50-']])
    expect(drawn('المبلغ $50')).toEqual([['$50', '50$']])
    expect(drawn('خصم 50%')).toEqual([['50%', '%50']])
    expect(drawn('الحرارة -5°C')).toEqual([['-5°C', 'C°5-']])
    // Arabic-Indic digits belong to the right-to-left flow: «٥٠٪» and «-٥٠» are drawn as they are on their own.
    expect(drawn('خصم ٥٠٪')).toEqual([])
    expect(drawn('الرصيد -٥٠')).toEqual([])
    // A number with its own separators is one unit.
    expect(drawn('السعر 1,234.50 ج.م')).toEqual([])
    expect(drawn('النسبة 16:9')).toEqual([])
  })

  test('UBA-78 a whole foreign sentence keeps its own full stop; a foreign word inside a sentence of the paragraph does not own it', () => {
    const [sentence] = detectPunctuationDrift('Hello world.', 'rtl')
    expect(sentence?.text).toBe('Hello world.')
    expect(sentence?.actual).toBe('.Hello world')
    expect(sentence?.fix?.replacement).toBe(`${LRI}Hello world.${PDI}`)
    // The full stop ends the Arabic sentence: it is where it should be.
    expect(detectPunctuationDrift('قال Hello.', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('هل جربت Node.js؟', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('اسم الملف report.pdf.', 'rtl')).toEqual([])
    // … but punctuation that is part of the word is still judged once the sentence mark is set aside.
    expect(detectPunctuationDrift('كتبتها بلغة C#.', 'rtl').map((f) => f.text)).toEqual(['C#'])
    // The mirror case: Arabic in an LTR paragraph.
    expect(detectPunctuationDrift('مرحبا!', 'ltr').map((f) => [f.text, f.direction, f.fix?.kind])).toEqual([['مرحبا!', 'rtl', 'isolate-rtl']])
    expect(detectPunctuationDrift('My name is أحمد.', 'ltr')).toEqual([])
    // In its own direction nothing drifts.
    expect(detectPunctuationDrift('مرحبا! كيف الحال؟', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('Hello, world! (C++)', 'ltr')).toEqual([])
  })

  test('UBA-79 brackets mirrored into place and symmetric quotes are not drift; curly quotes that swap sides are', () => {
    expect(detectPunctuationDrift('مرحبًا (Hello) بالعالم', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('عنوان "The Book" متوفر', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('(Hello)', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('“Hello”', 'rtl').map((f) => f.actual)).toEqual(['”Hello“'])
    // A full stop inside the brackets drifts to the other end of the phrase: the whole phrase is reported.
    expect(detectPunctuationDrift('الشركة (ABC Ltd.)', 'rtl').map((f) => [f.text, f.actual])).toEqual([['(ABC Ltd.)', '(.ABC Ltd)']])
  })

  test('UBA-80 text that is already isolated is not reported, and tashkeel or tatweel in a word change nothing', () => {
    expect(detectPunctuationDrift(`أكتب بلغة ${embedLtr('C++')} يوميًا`, 'rtl')).toEqual([])
    expect(detectPunctuationDrift(`الرصيد ${embedLtr('-50')}`, 'rtl')).toEqual([])
    expect(detectPunctuationDrift('مَرْحَبًا، بِكُمْ!', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('مـرحـبـا!', 'ltr').map((f) => f.text)).toEqual(['مـرحـبـا!'])
    expect(detectPunctuationDrift('', 'rtl')).toEqual([])
    expect(detectPunctuationDrift('   ', 'rtl')).toEqual([])
    // Mixed-direction words are not judged (documented limit).
    expect(detectPunctuationDrift('الـPDF.', 'rtl')).toEqual([])
  })

  test('UBA-81 every reported fix is verified: applying it removes the finding (seed 20261231, 800 cases)', () => {
    const r = rng(20261231)
    const words = ['مرحبا', 'كتاب', 'السعر', 'Hello', 'C++', 'C#', '-5', '50%', '$20', 'v2.1', '#tag', '@user', '(ok)', '"x"', 'a/b', '١٢', '-٣', '٥٠٪', '2026-12-23', 'report.pdf', 'Ltd.', '!', '.', '،', '؟', '123', 'ABC-123']
    let reported = 0
    for (let n = 0; n < 800; n++) {
      let text = ''
      for (let k = 1 + Math.floor(r() * 6); k > 0; k--) text += (text === '' ? '' : ' ') + pick(r, words)
      const direction = pick(r, ['ltr', 'rtl'] as const)
      const findings = detectPunctuationDrift(text, direction)
      for (const finding of findings) {
        reported++
        expect(finding.text).toBe(text.slice(finding.start, finding.end))
        expect(finding.expected).not.toBe(finding.actual)
        expect([...finding.expected].sort()).toEqual([...finding.actual].sort()) // same characters, another order
        expect(finding.fix, JSON.stringify([text, direction])).not.toBeNull()
        const repaired = apply(text, finding.fix!)
        // The isolated stretch itself is now drawn as expected (other stretches may still be reported).
        const remaining = detectPunctuationDrift(repaired, direction)
        expect(remaining.some((f) => f.start === finding.start + 1 && f.end === finding.end + 1), JSON.stringify([text, direction])).toBe(false)
      }
      // Digit groups: a reported fix, when there is one, removes the finding it belongs to.
      for (const finding of detectReorderedDigitGroups(text, direction)) {
        if (finding.fix === null) continue
        const repaired = apply(text, finding.fix)
        const shift = finding.fix.kind === 'no-break-space' ? 0 : 1 // an isolate adds its initiator in front
        expect(detectReorderedDigitGroups(repaired, direction).some((f) => f.groups[0]!.start === finding.groups[0]!.start + shift), JSON.stringify([text, direction])).toBe(false)
      }
    }
    expect(reported).toBeGreaterThan(200) // the generator does exercise the detector
  })
})
