#!/usr/bin/env node
// Generator for the Unicode character tables used by @hayzo/arabic/bidi and @hayzo/arabic/shaping.
//
//   HAYZO_UCD=<dir with UCD files> HAYZO_KB=<corpus data dir> node knowledge/compile/unicode.mjs
//
// Emits (deterministically, byte for byte from the same inputs):
//   packages/arabic/src/generated/bidi-data.ts      Bidi_Class, Bidi_Paired_Bracket (+ canonical equivalents), Bidi_Mirroring_Glyph
//   packages/arabic/src/generated/shaping-data.ts   Joining_Type, contextual presentation forms, lam-alef ligatures
//   packages/arabic/src/bidi/fixtures/conformance-sample.fixture.ts   (tests only) a fixed sample of the Unicode
//                                                    conformance data, so the suite runs without the 15 MB of files
//   packages/arabic/src/bidi/fixtures/corpus.fixture.ts               (tests only) the corpus fixture sets
//                                                    mixed-direction and the bidi cases of text-stress
//
// Inputs
//   HAYZO_UCD  A directory holding the Unicode Character Database files of ONE version, flat or in the
//              UCD layout (extracted/…): DerivedBidiClass.txt, BidiBrackets.txt, BidiMirroring.txt,
//              UnicodeData.txt, DerivedJoiningType.txt, BidiTest.txt, BidiCharacterTest.txt (the two test
//              files must have the sha256 the corpus records). The UCD is not part of the corpus and is never
//              committed: download it to a scratch directory. unicode.org publishes the files at
//              https://www.unicode.org/Public/<version>/ucd/ ; the same files are mirrored by the Unicode
//              Consortium at
//              https://raw.githubusercontent.com/unicode-org/unicodetools/main/unicodetools/data/ucd/<version>/
//   HAYZO_KB   The research corpus data directory (default ./knowledge/data). Read from it:
//              fixtures/unicode-bidi-conformance.json — pins the UCD version (and the hashes of the two test
//              files) the corpus fixtures were computed with; the generator refuses any other version;
//              fixtures/mixed-direction.json and fixtures/text-stress.json — copied into the test fixture.
//
// Options
//   --check    Do not write; exit 1 if the files on disk differ from what would be generated.
//
// Plain Node, no dependencies. No network access.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/unicode.mjs'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT_DIR = path.join(ROOT, 'packages', 'arabic', 'src', 'generated')
const FIXTURE_DIR = path.join(ROOT, 'packages', 'arabic', 'src', 'bidi', 'fixtures')
/** Every Nth data line of each conformance file goes into the committed sample. */
const CHARACTER_TEST_STEP = 97
const CLASS_TEST_STEP = 499

function fail(message) {
  process.stderr.write(`unicode.mjs: ${message}\n`)
  process.exit(1)
}

const ucdDir = process.env.HAYZO_UCD
if (!ucdDir) fail('set HAYZO_UCD to a directory holding the UCD files (see the header of this script).')
const kbDir = process.env.HAYZO_KB ?? path.join(ROOT, 'knowledge', 'data')

function ucdFile(name) {
  for (const candidate of [path.join(ucdDir, name), path.join(ucdDir, 'extracted', name)]) {
    if (fs.existsSync(candidate)) return fs.readFileSync(candidate, 'utf8')
  }
  return fail(`UCD file ${name} not found under ${ucdDir}`)
}

function versionOf(text, name) {
  const m = new RegExp(`^# ${name}-(\\d+\\.\\d+\\.\\d+)\\.txt`).exec(text)
  if (!m) fail(`${name}.txt has no version line`)
  return m[1]
}

// ---------------------------------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------------------------------

