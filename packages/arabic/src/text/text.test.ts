// @hayzo/arabic/text — direction from content (complete and streamed), Markdown blocks, graphemes and truncation,
// tatweel. Unit tests under node. Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { scriptRuns } from '../bidi-runs'
import { scanBidiControls } from '../security'
import { NAMES } from './fixtures/names.fixture'
import { TEXT_STRESS } from './fixtures/text-stress.fixture'
import {
  createStreamDirection,
  detectDirection,
  dirAttribute,
  fallbackGraphemes,
  firstStrongDirection,
  graphemeLength,
  graphemes,
  insertKashida,
  kashidaPoints,
  segmentMarkdownBlocks,
  stripTatweel,
  TATWEEL,
  TextError,
  truncate,
  type MarkdownBlock,
  type StreamBlock,
  type StreamedDirection,
} from './index'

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

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)] as T
}

/** Cuts a string into chunks at random UTF-16 offsets, so surrogate pairs, CR LF and markers get split. */
function randomChunks(rand: () => number, text: string): string[] {
  const out: string[] = []
  let i = 0
  while (i < text.length) {
    const size = rand() < 0.6 ? 1 : 1 + Math.floor(rand() * 7)
    out.push(text.slice(i, i + size))
    i += size
  }
  return out
}

function errorCode(fn: () => unknown): string | null {
  try {
    fn()
  } catch (e) {
    return e instanceof TextError ? e.code : `not a TextError: ${String(e)}`
  }
  return null
}

const CORPUS = [...NAMES, ...TEXT_STRESS]

describe('smallest usage', () => {
  test('TXT-01 the README snippet: direction of a text, of a stream, a safe cut and a count', () => {
    expect(detectDirection('API هي واجهة برمجية')).toBe('rtl')

    const stream = createStreamDirection()
    expect(stream.push('1. ').direction).toBe('undetermined')
    expect(stream.push('مرحبا').direction).toBe('rtl')
    expect(stream.push(' hello world').direction).toBe('rtl')

    expect(truncate('مُحَمَّد عبد الله', 6)).toBe('مُحَمَّد…')
    expect(graphemeLength('مُحَمَّد')).toBe(4)
  })
})

describe('detectDirection', () => {
  test('TXT-02 the default (dominant) is scriptRuns(text).dir for the 102 corpus names and equals the recorded dominantDirection (needs-review)', () => {
    for (const c of NAMES) {
      expect(detectDirection(c.text), c.id).toBe(c.dominant)
      expect(detectDirection(c.text), c.id).toBe(scriptRuns(c.text).dir)
      expect(detectDirection(c.text, { strategy: 'dominant' }), c.id).toBe(c.dominant)
    }
  })

  test('TXT-03 first-strong equals the recorded firstStrongDirection of the 102 corpus names — what dir="auto" gives', () => {
    for (const c of NAMES) {
      expect(detectDirection(c.text, { strategy: 'first-strong' }), c.id).toBe(c.firstStrong)
      expect(firstStrongDirection(c.text), c.id).toBe(c.firstStrong)
    }
    // The two rules disagree exactly where a Latin word leads an Arabic name.
    const differ = NAMES.filter((c) => c.firstStrong !== c.dominant).map((c) => c.id)
    expect(differ).toEqual(['NM-091', 'NM-092'])
  })

  test('TXT-04 digits in any numeral system, punctuation, marks and emoji are not strong; Arabic, Persian, Hebrew and Latin letters are', () => {
    for (const neutral of ['', '   ', '123', '١٢٣', '۱۲۳', '٪ ٫ ٬ ،', '😀 👨\u200d👩\u200d👧', '\u064e\u0651', '(+20) 10-1234', '« » … —']) {
      expect(detectDirection(neutral), JSON.stringify(neutral)).toBeNull()
      expect(detectDirection(neutral, { strategy: 'first-strong' }), JSON.stringify(neutral)).toBeNull()
    }
    expect(firstStrongDirection('١٢٣ أحمد')).toBe('rtl')
    expect(firstStrongDirection('123 abc أحمد')).toBe('ltr')
    expect(firstStrongDirection('پریسا')).toBe('rtl')
    expect(firstStrongDirection('שלום')).toBe('rtl')
    expect(firstStrongDirection('😀𐤀')).toBe('rtl') // Phoenician, outside the BMP
    expect(firstStrongDirection('ـــ')).toBe('rtl') // tatweel is an Arabic letter for bidi
    // Unicode gives the Arabic question mark and semicolon the class AL, and the marks RLM / LRM are strong by
    // design: dir="auto" follows them, and so does first-strong. The words-vote rule counts letters only.
    expect(firstStrongDirection('؟')).toBe('rtl')
    expect(firstStrongDirection('؛ abc')).toBe('rtl')
    expect(firstStrongDirection('\u200f123 abc')).toBe('rtl')
    expect(firstStrongDirection('\u200e١٢٣ أحمد')).toBe('ltr')
    expect(detectDirection('،؛؟')).toBeNull()
    expect(detectDirection('\u200f123')).toBeNull()
    expect(detectDirection('Sara حداد')).toBe('rtl')
    expect(detectDirection('Sara حداد', { strategy: 'first-strong' })).toBe('ltr')
    expect(dirAttribute('rtl')).toBe('rtl')
    expect(dirAttribute(null)).toBe('auto')
    expect(dirAttribute('undetermined')).toBe('auto')
  })

  test('TXT-05 property (seed 4242, 1000 strings): dominant equals scriptRuns(text).dir, and first-strong equals a naive scan for the first letter', () => {
    const rand = mulberry32(4242)
    const parts = ['أحمد', 'Khaled', 'مُحَمَّد', '123', '٤٥٦', ' ', ' ', '(', ')', 'API', 'هي', '😀', '.', '\u200f', 'ـ', 'ß', 'שלום', '\n']
    for (let n = 0; n < 1000; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 8); k > 0; k--) text += pick(rand, parts)
      expect(detectDirection(text), JSON.stringify(text)).toBe(scriptRuns(text).dir)
      let naive: 'rtl' | 'ltr' | null = null
      for (const ch of text) {
        if (/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(ch) && /\p{L}/u.test(ch)) naive = 'rtl'
        else if (ch === 'ـ' || ch === '\u200f') naive = 'rtl'
        else if (/\p{Script=Latin}/u.test(ch)) naive = 'ltr'
        if (naive) break
      }
      expect(firstStrongDirection(text), JSON.stringify(text)).toBe(naive)
    }
  })

  test('TXT-06 failure case: an unknown strategy is an error with a code and a fix in Arabic and English', () => {
    let caught: unknown
    try {
      detectDirection('نص', { strategy: 'majority' as never })
    } catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(TextError)
    const error = caught as TextError
    expect(error.code).toBe('text/invalid-strategy')
    expect(error.fix.ar).toContain('first-strong')
    expect(error.fix.en).toContain('dominant')
    expect(errorCode(() => segmentMarkdownBlocks('نص', { strategy: 'x' as never }))).toBe('text/invalid-strategy')
  })
})

