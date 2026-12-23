// @hayzo/arabic/text — adversarial cases added in review: truncation against bidi controls, «الله» inside longer
// words, a hostile alphabet for the streaming detector, empty input, long input. Unit tests under node.
// Evidence level: unit-verified only.
import { describe, expect, test } from 'vitest'
import { scanBidiControls } from '../security'
import {
  createStreamDirection,
  detectDirection,
  firstStrongDirection,
  graphemeLength,
  graphemes,
  insertKashida,
  kashidaPoints,
  segmentMarkdownBlocks,
  stripTatweel,
  truncate,
  type StreamBlock,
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

const RLI = '\u2067'
const LRI = '\u2066'
const FSI = '\u2068'
const PDI = '\u2069'
const RLE = '\u202b'
const LRE = '\u202a'
const PDF = '\u202c'
const RLO = '\u202e'

describe('text — review', () => {
  test('TXT-40 an embedding that only the PDI of its isolate was closing stays closed when the cut removes the isolate opener', () => {
    // UAX #9 X6a: the PDI ends the RLE too. Keeping «RLE xyz PDI» without the RLI leaves an orphan PDI; dropping
    // the PDI alone would leave the RLE open and reorder whatever follows the truncated text.
    const text = `${RLI}abc def ghi jkl ${RLE}xyz${PDI}`
    expect(scanBidiControls(text).unbalanced).toBe(false)
    const fromStart = truncate(text, 6, { position: 'start' })
    expect(fromStart).toBe(`…${RLE}xyz${PDF}`)
    expect(scanBidiControls(fromStart).unbalanced).toBe(false)

    // The same through the middle cut, and with an override inside the isolate.
    const long = `abcdef ${FSI}ghijklmnop ${RLO}qr${PDI}`
    const middle = truncate(long, 9, { position: 'middle' })
    expect(middle).toBe(`abcd…${RLO}qr${PDF}`)
    expect(scanBidiControls(middle).unbalanced).toBe(false)
    // When the opener survives the cut, its PDI keeps closing both and nothing is added.
    expect(truncate(`ab ${FSI}cdefghijklmnop ${RLO}qr${PDI}`, 9, { position: 'middle' })).toBe(`ab ${FSI}…${RLO}qr${PDI}`)

    // Two embeddings ended by one PDI get two PDFs, and the result still fits.
    const two = `${LRI}abcdefghij${RLE}k${LRE}l${PDI}`
    for (let max = 0; max <= 8; max++) {
      const out = truncate(two, max, { position: 'start' })
      expect(scanBidiControls(out).unbalanced, `max ${max}: ${JSON.stringify(out)}`).toBe(false)
      expect(graphemeLength(out), `max ${max}`).toBeLessThanOrEqual(max)
    }
  })

  test('TXT-41 property (seed 99, 2500 strings with bidi controls, emoji sequences, lam-alef and marks × three positions × two boundaries): the result fits, text that was balanced stays balanced, and truncating again changes nothing', () => {
    const rand = mulberry32(99)
    const parts = ['م', 'ر', 'ح', 'ب', 'ا', 'لا', 'لَا', 'a', 'b', ' ', ' ', '\u064e', '\u0651', '😀', '👨\u200d👩\u200d👧', RLI, LRI, FSI, PDI, RLE, LRE, PDF, RLO, '\u200f', '\n', '🇪🇬', '\u0640', '\u200c', '\u200d']
    let checked = 0
    for (let n = 0; n < 2500; n++) {
      let text = ''
      for (let k = 0, len = 1 + Math.floor(rand() * 18); k < len; k++) text += parts[Math.floor(rand() * parts.length)] as string
      const wasBalanced = !scanBidiControls(text).unbalanced
      for (const position of ['end', 'start', 'middle'] as const) {
        for (const boundary of ['grapheme', 'word'] as const) {
          const max = Math.floor(rand() * 12)
          const out = truncate(text, max, { position, boundary })
          const where = `${position}/${boundary} max ${max}: ${JSON.stringify(text)} → ${JSON.stringify(out)}`
          expect(graphemeLength(out), where).toBeLessThanOrEqual(max)
          if (wasBalanced) expect(scanBidiControls(out).unbalanced, where).toBe(false)
          expect(truncate(out, max, { position, boundary }), where).toBe(out)
          checked++
        }
      }
    }
    expect(checked).toBe(15000)
  })

  test('TXT-42 no tatweel enters «الله» when it is part of a longer word: عبدالله، اللهم، وبعبدالله stretch elsewhere or not at all', () => {
    for (const word of ['عبدالله', 'اللهم', 'وبعبدالله', 'لعبدالله', 'جادالله', 'عَبْدُاللَّهِ', 'بسم الله', 'ما شاء الله']) {
      for (let count = 1; count <= 6; count++) {
        const stretched = insertKashida(word, count)
        // The three letters of «لله» after the alef are still adjacent (marks allowed, tatweel not).
        expect(/\u0627[\u064b-\u0652\u0670]*\u0644[\u064b-\u0652\u0670]*\u0644[\u064b-\u0652\u0670]*\u0647/u.test(stretched), `${word} + ${count}: ${stretched}`).toBe(true)
        expect(stripTatweel(stretched), `${word} + ${count}`).toBe(word)
      }
    }
    // The rest of the word still has its points: «عبدالله» stretches between ع and ب, «اللهم» before the meem.
    expect(insertKashida('عبدالله', 1)).toBe('عـبدالله')
    expect(kashidaPoints('اللهم')).toEqual([{ index: 4, priority: 1 }])
    // The short forms are left alone entirely, as before.
    for (const word of ['الله', 'لله', 'بالله', 'والله', 'تالله']) expect(kashidaPoints(word), word).toEqual([])
  })

  test('TXT-43 property (seed 424242, 2000 documents over a hostile alphabet, chunks of 1 to 4 units): the stream ends with the blocks of the whole text, and on the way no block changes kind, start or direction, loses an item or a cell, or reopens', () => {
    const pieces = ['مرحبا', 'hello', ' ', ' ', '\n', '\n', '\n\n', '\r\n', '\r', '- ', '* ', '+ ', '1. ', '2) ', '10. ', '# ', '## ', '> ', '| ', '|', ' | ', '---', '|---|---|', '```', '```js', '~~~', '`', '``', '\\', '😀', '١٢', '12', '.', ')', '  ', '    ', '\t', 'ب', 'x', '***', '___', '- - -', ':', '-', '#', '>', 'שלום', '\u200f', '\u064e']
    const rand = mulberry32(424242)
    const canonical = (value: unknown): string =>
      JSON.stringify(value, (_key, x: unknown) => {
        if (x === null) return 'undetermined'
        if (typeof x !== 'object' || Array.isArray(x)) return x
        const entries = Object.entries(x as Record<string, unknown>).filter(([k]) => k !== 'index' && k !== 'closed')
        return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)))
      })
    for (let n = 0; n < 2000; n++) {
      let doc = ''
      for (let k = 0, len = 1 + Math.floor(rand() * 14); k < len; k++) doc += pieces[Math.floor(rand() * pieces.length)] as string
      const whole = segmentMarkdownBlocks(doc)
      const stream = createStreamDirection()
      let previous: StreamBlock[] = []
      let at = 0
      while (at < doc.length) {
        const step = 1 + Math.floor(rand() * 4)
        stream.push(doc.slice(at, at + step))
        at += step
        const now = stream.blocks
        const where = `${JSON.stringify(doc)} at ${at}`
        expect(now.length, where).toBeGreaterThanOrEqual(previous.length)
        for (let k = 0; k < previous.length; k++) {
          const a = previous[k] as StreamBlock
          const b = now[k] as StreamBlock
          expect([b.kind, b.start, b.index], where).toEqual([a.kind, a.start, a.index])
          expect(b.end, where).toBeGreaterThanOrEqual(a.end)
          if (a.direction !== 'undetermined') expect(b.direction, where).toBe(a.direction)
          if (a.closed) expect(b, where).toEqual(a)
          const itemsA = a.items ?? []
          const itemsB = b.items ?? []
          expect(itemsB.length, where).toBeGreaterThanOrEqual(itemsA.length)
          itemsA.forEach((item, m) => {
            if (item.direction !== 'undetermined') expect(itemsB[m]?.direction, where).toBe(item.direction)
          })
          const rowsA = a.rows ?? []
          const rowsB = b.rows ?? []
          expect(rowsB.length, where).toBeGreaterThanOrEqual(rowsA.length)
          rowsA.forEach((row, m) => {
            expect((rowsB[m] ?? []).length, where).toBeGreaterThanOrEqual(row.length)
            row.forEach((cell, c) => {
              if (cell.direction !== 'undetermined') expect(rowsB[m]?.[c]?.direction, where).toBe(cell.direction)
            })
          })
        }
        previous = now
      }
      stream.end()
      expect(canonical(stream.blocks), JSON.stringify(doc)).toBe(canonical(whole))
      // Blocks are in order, inside the text, and do not overlap.
      let end = 0
      for (const block of whole) {
        expect(block.start >= end && block.end >= block.start && block.end <= doc.length, JSON.stringify(doc)).toBe(true)
        end = block.end
      }
    }
  })

  test('TXT-44 empty and whitespace-only input: no direction, no blocks, nothing to cut, nothing to stretch — and no throw', () => {
    for (const text of ['', ' ', '\n', ' \t\r\n ', '\u00a0', '\u3000']) {
      expect(detectDirection(text), JSON.stringify(text)).toBeNull()
      expect(detectDirection(text, { strategy: 'first-strong' }), JSON.stringify(text)).toBeNull()
      expect(firstStrongDirection(text), JSON.stringify(text)).toBeNull()
      expect(kashidaPoints(text), JSON.stringify(text)).toEqual([])
      expect(insertKashida(text, 5), JSON.stringify(text)).toBe(text)
      expect(stripTatweel(text), JSON.stringify(text)).toBe(text)
      expect(truncate(text, graphemeLength(text)), JSON.stringify(text)).toBe(text)
    }
    // Spaces, tabs and line ends make a blank line in Markdown: no block at all.
    for (const text of ['', ' ', '\n', ' \t\r\n ']) {
      expect(segmentMarkdownBlocks(text), JSON.stringify(text)).toEqual([])
      const stream = createStreamDirection()
      expect(stream.push(text), JSON.stringify(text)).toEqual({ direction: 'undetermined', dir: 'auto', index: -1, kind: null })
      expect(stream.end().index, JSON.stringify(text)).toBe(-1)
      expect(stream.blocks, JSON.stringify(text)).toEqual([])
    }
    // A no-break or ideographic space is a character of a paragraph (as in CommonMark): one block, no direction.
    for (const text of ['\u00a0', '\u3000']) {
      expect(segmentMarkdownBlocks(text), JSON.stringify(text)).toEqual([{ kind: 'paragraph', start: 0, end: 1, direction: null, dir: 'auto' }])
      expect(createStreamDirection().push(text), JSON.stringify(text)).toEqual({ direction: 'undetermined', dir: 'auto', index: 0, kind: 'paragraph' })
    }
    expect(graphemeLength('')).toBe(0)
    expect(graphemes('')).toEqual([])
    expect(truncate('', 0)).toBe('')
    expect(truncate('مرحبا', 0)).toBe('')
    // A lone surrogate is one cluster and survives a cut around it.
    expect(graphemeLength('\ud83d')).toBe(1)
    expect(truncate('ab\ud83dcd', 4)).toBe('ab\ud83d…')
  })

  test('TXT-45 right-to-left and left-to-right are treated alike: the first strong character latches either way, and neither side is ever taken back', () => {
    const cases: Array<[string[], 'rtl' | 'ltr']> = [
      [['12 ', '— ', 'مرحبا', ' hello', ' world', ' again'], 'rtl'],
      [['12 ', '— ', 'hello', ' مرحبا', ' بكم', ' جميعا'], 'ltr'],
      [['١٢ ', '(', 'שלום', ') abc'], 'rtl'],
      [['۱۲ ', '(', 'abc', ') שלום'], 'ltr'],
    ]
    for (const [chunks, expected] of cases) {
      const stream = createStreamDirection()
      const seen: string[] = []
      for (const chunk of chunks) seen.push(stream.push(chunk).direction)
      const firstDecided = seen.findIndex((d) => d !== 'undetermined')
      expect(firstDecided, chunks.join('')).toBe(2)
      expect(seen.slice(firstDecided), chunks.join('')).toEqual(seen.slice(firstDecided).map(() => expected))
      expect(stream.end().direction).toBe(expected)
      expect(firstStrongDirection(chunks.join(''))).toBe(expected)
    }
  })

  test('TXT-46 budget: 200 000 single-character chunks, and a cut and a count on 1.1 million characters — each under 5 s', () => {
    const text = 'مُحَمَّدٌ رَسُولُ اللهِ '.repeat(50000)
    let t0 = performance.now()
    const stream = createStreamDirection()
    for (let i = 0; i < 200000; i++) stream.push(text.charAt(i))
    expect(stream.end().direction).toBe('rtl')
    expect(performance.now() - t0).toBeLessThan(5000)

    t0 = performance.now()
    expect(truncate(text, 9)).toBe('مُحَمَّدٌ رَسُو…')
    expect(performance.now() - t0).toBeLessThan(5000)

    t0 = performance.now()
    expect(graphemeLength(text)).toBe(50000 * 15)
    expect(performance.now() - t0).toBeLessThan(5000)
  })
})
