// Test harness for the Unicode conformance data (BidiTest.txt, BidiCharacterTest.txt). Not part of the public API:
// it is imported by the tests only. It drives the public functions resolveLevels and reorderVisual.
import { reorderVisual } from './reorder'
import { resolveLevels } from './resolve'
import type { ParagraphDirection } from './errors'

/** One representative character per Bidi_Class, for the class-based BidiTest.txt. None is a bracket. */
export const REPRESENTATIVE: Record<string, number> = {
  L: 0x0061, R: 0x05d0, AL: 0x0627, EN: 0x0031, ES: 0x002b, ET: 0x0024, AN: 0x0661, CS: 0x002c, NSM: 0x0300, BN: 0x00ad,
  B: 0x2029, S: 0x0009, WS: 0x0020, ON: 0x0021, LRE: 0x202a, LRO: 0x202d, RLE: 0x202b, RLO: 0x202e, PDF: 0x202c,
  LRI: 0x2066, RLI: 0x2067, FSI: 0x2068, PDI: 0x2069,
}

export interface ConformanceResult {
  cases: number
  failures: number
  /** First failures, for the report. */
  examples: string[]
}

function check(cps: number[], direction: ParagraphDirection, expectedLevels: string[], expectedOrder: number[], expectedParagraphLevel: number | null): string | null {
  const text = String.fromCodePoint(...cps)
  const resolved = resolveLevels(text, { paragraphDirection: direction })
  if (expectedParagraphLevel !== null && resolved.paragraphLevel !== expectedParagraphLevel) {
    return `paragraph level ${resolved.paragraphLevel}, expected ${expectedParagraphLevel}`
  }
  // Code-unit results → code-point results.
  const offsetToIndex = new Map<number, number>()
  const levels: number[] = []
  for (let i = 0, n = 0; i < text.length; n++) {
    offsetToIndex.set(i, n)
    levels.push(resolved.levels[i]!)
    i += text.codePointAt(i)! > 0xffff ? 2 : 1
  }
  if (levels.length !== expectedLevels.length) return `got ${levels.length} levels, expected ${expectedLevels.length}`
  for (let i = 0; i < levels.length; i++) {
    if (expectedLevels[i] !== 'x' && Number(expectedLevels[i]) !== levels[i]) return `levels ${levels.join(' ')}, expected ${expectedLevels.join(' ')}`
  }
  const visual = reorderVisual(text, resolved, { separators: 'reorder' })
  const order: number[] = []
  for (const offset of visual.visualToLogical) {
    const index = offsetToIndex.get(offset)
    if (index !== undefined && expectedLevels[index] !== 'x') order.push(index)
  }
  if (order.join(' ') !== expectedOrder.join(' ')) return `order ${order.join(' ')}, expected ${expectedOrder.join(' ')}`
  return null
}

const DIRECTIONS: ParagraphDirection[] = ['ltr', 'rtl', 'auto']

/** Runs lines of BidiCharacterTest.txt: `code points;direction;paragraph level;levels;order`. */
export function runCharacterTest(lines: Iterable<string>): ConformanceResult {
  const result: ConformanceResult = { cases: 0, failures: 0, examples: [] }
  for (const raw of lines) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const fields = line.split(';')
    const cps = fields[0]!.trim().split(/\s+/).map((h) => parseInt(h, 16))
    const direction = DIRECTIONS[Number(fields[1])]!
    const expectedLevels = fields[3]!.trim().split(/\s+/)
    const expectedOrder = fields[4]!.trim() === '' ? [] : fields[4]!.trim().split(/\s+/).map(Number)
    result.cases++
    const failure = check(cps, direction, expectedLevels, expectedOrder, Number(fields[2]))
    if (failure !== null) {
      result.failures++
      if (result.examples.length < 5) result.examples.push(`${line} → ${failure}`)
    }
  }
  return result
}

/**
 * Runs lines of BidiTest.txt: `@Levels:` and `@Reorder:` set the expectation for the data lines after them;
 * a data line is `classes; bitset` (1 auto, 2 LTR, 4 RTL). One case per data line and paragraph direction.
 */
export function runClassTest(lines: Iterable<string>): ConformanceResult {
  const result: ConformanceResult = { cases: 0, failures: 0, examples: [] }
  let expectedLevels: string[] = []
  let expectedOrder: number[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    if (line.startsWith('@Levels:')) {
      expectedLevels = line.slice(8).trim().split(/\s+/)
      continue
    }
    if (line.startsWith('@Reorder:')) {
      const rest = line.slice(9).trim()
      expectedOrder = rest === '' ? [] : rest.split(/\s+/).map(Number)
      continue
    }
    if (line.startsWith('@')) continue
    const [classes, bits] = line.split(';')
    const cps = classes!.trim().split(/\s+/).map((name) => {
      const cp = REPRESENTATIVE[name]
      if (cp === undefined) throw new Error(`BidiTest: unknown class ${name}`)
      return cp
    })
    const bitset = Number(bits)
    for (const [bit, direction] of [[1, 'auto'], [2, 'ltr'], [4, 'rtl']] as const) {
      if ((bitset & bit) === 0) continue
      result.cases++
      const failure = check(cps, direction, expectedLevels, expectedOrder, null)
      if (failure !== null) {
        result.failures++
        if (result.examples.length < 5) result.examples.push(`${line} [${direction}] → ${failure}`)
      }
    }
  }
  return result
}