const BIDI_CLASSES = ['L', 'R', 'AL', 'EN', 'ES', 'ET', 'AN', 'CS', 'NSM', 'BN', 'B', 'S', 'WS', 'ON', 'LRE', 'LRO', 'RLE', 'RLO', 'PDF', 'LRI', 'RLI', 'FSI', 'PDI']
const BIDI_LONG = {
  Left_To_Right: 'L', Right_To_Left: 'R', Arabic_Letter: 'AL', European_Number: 'EN', European_Separator: 'ES',
  European_Terminator: 'ET', Arabic_Number: 'AN', Common_Separator: 'CS', Nonspacing_Mark: 'NSM',
  Boundary_Neutral: 'BN', Paragraph_Separator: 'B', Segment_Separator: 'S', White_Space: 'WS', Other_Neutral: 'ON',
  Left_To_Right_Embedding: 'LRE', Left_To_Right_Override: 'LRO', Right_To_Left_Embedding: 'RLE',
  Right_To_Left_Override: 'RLO', Pop_Directional_Format: 'PDF', Left_To_Right_Isolate: 'LRI',
  Right_To_Left_Isolate: 'RLI', First_Strong_Isolate: 'FSI', Pop_Directional_Isolate: 'PDI',
}
const JOINING_TYPES = ['U', 'R', 'D', 'C', 'T', 'L']
const JOINING_LONG = { Non_Joining: 'U', Right_Joining: 'R', Dual_Joining: 'D', Join_Causing: 'C', Transparent: 'T', Left_Joining: 'L' }

/** Reads a "range ; value" property file with @missing defaults into one byte per code point. */
function readProperty(text, values, long) {
  const table = new Uint8Array(0x110000)
  const index = (name) => {
    const short = long[name] ?? name
    const i = values.indexOf(short)
    if (i < 0) fail(`unknown property value ${name}`)
    return i
  }
  const lines = text.split('\n')
  // Defaults first, in file order (later @missing lines are more specific), then explicit assignments.
  for (const line of lines) {
    const m = /^# @missing: ([0-9A-F]+)\.\.([0-9A-F]+); (\w+)/.exec(line)
    if (m) table.fill(index(m[3]), parseInt(m[1], 16), parseInt(m[2], 16) + 1)
  }
  for (const line of lines) {
    const m = /^([0-9A-F]+)(?:\.\.([0-9A-F]+))?\s*;\s*(\w+)/.exec(line)
    if (m) table.fill(index(m[3]), parseInt(m[1], 16), parseInt(m[2] ?? m[1], 16) + 1)
  }
  return table
}

const bidiClassText = ucdFile('DerivedBidiClass.txt')
const bracketsText = ucdFile('BidiBrackets.txt')
const mirroringText = ucdFile('BidiMirroring.txt')
const joiningText = ucdFile('DerivedJoiningType.txt')
const unicodeData = ucdFile('UnicodeData.txt')

const version = versionOf(bidiClassText, 'DerivedBidiClass')
for (const [text, name] of [[bracketsText, 'BidiBrackets'], [mirroringText, 'BidiMirroring'], [joiningText, 'DerivedJoiningType']]) {
  const v = versionOf(text, name)
  if (v !== version) fail(`${name}.txt is version ${v} but DerivedBidiClass.txt is ${version}: mixed UCD directory`)
}

// The corpus pins the UCD version its bidi fixtures were computed with.
const conformancePath = path.join(kbDir, 'fixtures', 'unicode-bidi-conformance.json')
if (!fs.existsSync(conformancePath)) fail(`corpus fixture not found: ${conformancePath} (set HAYZO_KB)`)
const conformance = JSON.parse(fs.readFileSync(conformancePath, 'utf8'))
const corpusVersion = conformance.provenance.sources.find((s) => s.name === 'Unicode Character Database')?.version
if (corpusVersion !== version) fail(`corpus fixtures use UCD ${corpusVersion}; HAYZO_UCD holds ${version}`)
const corpusConfidence = conformance.provenance.confidence

const bidiClass = readProperty(bidiClassText, BIDI_CLASSES, BIDI_LONG)
const joiningType = readProperty(joiningText, JOINING_TYPES, JOINING_LONG)

