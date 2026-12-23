/**
 * @hayzo/arabic/bidi against the research corpus (prefix UBA): fixture sets mixed-direction (86 cases,
 * confidence "verified") and the four bidi cases of text-stress (confidence "needs-review").
 * The expectations were computed by the corpus's own UAX #9 reference; this engine was written independently.
 */
import { describe, expect, test } from 'vitest'
import { MIXED_DIRECTION, MIXED_DIRECTION_CONFIDENCE, TEXT_STRESS_BIDI, TEXT_STRESS_CONFIDENCE, type FixtureResult, type FixtureRun } from './fixtures/corpus.fixture'
import { bidiClass, detectPunctuationDrift, detectReorderedDigitGroups, isolate, reorderVisual, resolveLevels } from './index'

/** Classes rule X9 removes; the corpus leaves such characters out of the visual order. */
const REMOVED_BY_X9 = new Set(['LRE', 'RLE', 'LRO', 'RLO', 'PDF', 'BN'])

interface Described {
  paragraphLevel: number
  levels: number[]
  visualOrder: number[]
  visualRuns: FixtureRun[]
  mirrored: number[]
}

/**
 * Resolves `text` and reports it the way the corpus does: per code point, for the code points listed in
 * `keep` only (re-based onto them), with visual runs as maximal stretches of consecutive logical indexes.
 */
function describeText(text: string, direction: 'ltr' | 'rtl' | 'auto', keep?: number[]): Described {
  const resolved = resolveLevels(text, direction)
  const offsetToIndex = new Map<number, number>()
  const cpLevels: number[] = []
  const cps: number[] = []
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!
    offsetToIndex.set(i, cps.length)
    cps.push(cp)
    cpLevels.push(resolved.levels[i]!)
    i += cp > 0xffff ? 2 : 1
  }
  const kept = keep ?? cps.map((_, i) => i)
  const rebased = new Map(kept.map((index, k) => [index, k]))
  const plain = reorderVisual(text, resolved)
  const mirroredText = reorderVisual(text, resolved, { mirror: true })
  const order: number[] = []
  const mirrored: number[] = []
  for (let v = 0; v < plain.visualToLogical.length; v++) {
    const index = offsetToIndex.get(plain.visualToLogical[v]!)
    if (index === undefined) continue
    if (REMOVED_BY_X9.has(bidiClass(String.fromCodePoint(cps[index]!)))) continue
    const k = rebased.get(index)
    if (k === undefined) continue
    order.push(k)
    if (plain.text.codePointAt(v) !== mirroredText.text.codePointAt(v)) mirrored.push(k)
  }
  const levels = kept.map((index) => cpLevels[index]!)
  const visualRuns: FixtureRun[] = []
  for (let k = 0; k < order.length; ) {
    let end = k
    let step = 0
    if (k + 1 < order.length && Math.abs(order[k + 1]! - order[k]!) === 1) {
      step = order[k + 1]! - order[k]!
      end = k + 1
      while (end + 1 < order.length && order[end + 1]! - order[end]! === step) end++
    }
    const from = Math.min(order[k]!, order[end]!)
    const to = Math.max(order[k]!, order[end]!)
    visualRuns.push([from, to + 1, step === 1 ? 'ltr' : step === -1 ? 'rtl' : levels[order[k]!]! % 2 ? 'rtl' : 'ltr'])
    k = end + 1
  }
  return { paragraphLevel: resolved.paragraphLevel, levels, visualOrder: order, visualRuns, mirrored: mirrored.sort((a, b) => a - b) }
}

const sameAs = (actual: Described, expected: FixtureResult) =>
  actual.paragraphLevel === expected.paragraphLevel &&
  actual.levels.join() === expected.levels.join() &&
  actual.visualOrder.join() === expected.visualOrder.join() &&
  JSON.stringify(actual.visualRuns) === JSON.stringify(expected.visualRuns) &&
  actual.mirrored.join() === expected.mirrored.join()