describe('createStreamDirection', () => {
  test('TXT-07 a block is undetermined until its first strong character and never flips afterwards', () => {
    const stream = createStreamDirection()
    const seen: StreamedDirection[] = []
    for (const chunk of ['', '12', '3 — ', '«', 'مر', 'حبا', ' this is a long English tail', ' that keeps going.']) seen.push(stream.push(chunk).direction)
    expect(seen).toEqual(['undetermined', 'undetermined', 'undetermined', 'undetermined', 'rtl', 'rtl', 'rtl', 'rtl'])
    expect(stream.end().direction).toBe('rtl')
    expect(stream.blocks).toHaveLength(1)

    const english = createStreamDirection()
    expect(english.push('Hello').direction).toBe('ltr')
    expect(english.push(' مرحبا بكم في هذا النص العربي الطويل').direction).toBe('ltr')
  })

  test('TXT-08 a surrogate pair split across two chunks is read as one character', () => {
    const phoenician = '𐤀' // U+10900, bidi class R: its two halves alone mean nothing
    const stream = createStreamDirection()
    expect(stream.push(phoenician.charAt(0)).direction).toBe('undetermined')
    expect(stream.push(phoenician.charAt(1)).direction).toBe('rtl')

    const emoji = createStreamDirection()
    expect(emoji.push('😀'.charAt(0)).direction).toBe('undetermined')
    expect(emoji.push('😀'.charAt(1)).direction).toBe('undetermined')
    expect(emoji.push(' أهلا').direction).toBe('rtl')
    expect(emoji.end().direction).toBe('rtl')
    // Offsets count the held half: the block covers the whole text.
    expect(emoji.blocks[0]).toMatchObject({ start: 0, end: 7, closed: true })

    // A lone high surrogate at the very end is still counted when the stream ends.
    const lone = createStreamDirection()
    lone.push('ab\ud83d')
    expect(lone.end().direction).toBe('ltr')
    expect(lone.blocks[0]?.end).toBe(3)
  })

  test('TXT-09 a base letter and its tashkeel split across chunks: the letter decides, the marks change nothing', () => {
    const stream = createStreamDirection()
    expect(stream.push('م').direction).toBe('rtl')
    expect(stream.push('\u064f').direction).toBe('rtl')
    expect(stream.push('حَ').direction).toBe('rtl')
    expect(stream.push('\u0651مَّد').direction).toBe('rtl')

    // Marks alone are not strong: a chunk that starts with an orphan mark stays undetermined.
    const marks = createStreamDirection()
    expect(marks.push('\u064e\u0651').direction).toBe('undetermined')
    expect(marks.push('a').direction).toBe('ltr')
  })

  test('TXT-10 fenced code is always LTR and its content never decides anything, also when the fence itself is split across chunks', () => {
    const stream = createStreamDirection()
    const states = ['``', '`', 'py', 'thon\n', 'print("مرحبا")\n', '``', '`\n', '\n', 'الشرح'].map((c) => stream.push(c))
    expect(states.map((s) => s.kind)).toEqual([null, null, null, 'code', 'code', 'code', 'code', 'code', 'paragraph'])
    expect(states.map((s) => s.direction)).toEqual(['undetermined', 'undetermined', 'undetermined', 'ltr', 'ltr', 'ltr', 'ltr', 'ltr', 'rtl'])
    const blocks = stream.blocks
    expect(blocks.map((b) => [b.kind, b.direction, b.dir, b.closed])).toEqual([
      ['code', 'ltr', 'ltr', true],
      ['paragraph', 'rtl', 'rtl', false],
    ])
    expect(blocks[0]?.lang).toBe('python')
  })

  test('TXT-11 inline code is neutral: letters inside backticks do not decide, also with the backticks split across chunks and with a double-backtick span', () => {
    const a = createStreamDirection()
    expect(['`', 'npm install', '`', ' ', 'لتثبيت الحزمة'].map((c) => a.push(c).direction)).toEqual(['undetermined', 'undetermined', 'undetermined', 'undetermined', 'rtl'])
    const b = createStreamDirection()
    expect(['`', '`a ` b`', '` ', 'ثم'].map((c) => b.push(c).direction)).toEqual(['undetermined', 'undetermined', 'undetermined', 'rtl'])
    // An escaped backtick is not a code span.
    const c = createStreamDirection()
    expect(c.push('\\`abc').direction).toBe('ltr')
    // Arabic first, code after: the code does not flip it.
    const d = createStreamDirection()
    expect(['استخدم ', '`git push --force`', ' بحذر'].map((x) => d.push(x).direction)).toEqual(['rtl', 'rtl', 'rtl'])
  })

  test('TXT-12 list markers and numbers are neutral: «1. », «- », «١٢٣» and «2026/12/23» decide nothing', () => {
    for (const lead of ['1. ', '- ', '* ', '+ ', '12) ', '١٢٣ ', '۱۲ ', '2026/12/23 ', '# ', '> ', '- [ ] ', '**']) {
      const stream = createStreamDirection()
      for (const ch of lead) expect(stream.push(ch).direction, JSON.stringify(lead)).toBe('undetermined')
      expect(stream.push('مهمة').direction, JSON.stringify(lead)).toBe('rtl')
    }
    const stream = createStreamDirection()
    stream.push('1. أول\n2. second\n3. ثالث ')
    const list = stream.blocks[0] as StreamBlock
    expect(list.kind).toBe('list')
    expect(list.items?.map((i) => [i.marker, i.direction])).toEqual([
      ['1.', 'rtl'],
      ['2.', 'ltr'],
      ['3.', 'rtl'],
    ])
  })

  test('TXT-13 every paragraph decides for itself, and the index of a block never changes', () => {
    const stream = createStreamDirection()
    const states = ['فقرة عربية', '\n', '\n', 'An English', ' paragraph\n\n', '## ', 'عنوان\n', 'نص'].map((c) => stream.push(c))
    expect(states.map((s) => [s.index, s.kind, s.direction])).toEqual([
      [0, 'paragraph', 'rtl'],
      [0, 'paragraph', 'rtl'],
      [0, 'paragraph', 'rtl'],
      [1, 'paragraph', 'ltr'],
      [1, 'paragraph', 'ltr'],
      [2, 'heading', 'undetermined'],
      [2, 'heading', 'rtl'],
      [3, 'paragraph', 'rtl'],
    ])
    expect(stream.blocks.map((b) => [b.index, b.kind, b.level ?? null, b.closed])).toEqual([
      [0, 'paragraph', null, true],
      [1, 'paragraph', null, true],
      [2, 'heading', 2, true],
      [3, 'paragraph', null, false],
    ])
  })

  test('TXT-14 CR LF split across chunks is one line break, and a table gets a direction per cell as the cells arrive', () => {
    const stream = createStreamDirection()
    stream.push('| الاسم | Name |\r')
    stream.push('\n|---|')
    // The second row may still be the delimiter row: it is not shown yet.
    expect(stream.blocks[0]?.rows).toHaveLength(1)
    stream.push('---|\r\n| أح')
    expect(stream.blocks[0]?.rows?.map((r) => r.map((c) => c.direction))).toEqual([['rtl', 'ltr'], ['rtl']])
    stream.push('مد | Ah')
    stream.end()
    const table = stream.blocks[0] as StreamBlock
    expect(table.kind).toBe('table')
    expect(table.rows?.map((r) => r.map((c) => c.direction))).toEqual([
      ['rtl', 'ltr'],
      ['rtl', 'ltr'],
    ])
    expect(stream.blocks).toHaveLength(1)
  })

  test('TXT-15 property (seed 20261223, 700 documents): any chunking gives the blocks of the whole text, and no direction, kind or start ever changes once set', () => {
    const rand = mulberry32(20261223)
    const pieces = [
      'مرحبا', 'أهلًا', 'مُحَمَّد', 'نص', 'هي', 'API', 'hello', 'World', 'x', '123', '١٢٣', '1.', '2)', '-', '*', '+', '#', '##', '>', '|', '|', '---', '`', '`', '``', '```', '~~~',
      '```ts', ' ', ' ', ' ', '  ', '\n', '\n', '\n', '\n', '\n\n', '\n\n', '\n\n', '\r\n', '\t', '😀', '𐤀', '\\', ':', '_', '**', '(', ')', '؟', '\u200f', 'ـ',
    ]
    let multiBlock = 0
    for (let n = 0; n < 700; n++) {
      let text = ''
      for (let k = 1 + Math.floor(rand() * 40); k > 0; k--) text += pick(rand, pieces)
      const whole = segmentMarkdownBlocks(text)
      if (whole.length >= 2) multiBlock++
      const stream = createStreamDirection()
      const history = new Map<string, string>()
      const check = (): void => {
        for (const b of stream.blocks) {
          const fixed: Array<[string, string]> = [
            [`${b.index}/kind`, b.kind],
            [`${b.index}/start`, String(b.start)],
          ]
          if (b.direction !== 'undetermined') fixed.push([`${b.index}/direction`, b.direction])
          b.items?.forEach((item, i) => {
            fixed.push([`${b.index}/item${i}/start`, String(item.start)])
            if (item.direction !== 'undetermined') fixed.push([`${b.index}/item${i}/direction`, item.direction])
          })
          b.rows?.forEach((row, r) =>
            row.forEach((cell, c) => {
              if (cell.direction !== 'undetermined') fixed.push([`${b.index}/row${r}/cell${c}/direction`, cell.direction])
            }),
          )
          for (const [key, value] of fixed) {
            const before = history.get(key)
            if (before !== undefined && before !== value) throw new Error(`${key} changed from ${before} to ${value} in ${JSON.stringify(text)}`)
            history.set(key, value)
          }
        }
      }
      for (const chunk of randomChunks(rand, text)) {
        stream.push(chunk)
        check()
      }
      stream.end()
      check()
      const normal = (blocks: readonly (MarkdownBlock | StreamBlock)[]) =>
        blocks.map((b) => ({
          kind: b.kind,
          start: b.start,
          end: b.end,
          direction: b.direction ?? 'undetermined',
          dir: b.dir,
          level: b.level,
          lang: b.lang,
          items: b.items?.map((i) => [i.start, i.end, i.direction ?? 'undetermined', i.dir, i.indent, i.marker]),
          rows: b.rows?.map((r) => r.map((c) => [c.start, c.end, c.direction ?? 'undetermined', c.dir])),
        }))
      expect(normal(stream.blocks), JSON.stringify(text)).toEqual(normal(whole))
      expect(stream.blocks.every((b) => b.closed)).toBe(true)
    }
    expect(multiBlock).toBeGreaterThan(300)
  })

  test('TXT-16 patience: a block that opens with a Latin word waits that many more words, and an Arabic letter in the window makes it RTL', () => {
    const patient = createStreamDirection({ patience: 2 })
    expect(['API', ' ', 'هي واجهة'].map((c) => patient.push(c).direction)).toEqual(['undetermined', 'undetermined', 'rtl'])
    const english = createStreamDirection({ patience: 2 })
    expect(['The', ' quick', ' brown', ' fox'].map((c) => english.push(c).direction)).toEqual(['undetermined', 'undetermined', 'undetermined', 'ltr'])
    expect(english.push(' ثم نص عربي').direction).toBe('ltr')
    // A short English block is settled when it ends.
    const short = createStreamDirection({ patience: 3 })
    expect(short.push('OK then').direction).toBe('undetermined')
    expect(short.push('\n\n').direction).toBe('ltr')
    expect(short.push('Fine').direction).toBe('undetermined')
    expect(short.end().direction).toBe('ltr')
    // Arabic first never waits.
    expect(createStreamDirection({ patience: 5 }).push('م').direction).toBe('rtl')
    // Without patience the first strong character decides, like dir="auto".
    expect(createStreamDirection().push('API هي واجهة').direction).toBe('ltr')
  })

  test('TXT-17 while a block is undetermined, dir is the direction of the block before it by default, or the fallback asked for', () => {
    const stream = createStreamDirection()
    expect(stream.push('1. ').dir).toBe('auto')
    expect(stream.push('أول\n\n').dir).toBe('rtl')
    const state = stream.push('2026 ')
    expect([state.direction, state.dir]).toEqual(['undetermined', 'rtl'])
    expect(stream.push('was a year').dir).toBe('ltr')
    // Code is not a direction to inherit.
    // «42» alone could still become a list marker («42.»), so the line waits; the space settles it as text.
    stream.push('\n\n```\ncode\n```\n\n42')
    expect(stream.blocks).toHaveLength(3)
    stream.push(' ')
    expect(stream.blocks.map((b) => [b.kind, b.direction, b.dir])).toEqual([
      ['list', 'rtl', 'rtl'],
      ['paragraph', 'ltr', 'ltr'],
      ['code', 'ltr', 'ltr'],
      ['paragraph', 'undetermined', 'ltr'],
    ])
    expect(createStreamDirection({ fallback: 'rtl' }).push('123').dir).toBe('rtl')
    expect(createStreamDirection({ fallback: 'auto' }).push('123').dir).toBe('auto')
    expect(stream.direction).toBe('undetermined')
    expect(stream.dir).toBe('ltr')
  })

  test('TXT-18 failure case: push after end is an error with a code; reset starts a new message', () => {
    const stream = createStreamDirection()
    stream.push('نص')
    stream.end()
    expect(stream.ended).toBe(true)
    expect(errorCode(() => stream.push('more'))).toBe('text/stream-ended')
    expect(stream.end().direction).toBe('rtl')
    stream.reset()
    expect(stream.ended).toBe(false)
    expect(stream.blocks).toEqual([])
    expect(stream.push('abc')).toEqual({ direction: 'ltr', dir: 'ltr', index: 0, kind: 'paragraph' })
  })
})