// UnicodeData: canonical singleton decompositions (for BD16 bracket equivalence) and <isolated>/<final>/
// <initial>/<medial> compatibility decompositions (presentation forms).
const canonicalSingleton = new Map()
const contextual = [] // { cp, form, target: number[] }
// Canonical decompositions into a letter + U+0653 MADDAH ABOVE / U+0654 HAMZA ABOVE / U+0655 HAMZA BELOW
// (آ أ ؤ إ ئ …): text in NFD spells these letters with a combining mark that shaping must not treat as tashkeel.
const hamzaCompositions = [] // [base, mark, composed]
for (const line of unicodeData.split('\n')) {
  const f = line.split(';')
  if (f.length < 6 || f[5] === '') continue
  const cp = parseInt(f[0], 16)
  const m = /^(?:<(\w+)> )?([0-9A-F ]+)$/.exec(f[5])
  if (!m) continue
  const target = m[2].split(' ').map((h) => parseInt(h, 16))
  if (m[1] === undefined) {
    if (target.length === 1) canonicalSingleton.set(cp, target[0])
    else if (target.length === 2 && target[1] >= 0x0653 && target[1] <= 0x0655) hamzaCompositions.push([target[0], target[1], cp])
  } else if (['isolated', 'final', 'initial', 'medial'].includes(m[1])) {
    contextual.push({ cp, form: m[1], target })
  }
}

// Bracket pairs (BidiBrackets.txt): opening → closing.
const bracketPairs = []
const bracketChars = new Set()
for (const line of bracketsText.split('\n')) {
  const m = /^([0-9A-F]+);\s*([0-9A-F]+);\s*([oc])/.exec(line)
  if (!m) continue
  const a = parseInt(m[1], 16)
  const b = parseInt(m[2], 16)
  bracketChars.add(a)
  if (m[3] === 'o') bracketPairs.push([a, b])
}
bracketPairs.sort((x, y) => x[0] - y[0])
for (const [o, c] of bracketPairs) if (!bracketChars.has(c)) fail(`bracket ${o.toString(16)} closes with an unknown ${c.toString(16)}`)
// Canonical equivalents among bracket characters (U+2329/U+232A ≡ U+3008/U+3009).
const bracketCanonical = [...bracketChars].filter((cp) => canonicalSingleton.has(cp)).sort((a, b) => a - b)
  .map((cp) => [cp, canonicalSingleton.get(cp)])

// Mirroring pairs (BidiMirroring.txt). The property is symmetric; verified here.
const mirror = new Map()
for (const line of mirroringText.split('\n')) {
  const m = /^([0-9A-F]+);\s*([0-9A-F]+)/.exec(line)
  if (m) mirror.set(parseInt(m[1], 16), parseInt(m[2], 16))
}
const mirrorPairs = []
for (const [a, b] of mirror) {
  if (mirror.get(b) !== a) fail(`mirroring is not symmetric at ${a.toString(16)}`)
  if (a < b) mirrorPairs.push([a, b])
}
mirrorPairs.sort((x, y) => x[0] - y[0])

// Presentation forms. Single-letter forms: base → [isolated, final, initial, medial] (0 = none).
// Forms-B (U+FE70–FEFF) wins over Forms-A (U+FB50–FDFF) if both encode the same base and position.
const FORM_INDEX = { isolated: 0, final: 1, initial: 2, medial: 3 }
const isFormsB = (cp) => cp >= 0xfe70 && cp <= 0xfeff
const isFormsA = (cp) => cp >= 0xfb50 && cp <= 0xfdff
const letterForms = new Map()
const lamAlef = new Map() // alef code point → [isolated, final]
for (const { cp, form, target } of contextual) {
  if (!isFormsA(cp) && !isFormsB(cp)) continue
  if (target.length === 1) {
    const base = target[0]
    const row = letterForms.get(base) ?? [0, 0, 0, 0]
    const i = FORM_INDEX[form]
    if (row[i] === 0 || (isFormsB(cp) && !isFormsB(row[i]))) row[i] = cp
    letterForms.set(base, row)
  } else if (target.length === 2 && target[0] === 0x0644 && isFormsB(cp) && (form === 'isolated' || form === 'final')) {
    const row = lamAlef.get(target[1]) ?? [0, 0]
    row[form === 'isolated' ? 0 : 1] = cp
    lamAlef.set(target[1], row)
  }
}
for (const [alef, row] of lamAlef) if (row[0] === 0 || row[1] === 0) fail(`lam-alef ligature for ${alef.toString(16)} is incomplete`)
// A presentation form must agree with the letter's Joining_Type: R letters have no initial/medial, U letters only isolated.
for (const [base, row] of letterForms) {
  const jt = JOINING_TYPES[joiningType[base]]
  if (jt === 'R' && (row[2] !== 0 || row[3] !== 0)) fail(`right-joining ${base.toString(16)} has initial/medial forms`)
  if (jt === 'U' && (row[1] !== 0 || row[2] !== 0 || row[3] !== 0)) fail(`non-joining ${base.toString(16)} has joined forms`)
}

