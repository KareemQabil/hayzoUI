/**
 * @hayzo/arabic/bidi against the Unicode conformance data (prefix UBA).
 *
 * Always run: a fixed sample of BidiCharacterTest.txt and BidiTest.txt (Unicode 18.0.0) committed as
 * fixtures/conformance-sample.fixture.ts.
 * Run on request: the complete files, when HAYZO_UCD points at a directory that holds them (they are 15 MB and
 * stay upstream): `HAYZO_UCD=<dir> pnpm exec vitest run packages/arabic/src/bidi/conformance.test.ts`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import { runCharacterTest, runClassTest } from './conformance-harness'
import { BIDI_CHARACTER_TEST_SAMPLE, BIDI_TEST_SAMPLE, FULL_CASES, SAMPLE_CASES } from './fixtures/conformance-sample.fixture'

describe('Unicode conformance data, committed sample', () => {
  test('UBA-40 every sampled case of BidiCharacterTest.txt passes: levels, paragraph level and visual order', () => {
    const result = runCharacterTest(BIDI_CHARACTER_TEST_SAMPLE.split('\n'))
    expect(result.examples).toEqual([])
    expect(result).toEqual({ cases: SAMPLE_CASES.BidiCharacterTest, failures: 0, examples: [] })
    expect(result.cases).toBe(946)
  })

  test('UBA-41 every sampled case of BidiTest.txt passes in each paragraph direction it lists', () => {
    const result = runClassTest(BIDI_TEST_SAMPLE.split('\n'))
    expect(result.examples).toEqual([])
    expect(result).toEqual({ cases: SAMPLE_CASES.BidiTest, failures: 0, examples: [] })
    expect(result.cases).toBe(1562)
  })

  test('UBA-42 the harness is not vacuous: a wrong level, a wrong order and a wrong paragraph level are each reported', () => {
    // Correct line: Arabic then Latin in an RTL paragraph.
    expect(runCharacterTest(['0627 0628 0020 0061 0062;1;1;1 1 1 2 2;3 4 2 1 0'])).toEqual({ cases: 1, failures: 0, examples: [] })
    expect(runCharacterTest(['0627 0628 0020 0061 0062;1;1;1 1 1 2 1;3 4 2 1 0']).failures).toBe(1)
    expect(runCharacterTest(['0627 0628 0020 0061 0062;1;1;1 1 1 2 2;4 3 2 1 0']).failures).toBe(1)
    expect(runCharacterTest(['0627 0628 0020 0061 0062;1;0;1 1 1 2 2;3 4 2 1 0']).failures).toBe(1)
    expect(runClassTest(['@Levels: 1 1 2', '@Reorder: 2 1 0', 'R WS L; 4'])).toEqual({ cases: 1, failures: 0, examples: [] })
    expect(runClassTest(['@Levels: 1 1 1', '@Reorder: 2 1 0', 'R WS L; 4']).failures).toBe(1)
    expect(runClassTest(['@Levels: 1 1 2', '@Reorder: 0 1 2', 'R WS L; 7']).failures).toBe(3)
  })
})

const ucd = process.env.HAYZO_UCD
const find = (name: string): string | null => {
  if (!ucd) return null
  for (const candidate of [path.join(ucd, name), path.join(ucd, 'extracted', name)]) if (fs.existsSync(candidate)) return candidate
  return null
}
const characterFile = find('BidiCharacterTest.txt')
const classFile = find('BidiTest.txt')

describe('Unicode conformance data, complete files (only when HAYZO_UCD is set)', () => {
  test.runIf(characterFile !== null)('UBA-43 all 91 707 cases of BidiCharacterTest.txt pass', () => {
    const result = runCharacterTest(fs.readFileSync(characterFile!, 'utf8').split('\n'))
    expect(result).toEqual({ cases: FULL_CASES.BidiCharacterTest, failures: 0, examples: [] })
  })

  test.runIf(classFile !== null)('UBA-44 all 770 241 cases of BidiTest.txt pass', { timeout: 300_000 }, () => {
    const result = runClassTest(fs.readFileSync(classFile!, 'utf8').split('\n'))
    expect(result).toEqual({ cases: FULL_CASES.BidiTest, failures: 0, examples: [] })
  })
})