describe('segmentMarkdownBlocks', () => {
  const DOC = [
    '# عنوان الصفحة',
    '',
    'هذه فقرة فيها `inline code` وكلمة English.',
    'وسطر ثان من الفقرة نفسها.',
    '',
    '```ts',
    'const تحية = "مرحبا"',
    '```',
    '',
    '- بند عربي',
    '- English item',
    '  - بند متداخل',
    '',
    '1. واحد',
    '2. two',
    '',
    '| الاسم | Name | 123 |',
    '| :--- | ---: | --- |',
    '| أحمد | Ahmed | ٤٥ |',
    '',
    '> اقتباس قصير',
    '',
    '---',
    'The last paragraph.',
  ].join('\n')

  test('TXT-19 kinds, offsets and directions: a renderer can slice each block and set its dir', () => {
    const blocks = segmentMarkdownBlocks(DOC)
    expect(blocks.map((b) => [b.kind, b.direction, b.dir, DOC.slice(b.start, b.end).split('\n')[0]])).toEqual([
      ['heading', 'rtl', 'rtl', '# عنوان الصفحة'],
      ['paragraph', 'rtl', 'rtl', 'هذه فقرة فيها `inline code` وكلمة English.'],
      ['code', 'ltr', 'ltr', '```ts'],
      ['list', 'rtl', 'rtl', '- بند عربي'],
      ['list', 'rtl', 'rtl', '1. واحد'],
      ['table', 'rtl', 'rtl', '| الاسم | Name | 123 |'],
      ['quote', 'rtl', 'rtl', '> اقتباس قصير'],
      ['rule', null, 'rtl', '---'],
      ['paragraph', 'ltr', 'ltr', 'The last paragraph.'],
    ])
    expect(blocks[0]?.level).toBe(1)
    expect(blocks[2]?.lang).toBe('ts')
    expect(DOC.slice(blocks[1]!.start, blocks[1]!.end)).toBe('هذه فقرة فيها `inline code` وكلمة English.\nوسطر ثان من الفقرة نفسها.')
    expect(DOC.slice(blocks[2]!.start, blocks[2]!.end)).toBe('```ts\nconst تحية = "مرحبا"\n```')
  })

  test('TXT-20 list items carry their own direction and nesting; a different marker family starts another list', () => {
    const blocks = segmentMarkdownBlocks(DOC)
    const bullets = blocks[3]!
    expect(bullets.items?.map((i) => [i.marker, i.indent, i.direction, DOC.slice(i.start, i.end)])).toEqual([
      ['-', 0, 'rtl', '- بند عربي'],
      ['-', 0, 'ltr', '- English item'],
      ['-', 2, 'rtl', '- بند متداخل'],
    ])
    expect(blocks[4]!.items?.map((i) => [i.marker, i.direction])).toEqual([
      ['1.', 'rtl'],
      ['2.', 'ltr'],
    ])
    // An item with no letters takes the list's dir; a loose list (blank lines between items) is still one list.
    const loose = segmentMarkdownBlocks('- أول\n\n- 123\n\n  تابع للبند\n\nفقرة جديدة')
    expect(loose.map((b) => b.kind)).toEqual(['list', 'paragraph'])
    expect(loose[0]?.items?.map((i) => [i.direction, i.dir])).toEqual([
      ['rtl', 'rtl'],
      ['rtl', 'rtl'],
    ])
    expect(segmentMarkdownBlocks('- 123\n- 456')[0]?.items?.map((i) => [i.direction, i.dir])).toEqual([
      [null, 'auto'],
      [null, 'auto'],
    ])
  })

  test('TXT-21 table cells carry their own direction; the delimiter row is not a row; an empty cell and an escaped pipe are handled', () => {
    const table = segmentMarkdownBlocks(DOC)[5]!
    expect(table.rows?.map((row) => row.map((c) => [DOC.slice(c.start, c.end), c.direction, c.dir]))).toEqual([
      [
        ['الاسم', 'rtl', 'rtl'],
        ['Name', 'ltr', 'ltr'],
        ['123', null, 'rtl'],
      ],
      [
        ['أحمد', 'rtl', 'rtl'],
        ['Ahmed', 'ltr', 'ltr'],
        ['٤٥', null, 'rtl'],
      ],
    ])
    const odd = '| a \\| b |  | `كود` ثم نص |\n|-|-|-|\n| x | y'
    const rows = segmentMarkdownBlocks(odd)[0]?.rows
    expect(rows?.map((row) => row.map((c) => [odd.slice(c.start, c.end), c.direction]))).toEqual([
      [
        ['a \\| b', 'ltr'],
        ['', null],
        ['`كود` ثم نص', 'rtl'],
      ],
      [
        ['x', 'ltr'],
        ['y', 'ltr'],
      ],
    ])
  })

  test('TXT-22 edge cases: a fence inside a list item, an unclosed fence, ~~~ fences, a number that is not a list, hashes that are not a heading', () => {
    const inList = segmentMarkdownBlocks('- شغّل:\n  ```sh\n  npm test\n  ```\n  ثم راجع\n- done')
    expect(inList.map((b) => b.kind)).toEqual(['list'])
    expect(inList[0]?.items?.map((i) => i.direction)).toEqual(['rtl', 'ltr'])
    const code = segmentMarkdownBlocks('  - ```\n    hello world\n    ```\n  - ثم')
    expect(code[0]?.items?.map((i) => i.direction)).toEqual([null, 'rtl'])

    const unclosed = segmentMarkdownBlocks('نص\n```\nconst a = 1\n\nمازال كودًا')
    expect(unclosed.map((b) => [b.kind, b.direction])).toEqual([
      ['paragraph', 'rtl'],
      ['code', 'ltr'],
    ])
    expect(segmentMarkdownBlocks('~~~\n```\nx\n~~~\nبعد').map((b) => b.kind)).toEqual(['code', 'paragraph'])
    // «1986. » in the middle of a paragraph is text; «1. » would start a list.
    expect(segmentMarkdownBlocks('ولد عام\n1986. كانت سنة').map((b) => b.kind)).toEqual(['paragraph'])
    expect(segmentMarkdownBlocks('الخطوات:\n1. افتح').map((b) => b.kind)).toEqual(['paragraph', 'list'])
    expect(segmentMarkdownBlocks('#وسم\n####### سبعة').map((b) => b.kind)).toEqual(['paragraph'])
    expect(segmentMarkdownBlocks('```x``` نص').map((b) => [b.kind, b.direction])).toEqual([['paragraph', 'rtl']])
    expect(segmentMarkdownBlocks('* * *\n**غامق**\n-5 درجات').map((b) => [b.kind, b.direction])).toEqual([
      ['rule', null],
      ['paragraph', 'rtl'],
    ])
    expect(segmentMarkdownBlocks('')).toEqual([])
    expect(segmentMarkdownBlocks('\n\n  \n')).toEqual([])
  })

  test('TXT-23 strategy "dominant" lets the words of a complete block vote, with inline code left out; the default agrees with a stream', () => {
    const text = 'API هي واجهة برمجية\n\n`const الاسم = 1` is how you declare it'
    expect(segmentMarkdownBlocks(text).map((b) => b.direction)).toEqual(['ltr', 'ltr'])
    expect(segmentMarkdownBlocks(text, { strategy: 'dominant' }).map((b) => b.direction)).toEqual(['rtl', 'ltr'])
    expect(segmentMarkdownBlocks('- Sara حداد\n- Ali', { strategy: 'dominant' })[0]?.items?.map((i) => i.direction)).toEqual(['rtl', 'ltr'])
    expect(segmentMarkdownBlocks('123\n\nنص', { fallback: 'auto' }).map((b) => b.dir)).toEqual(['auto', 'rtl'])
    expect(segmentMarkdownBlocks('123\n\nنص', { fallback: 'ltr' }).map((b) => b.dir)).toEqual(['ltr', 'rtl'])
  })

  test('TXT-24 property (seed 555, 600 documents of plain paragraphs): each block is a paragraph whose direction is the first strong letter outside inline code (naive regex model)', () => {
    const rand = mulberry32(555)
    const words = ['مرحبا', 'بالعالم', 'هذا', 'نَصٌّ', 'hello', 'World', 'API', '`npm i`', '`كود`', '`x`', '123', '٤٥', '(', ')،', '—', '😀', 'ـ']
    for (let n = 0; n < 600; n++) {
      const paragraphs: string[] = []
      for (let p = 1 + Math.floor(rand() * 4); p > 0; p--) {
        const lines: string[] = []
        for (let l = 1 + Math.floor(rand() * 3); l > 0; l--) {
          const line: string[] = []
          for (let w = 1 + Math.floor(rand() * 6); w > 0; w--) line.push(pick(rand, words))
          // None of these words is a block marker, so every line is paragraph text.
          lines.push(line.join(' '))
        }
        paragraphs.push(lines.join('\n'))
      }
      const text = paragraphs.join('\n\n')
      const blocks = segmentMarkdownBlocks(text, { fallback: 'auto' })
      expect(blocks.map((b) => b.kind), JSON.stringify(text)).toEqual(paragraphs.map(() => 'paragraph'))
      expect(blocks.map((b) => text.slice(b.start, b.end))).toEqual(paragraphs)
      expect(blocks.map((b) => b.direction), JSON.stringify(text)).toEqual(paragraphs.map((p) => firstStrongDirection(p.replace(/`[^`]*`/g, ''))))
    }
  })
})

describe('graphemes', () => {
  test('TXT-25 corpus names and text-stress (needs-review; counts are ICU facts): the cluster count of all 168 strings', () => {
    expect(CORPUS).toHaveLength(168)
    for (const c of CORPUS) {
      expect(graphemeLength(c.text), c.id).toBe(c.graphemes)
      expect(graphemes(c.text).join(''), c.id).toBe(c.text)
      expect(c.text.length, c.id).toBe(c.utf16Length)
    }
  })

  test('TXT-26 the fallback segmenter agrees with Intl.Segmenter on the 168 corpus strings', () => {
    for (const c of CORPUS) expect(fallbackGraphemes(c.text), c.id).toEqual(graphemes(c.text))
  })

  test('TXT-27 property (seed 31337, 1500 strings): the fallback agrees with Intl.Segmenter over Arabic letters, tashkeel, tatweel, joiners, emoji sequences, flags, number signs and line breaks', () => {
    const rand = mulberry32(31337)
    const alphabet = [
      ...'ابتحسلامي', 'ل', 'ا', '\u064e', '\u064f', '\u0651', '\u0652', '\u0670', '\u0640', '\u0653', '\u200c', '\u200d', '\u200f', '\u061c',
      '😀', '👍', '\u{1f3fd}', '\ufe0f', '👨', '👩', '👧', '❤', '©',
      '\u{1f1ea}', '\u{1f1ec}', '\u{1f1f8}', '\u{1f1e6}',
      '\u0600', '\u06dd', '١', '2', 'a', 'Z', 'é', 'e', '\u0301', ' ', '\r', '\n', '\t', '\u00ad', '\ufeff', '\u2028',
    ]
    for (let n = 0; n < 1500; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 14); k > 0; k--) text += pick(rand, alphabet)
      expect(fallbackGraphemes(text), JSON.stringify(text)).toEqual(graphemes(text))
      expect(graphemeLength(text)).toBe(graphemes(text).length)
    }
  })

  test('TXT-28 what one reader-visible character is: a letter with its marks, a lam-alef is two, an emoji family is one, CR LF is one', () => {
    expect(graphemes('مُحَمَّد')).toEqual(['مُ', 'حَ', 'مَّ', 'د'])
    expect(graphemeLength('لا')).toBe(2)
    expect(graphemeLength('👨\u200d👩\u200d👧')).toBe(1)
    expect(graphemeLength('🇪🇬🇸🇦')).toBe(2)
    expect(graphemeLength('a\r\nb')).toBe(3)
    expect(graphemeLength('')).toBe(0)
    expect(graphemes('')).toEqual([])
    expect(graphemeLength('١٢٣ abc أحمد')).toBe(12)
    expect(graphemeLength('جميـــل')).toBe(7)
  })
})

describe('truncate', () => {
  test('TXT-29 corpus rule R-TYPE-003 (needs-review): for all 168 corpus strings and five limits, the result has at most n clusters and is a prefix cut on a cluster boundary, plus the ellipsis', () => {
    for (const c of CORPUS) {
      const clusters = graphemes(c.text)
      for (const n of [0, 1, 2, 5, 12]) {
        const out = truncate(c.text, n)
        expect(graphemeLength(out), `${c.id} n=${n}`).toBeLessThanOrEqual(n)
        if (clusters.length <= n) {
          expect(out, c.id).toBe(c.text)
          continue
        }
        if (n === 0) {
          expect(out).toBe('')
          continue
        }
        expect(out.endsWith('…'), `${c.id} n=${n}`).toBe(true)
        // Closers added for an isolate the cut left open are the only characters that are not from the text.
        const kept = out.slice(0, -1).replace(/[\u2069\u202c]+$/u, '')
        const boundaries = new Set<number>([0])
        let offset = 0
        for (const g of clusters) boundaries.add((offset += g.length))
        expect(c.text.startsWith(kept) || kept === '', `${c.id} n=${n} is a prefix`).toBe(true)
        if (c.text.startsWith(kept)) expect(boundaries.has(kept.length), `${c.id} n=${n} on a boundary`).toBe(true)
      }
    }
  })

  test('TXT-30 never between a letter and its tashkeel, never inside a surrogate pair or an emoji sequence', () => {
    expect(truncate('مُحَمَّد عبد الله', 3)).toBe('مُحَ…')
    expect(truncate('مُحَمَّد عبد الله', 6)).toBe('مُحَمَّد…')
    expect(truncate('😀😀😀😀', 3)).toBe('😀😀…')
    expect(truncate('أهلا 👨\u200d👩\u200d👧 بكم جميعًا', 7)).toBe('أهلا 👨\u200d👩\u200d👧…')
    expect(truncate('قِفْ\u0651\u0670 هنا يا صديقي', 3)).toBe('قِفْ\u0651\u0670…')
    for (let n = 0; n <= 20; n++) {
      const out = truncate('مُحَمَّدٌ رَسُولُ اللَّهِ ﷺ 👨\u200d👩\u200d👧🇪🇬', n)
      expect(/^[\u064b-\u065f\u0670]/u.test(out), String(n)).toBe(false)
      expect(/[\ud800-\udbff]$/u.test(out.replace(/…$/u, '')), String(n)).toBe(false)
      expect(/\u200d…$/u.test(out), String(n)).toBe(false)
    }
  })

  test('TXT-31 never inside a lam-alef: the cut moves back before the lam, with or without marks and for every alef form', () => {
    expect(truncate('السلام عليكم', 5)).toBe('الس…')
    expect(truncate('السلام عليكم', 6)).toBe('السلا…')
    expect(truncate('الأهلي والإسماعيلي', 3)).toBe('ا…')
    expect(truncate('لآلئ البحر', 2)).toBe('…')
    expect(truncate('سَلَامٌ عَلَيْكُمْ', 3)).toBe('سَ…')
    for (let n = 1; n < 12; n++) {
      const kept = truncate('كلام الإسلام والآلام بلا لأي', n).replace(/…$/u, '')
      expect(/ل[\u064b-\u065f]*$/u.test(kept) && /^[\u064b-\u065f]*[اأإآٱ]/u.test('كلام الإسلام والآلام بلا لأي'.slice(kept.length)), `n=${n} «${kept}»`).toBe(false)
    }
  })

  test('TXT-32 an isolate or embedding the cut would leave open is closed before the ellipsis; what was unbalanced before is left alone', () => {
    const text = 'قال \u2067مرحبا بالعالم\u2069 ثم مضى'
    const out = truncate(text, 9)
    expect(out).toBe('قال \u2067مر\u2069…')
    expect(scanBidiControls(out).unbalanced).toBe(false)
    expect(graphemeLength(out)).toBeLessThanOrEqual(9)
    expect(scanBidiControls(truncate('\u202bنص \u2066LTR here\u2069 طويل جدًا\u202c والباقي', 8)).unbalanced).toBe(false)
    // Keeping the end: the closers whose openers were cut away go too.
    const tail = truncate(text, 9, { position: 'start' })
    expect(tail).toBe('…ثم مضى')
    expect(scanBidiControls(tail).unbalanced).toBe(false)
    // Already unbalanced: not truncation's job (sanitizeForDisplay does that).
    expect(truncate('سامي\u202e الحلبي الطويل', 6)).toBe('سامي\u202e…')
  })

  test('TXT-33 options: position middle and start, a word boundary, another ellipsis; whitespace next to the ellipsis is dropped', () => {
    expect(truncate('report-final-2026.pdf', 12, { position: 'middle' })).toBe('report…6.pdf')
    expect(truncate('تقرير نهائي ٢٠٢٦.pdf', 10, { position: 'start' })).toBe('…٢٠٢٦.pdf')
    expect(truncate('تقرير نهائي ٢٠٢٦.pdf', 11, { position: 'start' })).toBe('…ي ٢٠٢٦.pdf')
    expect(truncate('محمد عبد الرحمن إبراهيم', 14, { boundary: 'word' })).toBe('محمد عبد…')
    expect(truncate('محمد عبد الرحمن إبراهيم', 14)).toBe('محمد عبد الرح…')
    expect(truncate('محمد عبد الرحمن', 6)).toBe('محمد…')
    expect(truncate('محمد عبد الرحمن', 9, { ellipsis: '...' })).toBe('محمد ع...')
    expect(truncate('محمد عبد الرحمن', 5, { ellipsis: '' })).toBe('محمد')
    expect(truncate('abcdef', 2, { ellipsis: '...' })).toBe('..')
  })

  test('TXT-34 text that fits is returned as it is, and a bad limit is an error with a code and a fix', () => {
    const name = 'مُحَمَّد'
    expect(truncate(name, 4)).toBe(name)
    expect(truncate(name, 400)).toBe(name)
    expect(truncate('', 0)).toBe('')
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '5' as unknown as number]) expect(errorCode(() => truncate(name, bad)), String(bad)).toBe('text/invalid-max')
    try {
      truncate(name, -1)
    } catch (e) {
      expect((e as TextError).fix.ar).toContain('truncate(text, 24)')
      expect((e as TextError).message).toContain('[text/invalid-max]')
    }
  })

  test('TXT-35 property (seed 808, 800 strings × limits): the result fits, keeps whole clusters, and is at most two clusters shorter than the naive longest prefix', () => {
    const rand = mulberry32(808)
    const alphabet = [...'ابتحسلمنهوي', 'ل', 'ا', 'أ', '\u064e', '\u0651', '\u0640', ' ', ' ', '😀', '👨\u200d👩\u200d👧', 'a', 'b', '1', '٢']
    for (let n = 0; n < 800; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 30); k > 0; k--) text += pick(rand, alphabet)
      const clusters = graphemes(text)
      const max = Math.floor(rand() * 12)
      const out = truncate(text, max)
      expect(graphemeLength(out), JSON.stringify(text)).toBeLessThanOrEqual(max)
      if (clusters.length <= max) {
        expect(out).toBe(text)
        continue
      }
      if (max === 0) continue
      const kept = out.slice(0, -1)
      expect(text.startsWith(kept), JSON.stringify([text, max, out])).toBe(true)
      const keptClusters = graphemes(kept)
      expect(keptClusters).toEqual(clusters.slice(0, keptClusters.length))
      // Naive model: the first max-1 clusters. We may give up one for a lam-alef and any trailing whitespace.
      const naive = clusters.slice(0, max - 1)
      let slack = 1
      for (let k = naive.length - 1; k >= 0 && /^\s+$/u.test(naive[k] as string); k--) slack++
      if (naive.length >= 2 && /^\s+$/u.test(naive[naive.length - 2] as string)) slack++
      expect(keptClusters.length, JSON.stringify([text, max, out])).toBeGreaterThanOrEqual(naive.length - slack - 1)
    }
  })
})

describe('tatweel', () => {
  test('TXT-36 stripTatweel gives a view without kashida; keepEdges keeps the tatweel that is spelling: «هـ», «الـ», «ـة»', () => {
    expect(stripTatweel('جمـــيل')).toBe('جميل')
    expect(stripTatweel('مـحـمـد')).toBe('محمد')
    expect(stripTatweel('١٤٤٦ هـ')).toBe('١٤٤٦ ه')
    expect(stripTatweel('جمـــيل ١٤٤٦ هـ الـ ـة مَـدّ', { keepEdges: true })).toBe('جميل ١٤٤٦ هـ الـ ـة مَدّ')
    expect(stripTatweel('ــــ', { keepEdges: true })).toBe('')
    const plain = 'محمد Khaled 123'
    expect(stripTatweel(plain)).toBe(plain)
    expect(TATWEEL).toBe('\u0640')
  })

  test('TXT-37 kashidaPoints: only between two joined letters, after the marks of the first, never in lam-alef, «الله» or a two-letter word', () => {
    const at = (text: string) => kashidaPoints(text).map((p) => `${text.slice(0, p.index)}|${text.slice(p.index)}:${p.priority}`)
    expect(at('جميل')).toEqual(['ج|ميل:1', 'جم|يل:1', 'جمي|ل:2'])
    expect(at('سلام')).toEqual(['س|لام:3'])
    expect(at('دار')).toEqual([]) // د and ا do not join forward
    expect(at('من')).toEqual([]) // two letters
    expect(at('الله')).toEqual([])
    expect(at('بالله')).toEqual([])
    expect(at('مَدْرَسَة')).toEqual(['مَ|دْرَسَة:1', 'مَدْرَسَ|ة:3'])
    expect(at('جمـيل')).toEqual(['ج|مـيل:1', 'جم|ـيل:4', 'جمـ|يل:4', 'جمـي|ل:2'])
    expect(at('hello 123 😀')).toEqual([])
    expect(at('')).toEqual([])
  })

  test('TXT-38 insertKashida stretches at the best points, one per word per round, and is off unless called', () => {
    expect(insertKashida('مستشفى جميل', 0)).toBe('مستشفى جميل')
    expect(insertKashida('مستشفى جميل', 1)).toBe('مسـتشفى جميل')
    expect(insertKashida('مستشفى جميل', 2)).toBe('مسـتشفى جميـل')
    expect(insertKashida('مستشفى جميل', 3)).toBe('مســتشفى جميـل')
    expect(insertKashida('دار ورد', 5)).toBe('دار ورد')
    expect(insertKashida('hello', 3)).toBe('hello')
    expect(errorCode(() => insertKashida('جميل', -1))).toBe('text/invalid-count')
    expect(errorCode(() => insertKashida('جميل', 1.5))).toBe('text/invalid-count')
  })

  test('TXT-39 property (seed 64, 600 strings): removing the tatweels of insertKashida gives back the text, the count is exact wherever a point exists, and letters keep their order', () => {
    const rand = mulberry32(64)
    const alphabet = [...'ابتجحدرسصطعفقكلمنهوي', 'ة', 'ى', 'أ', '\u064e', '\u0651', ' ', ' ', 'a', '١']
    let stretched = 0
    for (let n = 0; n < 600; n++) {
      let text = ''
      for (let k = Math.floor(rand() * 20); k > 0; k--) text += pick(rand, alphabet)
      const count = Math.floor(rand() * 6)
      const out = insertKashida(text, count)
      expect(stripTatweel(out), JSON.stringify(text)).toBe(text)
      const added = out.length - text.length
      const points = kashidaPoints(text)
      expect(added, JSON.stringify(text)).toBe(points.length > 0 ? count : 0)
      if (added > 0) stretched++
      // A tatweel never lands between a letter and its mark, nor between lam and alef.
      expect(/\u0640[\u064b-\u065f]/u.test(out), JSON.stringify(out)).toBe(false)
      expect(/ل[\u064b-\u065f]*\u0640+[\u064b-\u065f]*[اأإآ]/u.test(out), JSON.stringify(out)).toBe(false)
    }
    expect(stretched).toBeGreaterThan(200)
  })
})