hamzaCompositions.sort((a, b) => a[0] - b[0] || a[1] - b[1])
if (hamzaCompositions.length === 0) fail('UnicodeData.txt has no canonical decomposition with U+0653..U+0655')

// ---------------------------------------------------------------------------------------------------
// Encode
// ---------------------------------------------------------------------------------------------------

/** Run-length encoding of a per-code-point table: one upper-case letter per value, then the run length in base 36 (lower case). */
function encodeRuns(table) {
  let out = ''
  let runs = 0
  let start = 0
  for (let cp = 1; cp <= 0x110000; cp++) {
    if (cp === 0x110000 || table[cp] !== table[start]) {
      out += String.fromCharCode(65 + table[start]) + (cp - start).toString(36)
      runs++
      start = cp
    }
  }
  return { text: out, runs }
}

const hex = (cp) => cp.toString(16).toUpperCase()
const encodePairs = (pairs) => pairs.map(([a, b]) => `${hex(a)}:${hex(b)}`).join(',')

/** Breaks a long string literal into lines of at most `width` characters joined with +. */
function literal(text, width = 120) {
  const parts = []
  for (let i = 0; i < text.length; i += width) parts.push(`  '${text.slice(i, i + width)}'`)
  return parts.length === 0 ? "  ''" : parts.join(' +\n')
}

const header = (title, files) => `// GENERATED FILE — do not edit by hand. Regenerate with:
//   HAYZO_UCD=<UCD ${version} directory> HAYZO_KB=<corpus data directory> node ${GENERATOR}
//
// ${title}
// Unicode version: ${version}
// Source files (Unicode Character Database ${version}, Unicode License V3, © Unicode, Inc.):
${files.map((f) => `//   ${f}`).join('\n')}
// Corpus: commit ${CORPUS_COMMIT}, fixtures/unicode-bidi-conformance.json pins UCD ${corpusVersion} (confidence: ${corpusConfidence}).
// Generator: ${GENERATOR}
// Confidence: these are normative Unicode properties copied without interpretation; there is no per-entry
// confidence in the source. Nothing here is region-specific.
`

const bidiRuns = encodeRuns(bidiClass)
const bidiOut = `${header('Bidi_Class, Bidi_Paired_Bracket, canonical equivalents of bracket characters, Bidi_Mirroring_Glyph.', [
  'extracted/DerivedBidiClass.txt',
  'BidiBrackets.txt',
  'BidiMirroring.txt',
  'UnicodeData.txt (canonical singleton decompositions of bracket characters only)',
])}
/** Version of the Unicode Character Database these tables were generated from. */
export const UNICODE_VERSION = '${version}'

/** Bidi_Class short names; the index is the class id used by BIDI_CLASS_RUNS. */
export const BIDI_CLASS_NAMES = [${BIDI_CLASSES.map((c) => `'${c}'`).join(', ')}] as const

/**
 * Bidi_Class of every code point U+0000..U+10FFFF as ${bidiRuns.runs} runs: an upper-case letter (A = id 0, B = id 1, …)
 * followed by the run length in base 36.
 */
export const BIDI_CLASS_RUNS =
${literal(bidiRuns.text)}

/** Bidi_Paired_Bracket: ${bracketPairs.length} pairs "OPEN:CLOSE" (hex). */
export const BIDI_BRACKET_PAIRS =
${literal(encodePairs(bracketPairs))}

/** Bracket characters with a canonical singleton decomposition, "CHAR:EQUIVALENT" (hex) — UAX #9 BD16. */
export const BIDI_BRACKET_CANONICAL =
${literal(encodePairs(bracketCanonical))}