describe('corpus fixture mixed-direction', () => {
  test('UBA-50 all 86 bare strings resolve to the corpus levels, visual order, visual runs and mirrored characters', () => {
    expect(MIXED_DIRECTION_CONFIDENCE).toBe('verified')
    expect(MIXED_DIRECTION).toHaveLength(86)
    const failed: string[] = []
    for (const c of MIXED_DIRECTION) {
      const actual = describeText(c.text, c.paragraphDirection)
      if (!sameAs(actual, c.plain)) failed.push(c.id)
      expect(actual, c.id).toEqual(c.plain)
    }
    expect(failed).toEqual([])
  })

  test('UBA-51 all 68 isolated variants (each island wrapped with isolate()) resolve to the corpus result', () => {
    const withIslands = MIXED_DIRECTION.filter((c) => c.isolated !== null)
    expect(withIslands).toHaveLength(68)
    let differing = 0
    for (const c of withIslands) {
      const cps = [...c.text]
      let text = ''
      const keep: number[] = []
      let count = 0
      let at = 0
      for (const [from, to, direction] of c.islands) {
        for (; at < from; at++) {
          text += cps[at]
          keep.push(count++)
        }
        // isolate() adds one initiator and one PDI around the island.
        text += isolate(cps.slice(from, to).join(''), direction)
        count++
        for (; at < to; at++) keep.push(count++)
        count++
      }
      for (; at < cps.length; at++) {
        text += cps[at]
        keep.push(count++)
      }
      const actual = describeText(text, c.paragraphDirection, keep)
      expect(actual, c.id).toEqual(c.isolated)
      // plainMatchesIsolated is the corpus's "the bare string is displayed wrongly" flag.
      const plain = describeText(c.text, c.paragraphDirection)
      const same = plain.levels.join() === actual.levels.join() && plain.visualOrder.join() === actual.visualOrder.join()
      expect(same, c.id).toBe(c.plainMatchesIsolated)
      if (!same) differing++
    }
    expect(differing).toBe(34)
  })

  test('UBA-52 neither detector reports anything on the 34 strings the corpus marks as displayed correctly', () => {
    const correct = MIXED_DIRECTION.filter((c) => c.tags.includes('plain-is-correct'))
    expect(correct).toHaveLength(34)
    for (const c of correct) {
      expect(detectPunctuationDrift(c.text, c.paragraphDirection), c.id).toEqual([])
      expect(detectReorderedDigitGroups(c.text, c.paragraphDirection), c.id).toEqual([])
    }
  })

  test('UBA-53 detectReorderedDigitGroups reports exactly the corpus cases tagged ascii-space-groups, each with a verified fix', () => {
    const reported = MIXED_DIRECTION.filter((c) => detectReorderedDigitGroups(c.text, c.paragraphDirection).length > 0)
    expect(reported.map((c) => c.id)).toEqual(MIXED_DIRECTION.filter((c) => c.tags.includes('ascii-space-groups')).map((c) => c.id))
    expect(reported.map((c) => c.id)).toEqual(['MX-054', 'MX-060', 'MX-061', 'MX-062'])
    for (const c of reported) {
      for (const finding of detectReorderedDigitGroups(c.text, c.paragraphDirection)) {
        expect(finding.fix?.kind, c.id).toBe('no-break-space')
        const repaired = c.text.slice(0, finding.fix!.start) + finding.fix!.replacement + c.text.slice(finding.fix!.end)
        expect(detectReorderedDigitGroups(repaired, c.paragraphDirection), c.id).toEqual([])
      }
    }
    // The same numbers joined with U+00A0 / U+202F are in the corpus too and are not reported.
    for (const c of MIXED_DIRECTION.filter((x) => x.tags.includes('nbsp-groups') || x.tags.includes('nnbsp-groups'))) {
      expect(detectReorderedDigitGroups(c.text, c.paragraphDirection, { separators: 'any' }), c.id).toEqual([])
    }
  })

  test('UBA-54 detectPunctuationDrift reports 20 corpus strings: 19 the corpus marks as displayed wrongly, and the «%50» workaround', () => {
    const reported = MIXED_DIRECTION.filter((c) => detectPunctuationDrift(c.text, c.paragraphDirection).length > 0)
    expect(reported.map((c) => c.id)).toEqual([
      'MX-010', 'MX-018', 'MX-027', 'MX-034', 'MX-035', 'MX-038', 'MX-039', 'MX-041', 'MX-043', 'MX-045',
      'MX-053', 'MX-060', 'MX-065', 'MX-066', 'MX-073', 'MX-076', 'MX-086', 'MX-087', 'MX-088', 'MX-091',
    ])
    expect(reported.filter((c) => c.tags.includes('plain-is-wrong'))).toHaveLength(reported.length - 1)
    expect(reported.find((c) => !c.tags.includes('plain-is-wrong'))?.id).toBe('MX-039')
    // Every finding carries a verified isolate; applying it removes the finding.
    for (const c of reported) {
      const findings = detectPunctuationDrift(c.text, c.paragraphDirection)
      expect(findings, c.id).toHaveLength(1)
      const fix = findings[0]!.fix
      expect(fix, c.id).not.toBeNull()
      const repaired = c.text.slice(0, fix!.start) + fix!.replacement + c.text.slice(fix!.end)
      expect(detectPunctuationDrift(repaired, c.paragraphDirection), c.id).toEqual([])
    }
  })
})

describe('corpus fixture text-stress (needs-review)', () => {
  test('UBA-55 the 4 spoofing strings are drawn in an LTR paragraph as the corpus records', () => {
    expect(TEXT_STRESS_CONFIDENCE).toBe('needs-review')
    expect(TEXT_STRESS_BIDI).toHaveLength(4)
    for (const c of TEXT_STRESS_BIDI) {
      const text = String.fromCodePoint(...c.codePoints)
      const actual = describeText(text, 'ltr')
      const runs = actual.visualRuns.map(([from, to, direction]) => ({ codePoints: c.codePoints.slice(from, to), direction }))
      expect(runs, c.id).toEqual(c.asDisplayedInLtr)
    }
  })
})