/** Bidi_Mirroring_Glyph: ${mirrorPairs.length} symmetric pairs "A:B" (hex), each listed once with A < B. */
export const BIDI_MIRROR_PAIRS =
${literal(encodePairs(mirrorPairs))}
`

const joiningRuns = encodeRuns(joiningType)
const formRows = [...letterForms].sort((a, b) => a[0] - b[0])
const lamAlefRows = [...lamAlef].sort((a, b) => a[0] - b[0])
const shapingOut = `${header('Joining_Type, Arabic contextual presentation forms (single letters) and lam-alef ligatures.', [
  'extracted/DerivedJoiningType.txt',
  'UnicodeData.txt (<isolated>, <final>, <initial>, <medial> compatibility decompositions in U+FB50–FDFF and U+FE70–FEFF;',
  '                 canonical decompositions into a letter + U+0653, U+0654 or U+0655)',
])}
/** Version of the Unicode Character Database these tables were generated from. */
export const UNICODE_VERSION = '${version}'

/** Joining_Type short names; the index is the id used by JOINING_TYPE_RUNS. */
export const JOINING_TYPE_NAMES = [${JOINING_TYPES.map((c) => `'${c}'`).join(', ')}] as const

/**
 * Joining_Type of every code point as ${joiningRuns.runs} runs: an upper-case letter (A = id 0, …) followed by the
 * run length in base 36.
 */
export const JOINING_TYPE_RUNS =
${literal(joiningRuns.text)}

/**
 * Contextual forms of ${formRows.length} letters: "BASE:ISOLATED,FINAL,INITIAL,MEDIAL" (hex, empty = the form is not encoded),
 * rows separated by ";". Forms in U+FE70–FEFF are Arabic Presentation Forms-B; forms in U+FB50–FDFF are Forms-A.
 */
export const PRESENTATION_FORMS =
${literal(formRows.map(([base, row]) => `${hex(base)}:${row.map((cp) => (cp === 0 ? '' : hex(cp))).join(',')}`).join(';'))}

/** Lam-alef ligatures (Forms-B): "ALEF:ISOLATED,FINAL" (hex) for U+0644 followed by ALEF, rows separated by ";". */
export const LAM_ALEF_LIGATURES =
${literal(lamAlefRows.map(([alef, row]) => `${hex(alef)}:${hex(row[0])},${hex(row[1])}`).join(';'))}

/**
 * Canonical compositions of a letter with U+0653 MADDAH ABOVE, U+0654 HAMZA ABOVE or U+0655 HAMZA BELOW:
 * ${hamzaCompositions.length} rows "BASE:MARK:COMPOSED" (hex) separated by ";" — how decomposed text (NFD) spells آ أ ؤ إ ئ.
 */
export const HAMZA_COMPOSITIONS =
${literal(hamzaCompositions.map(([base, mark, composed]) => `${hex(base)}:${hex(mark)}:${hex(composed)}`).join(';'))}
`

// ---------------------------------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------------------------------

/** Reads one of the two conformance files and checks it against the hash recorded in the corpus. */
function conformanceFile(name) {
  const text = ucdFile(name)
  const recorded = conformance.data.cases.find((c) => c.input.file === name)
  if (!recorded) fail(`corpus fixture does not list ${name}`)
  const sha256 = crypto.createHash('sha256').update(text).digest('hex')
  if (sha256 !== recorded.input.sha256) fail(`${name}: sha256 ${sha256} differs from the corpus (${recorded.input.sha256})`)
  return { text, sha256, cases: recorded.expected.cases }
}

const characterTest = conformanceFile('BidiCharacterTest.txt')
const classTest = conformanceFile('BidiTest.txt')

// BidiCharacterTest: every Nth data line.
const characterSample = characterTest.text.split('\n').filter((line) => line !== '' && !line.startsWith('#'))
  .filter((_, i) => i % CHARACTER_TEST_STEP === 0)

// BidiTest: every Nth data line, each with the @Levels / @Reorder lines in force.
const classSample = []
let classCases = 0
{
  let levelsLine = ''
  let reorderLine = ''
  let emittedLevels = ''
  let emittedReorder = ''
  let n = 0
  for (const line of classTest.text.split('\n')) {
    if (line === '' || line.startsWith('#')) continue
    if (line.startsWith('@Levels:')) levelsLine = line.replace(/\s+/g, ' ').trim()
    else if (line.startsWith('@Reorder:')) reorderLine = line.replace(/\s+/g, ' ').trim()
    else if (!line.startsWith('@') && n++ % CLASS_TEST_STEP === 0) {
      if (levelsLine !== emittedLevels) classSample.push((emittedLevels = levelsLine))
      if (reorderLine !== emittedReorder || classSample[classSample.length - 1] === levelsLine) classSample.push((emittedReorder = reorderLine))
      classSample.push(line.trim())
      const bits = Number(line.split(';')[1])
      classCases += (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1)
    }
  }
}

const templateLines = (lines) => {
  const text = lines.join('\n')
  if (/[`\\]|\$\{/.test(text)) fail('conformance sample holds a character that cannot go in a template literal')
  return '`\n' + text + '\n`'
}

const sampleOut = `// GENERATED FILE — do not edit by hand. Regenerate with:
//   HAYZO_UCD=<UCD ${version} directory> HAYZO_KB=<corpus data directory> node ${GENERATOR}
//
// TEST DATA ONLY: imported by packages/arabic/src/bidi/*.test.ts, never by runtime code.
// A fixed sample of the Unicode Bidirectional Algorithm conformance tests, Unicode ${version}:
//   BidiCharacterTest.txt  sha256 ${characterTest.sha256}  (every ${CHARACTER_TEST_STEP}th data line: ${characterSample.length} of ${characterTest.cases} cases)
//   BidiTest.txt           sha256 ${classTest.sha256}  (every ${CLASS_TEST_STEP}th data line: ${classCases} of ${classTest.cases} cases)
// Corpus: commit ${CORPUS_COMMIT}, fixtures/unicode-bidi-conformance.json (confidence: ${corpusConfidence}) records the hashes and case counts.
// Generator: ${GENERATOR}
//
// The data lines are copied unmodified from the Unicode Character Database.
// © 2026 Unicode®, Inc. Unicode and the Unicode Logo are registered trademarks of Unicode, Inc. in the U.S. and
// other countries. For terms of use and license, see https://www.unicode.org/terms_of_use.html (Unicode License V3).

/** Number of cases in the full files, from the corpus. */
export const FULL_CASES = { BidiCharacterTest: ${characterTest.cases}, BidiTest: ${classTest.cases} } as const

/** Number of cases in the samples below. */
export const SAMPLE_CASES = { BidiCharacterTest: ${characterSample.length}, BidiTest: ${classCases} } as const

/** Lines of BidiCharacterTest.txt: code points;paragraph direction;paragraph level;levels;visual order. */
export const BIDI_CHARACTER_TEST_SAMPLE = ${templateLines(characterSample)}

/** Lines of BidiTest.txt with the @Levels and @Reorder lines that apply to them. */
export const BIDI_TEST_SAMPLE = ${templateLines(classSample)}
`

// Corpus fixtures, reduced to what the bidi tests read.
const readFixture = (id) => {
  const file = path.join(kbDir, 'fixtures', `${id}.json`)
  if (!fs.existsSync(file)) fail(`corpus fixture not found: ${file}`)
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}
const mixed = readFixture('mixed-direction')
const stress = readFixture('text-stress')
const describeResult = (r) => r && {
  paragraphLevel: r.paragraphLevel,
  levels: r.levels,
  visualOrder: r.visualOrder,
  visualRuns: r.visualRuns.map((run) => [run.from, run.to, run.direction]),
  mirrored: r.mirrored ?? [],
}
const mixedCases = mixed.data.cases.map((c) => ({
  id: c.id,
  text: c.input.text,
  paragraphDirection: c.input.paragraphDirection,
  islands: (c.input.islands ?? []).map((island) => [island.from, island.to, island.direction]),
  plain: describeResult(c.expected.plain),
  isolated: describeResult(c.expected.isolated) ?? null,
  plainMatchesIsolated: c.expected.plainMatchesIsolated ?? null,
  tags: c.tags,
}))
const stressCases = stress.data.cases.filter((c) => c.expected?.asDisplayedInLtr).map((c) => ({
  id: c.id,
  codePoints: c.input.codePoints.map((u) => parseInt(u.slice(2), 16)),
  asDisplayedInLtr: c.expected.asDisplayedInLtr.map((run) => ({
    codePoints: [...run.text].map((ch) => ch.codePointAt(0)),
    direction: run.direction,
  })),
}))
const jsonRows = (rows) => '[\n' + rows.map((row) => `  ${JSON.stringify(row)},`).join('\n') + '\n]'
const corpusOut = `// GENERATED FILE — do not edit by hand. Regenerate with:
//   HAYZO_UCD=<UCD ${version} directory> HAYZO_KB=<corpus data directory> node ${GENERATOR}
//
// TEST DATA ONLY: imported by packages/arabic/src/bidi/*.test.ts, never by runtime code.
// Source files (research corpus, commit ${CORPUS_COMMIT}):
//   fixtures/mixed-direction.json — ${mixedCases.length} cases, confidence: ${mixed.provenance.confidence}. Levels and orders were computed by the
//     corpus's own UAX #9 reference with UCD ${version}. Which substrings are "islands" is the researcher's judgment
//     and is marked NEEDS REVIEW in the corpus; the computed levels and orders are not.
//   fixtures/text-stress.json — the ${stressCases.length} cases that carry asDisplayedInLtr, confidence: ${stress.provenance.confidence} (NEEDS REVIEW).
//     Stored as code points because the strings hold directional control characters.
// Generator: ${GENERATOR}
// Indexes are code-point indexes, as in the corpus.

export type FixtureRun = [from: number, to: number, direction: 'ltr' | 'rtl']

export interface FixtureResult {
  paragraphLevel: number
  levels: number[]
  visualOrder: number[]
  visualRuns: FixtureRun[]
  mirrored: number[]
}

export interface MixedDirectionCase {
  id: string
  text: string
  paragraphDirection: 'ltr' | 'rtl' | 'auto'
  islands: FixtureRun[]
  plain: FixtureResult
  isolated: FixtureResult | null
  plainMatchesIsolated: boolean | null
  tags: string[]
}

export interface TextStressCase {
  id: string
  codePoints: number[]
  asDisplayedInLtr: Array<{ codePoints: number[]; direction: 'ltr' | 'rtl' }>
}

export const MIXED_DIRECTION_CONFIDENCE = '${mixed.provenance.confidence}'
export const TEXT_STRESS_CONFIDENCE = '${stress.provenance.confidence}'

export const MIXED_DIRECTION: MixedDirectionCase[] = ${jsonRows(mixedCases)}

export const TEXT_STRESS_BIDI: TextStressCase[] = ${jsonRows(stressCases)}
`

const outputs = [
  [path.join(OUT_DIR, 'bidi-data.ts'), bidiOut],
  [path.join(OUT_DIR, 'shaping-data.ts'), shapingOut],
  [path.join(FIXTURE_DIR, 'conformance-sample.fixture.ts'), sampleOut],
  [path.join(FIXTURE_DIR, 'corpus.fixture.ts'), corpusOut],
]

if (process.argv.includes('--check')) {
  let stale = false
  for (const [file, content] of outputs) {
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
    if (current !== content) {
      stale = true
      process.stderr.write(`stale: ${path.relative(ROOT, file)}\n`)
    }
  }
  process.exit(stale ? 1 : 0)
}

for (const [file, content] of outputs) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  process.stdout.write(`wrote ${path.relative(ROOT, file)} (${content.length} bytes)\n`)
}
process.stdout.write(
  `UCD ${version}: ${bidiRuns.runs} bidi runs, ${bracketPairs.length} bracket pairs, ${mirrorPairs.length} mirror pairs, ` +
    `${joiningRuns.runs} joining runs, ${formRows.length} letters with forms, ${lamAlefRows.length} lam-alef ligatures, ` +
    `${hamzaCompositions.length} hamza compositions\n`,
)
