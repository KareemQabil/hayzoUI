#!/usr/bin/env node
/**
 * knowledge/compile/iban.mjs — compiles the IBAN records of the research corpus into a small runtime table
 * for @hayzo/arabic/iban.
 *
 * Plain Node, no dependencies, deterministic output (no dates, no host paths in the emitted file).
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/iban.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/iban.mjs --check  # exit 1 when the file is stale
 *
 * The corpus root is `process.env.HAYZO_KB`, or `./knowledge/data` when the variable is not set.
 *
 * Emits
 *   packages/arabic/src/generated/iban.ts   length, per-position character classes, segments and example per country
 *
 * Every country the corpus has an IBAN record for is written, each with the confidence of its record. EG and SA
 * are the supported regions of this release (`supported: true`). A record marked needs-review stays marked.
 * Nothing is invented: a country without a length in the corpus (DZ) is written without one, and a shape this
 * script does not understand makes it fail.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/iban.mjs'
const SUPPORTED = ['EG', 'SA']
const LEADING_SEGMENTS = ['countryCode', 'checkDigits']
const BBAN_SEGMENTS = ['bankCode', 'branchCode', 'accountNumber', 'nationalCheckDigits']
const SEGMENT_NAMES = [...LEADING_SEGMENTS, ...BBAN_SEGMENTS]

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const kbRoot = path.resolve(process.env.HAYZO_KB ?? path.join(repoRoot, 'knowledge', 'data'))
const check = process.argv.includes('--check')

function fail(message) {
  console.error(`iban.mjs: ${message}`)
  process.exit(1)
}
function must(condition, message) {
  if (!condition) fail(message)
}

const sourceHashes = []
function read(rel) {
  const file = path.join(kbRoot, rel)
  if (!fs.existsSync(file)) fail(`corpus file not found: ${rel} (corpus root: ${kbRoot}). Set HAYZO_KB to the corpus "data" folder.`)
  const bytes = fs.readFileSync(file)
  const json = JSON.parse(bytes.toString('utf8'))
  must(json.provenance && json.data, `${rel}: not a corpus record (no provenance/data)`)
  sourceHashes.push({ rel: `data/${rel}`, sha: crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16) })
  return json
}

const lit = (value) => JSON.stringify(value)

/** ISO 7064 MOD 97-10 over the rearranged IBAN, with BigInt: independent of the runtime implementation. */
function mod97(iban) {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  const numeric = [...rearranged].map((c) => (/[0-9]/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('')
  return Number(BigInt(numeric) % 97n)
}

/** "^SA[0-9]{2}[0-9]{2}[A-Z0-9]{18}$" → one SWIFT class letter per position: n digits, a letters, c either. */
function classesOf(rel, country, pattern) {
  must(pattern.startsWith(`^${country}`) && pattern.endsWith('$'), `${rel}: pattern ${pattern} is not anchored on the country code`)
  let rest = pattern.slice(1 + country.length, -1)
  let classes = 'aa'
  while (rest !== '') {
    const m = /^\[(0-9|A-Z|A-Z0-9)\]\{(\d+)\}/.exec(rest)
    must(m, `${rel}: pattern ${pattern} has a part this compiler does not understand: ${rest}`)
    classes += { '0-9': 'n', 'A-Z': 'a', 'A-Z0-9': 'c' }[m[1]].repeat(Number(m[2]))
    rest = rest.slice(m[0].length)
  }
  return classes
}

function classMatches(cls, ch) {
  return cls === 'n' ? /[0-9]/.test(ch) : cls === 'a' ? /[A-Z]/.test(ch) : /[A-Z0-9]/.test(ch)
}

const dir = path.join(kbRoot, 'finance', 'iban')
must(fs.existsSync(dir), `corpus folder not found: finance/iban (corpus root: ${kbRoot}). Set HAYZO_KB to the corpus "data" folder.`)
const countries = []
const upstream = new Set()

for (const file of fs.readdirSync(dir).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort()) {
  const rel = `finance/iban/${file}`
  const record = read(rel)
  const d = record.data
  const country = file.slice(0, 2)
  must(d.region === country && d.dataset === 'iban', `${rel}: region/dataset mismatch`)
  must(['verified', 'needs-review', 'unverified'].includes(record.provenance.confidence), `${rel}: confidence`)
  must(d.structure?.checksum?.algorithm === 'ISO 7064 MOD 97-10', `${rel}: checksum algorithm is not ISO 7064 MOD 97-10`)
  for (const s of record.provenance.sources) upstream.add(`${s.name} ${s.version} (${s.license})`)

  const registered = (d.claims ?? []).find((c) => c.key === 'swiftRegistered')
  must(registered && typeof registered.value === 'boolean', `${rel}: no swiftRegistered claim`)
  const s = d.structure
  const entry = {
    country,
    supported: SUPPORTED.includes(country),
    confidence: record.provenance.confidence,
    swiftRegistered: registered.value,
    length: null,
    classes: null,
    segments: [],
    segmentsComplete: false,
    example: null,
    lengthClaims: [],
    unofficialExamples: [],
  }

  if (s.length === undefined || s.pattern === undefined) {
    must(s.length === undefined && s.pattern === undefined && s.segments === undefined && s.example === undefined, `${rel}: partial structure`)
    must(entry.confidence !== 'verified', `${rel}: verified without a structure`)
  } else {
    must(Number.isInteger(s.length) && s.length >= 15 && s.length <= 34, `${rel}: length ${s.length}`)
    const classes = classesOf(rel, country, s.pattern)
    must(classes.length === s.length, `${rel}: pattern describes ${classes.length} characters, length says ${s.length}`)
    must(classes.slice(2, 4) === 'nn', `${rel}: check digits are not two digits`)
    entry.length = s.length
    entry.classes = classes
    let at = 0
    let contiguous = true
    const all = []
    for (const seg of s.segments ?? []) {
      must(SEGMENT_NAMES.includes(seg.name), `${rel}: unknown segment ${seg.name}`)
      must(Number.isInteger(seg.start) && Number.isInteger(seg.length) && seg.length > 0 && seg.start + seg.length <= s.length, `${rel}: segment ${seg.name} out of range`)
      const cls = seg.values?.characterClass
      must(['n', 'a', 'c'].includes(cls), `${rel}: segment ${seg.name} has no character class`)
      // A segment may be narrower than the pattern (digits inside an alphanumeric span), never wider.
      const span = classes.slice(seg.start, seg.start + seg.length)
      must([...span].every((p) => p === cls || p === 'c'), `${rel}: segment ${seg.name} class ${cls} contradicts the pattern (${span})`)
      if (seg.start !== at) contiguous = false
      at = seg.start + seg.length
      all.push({ name: seg.name, start: seg.start, length: seg.length })
    }
    must(all[0]?.name === 'countryCode' && all[0].start === 0 && all[0].length === 2, `${rel}: first segment is not countryCode at 0..2`)
    must(all[1]?.name === 'checkDigits' && all[1].start === 2 && all[1].length === 2, `${rel}: second segment is not checkDigits at 2..4`)
    // The two leading segments are the same everywhere (checked above) and are not repeated in the table.
    entry.segments = all.slice(2)
    must(new Set(entry.segments.map((x) => x.name)).size === entry.segments.length, `${rel}: a segment name repeats`)
    entry.segmentsComplete = contiguous && at === s.length && entry.segments.length > 0
    if (s.example !== undefined) {
      must(s.example.length === s.length, `${rel}: example length`)
      must([...s.example].every((ch, i) => classMatches(classes[i], ch)) && s.example.startsWith(country), `${rel}: example does not match the pattern`)
      must(mod97(s.example) === 1, `${rel}: example fails MOD 97-10`)
      must(entry.segmentsComplete, `${rel}: has an example but segments do not cover the IBAN`)
      entry.example = s.example
    }
  }
  for (const claim of d.claims ?? []) {
    if (claim.key === 'length') entry.lengthClaims.push({ value: claim.value, confidence: claim.confidence })
    if (claim.key === 'unofficialExample') entry.unofficialExamples.push({ value: claim.value, confidence: claim.confidence })
  }
  if (entry.supported) {
    must(entry.confidence === 'verified' && entry.example !== null && entry.segmentsComplete, `${rel}: a supported country needs a verified, complete record with an example`)
    must(entry.segments.some((x) => x.name === 'bankCode') && entry.segments.some((x) => x.name === 'accountNumber'), `${rel}: supported country without bankCode/accountNumber`)
  }
  countries.push(entry)
}
for (const c of SUPPORTED) must(countries.some((x) => x.country === c), `no IBAN record for supported country ${c}`)

const out = [
  '/* eslint-disable */',
  '/**',
  ' * GENERATED FILE — do not edit by hand. IBAN country table for @hayzo/arabic/iban.',
  ' *',
  ` * Generator: ${GENERATOR}`,
  ` * Corpus:    hayzo-kb @ ${CORPUS_COMMIT}`,
  ' * Sources (corpus path, sha256 prefix of the file read):',
  ...sourceHashes.map((s) => ` *   ${s.rel}  ${s.sha}`),
  ' * Upstream, as recorded in the corpus provenance (read as facts):',
  ...[...upstream].sort().map((u) => ` *   ${u}`),
  ' *',
  ' * "verified" in the corpus means: the mechanical extract of the SWIFT registry (schwifty) agrees with an older',
  ' * verbatim registry copy and with Wikipedia on length, character classes and segment boundaries, and the example',
  ' * passes MOD 97-10. The SWIFT registry itself was not read directly. needs-review records stay marked below.',
  ' * The corpus has no record for SY, so SY is absent.',
  ' *',
  ' * Regenerate: HAYZO_KB=<corpus>/data node knowledge/compile/iban.mjs',
  ' */',
  '',
  "export type IbanCorpusConfidence = 'verified' | 'needs-review' | 'unverified'",
  '',
  '/** Parts of the BBAN. The country code (offset 0, 2 letters) and check digits (offset 2, 2 digits) are the same everywhere. */',
  `export type IbanSegmentName = ${BBAN_SEGMENTS.map((n) => `'${n}'`).join(' | ')}`,
  '',
  'export interface IbanSegment {',
  '  readonly name: IbanSegmentName',
  '  /** 0-based offset in the electronic-format IBAN (no spaces). */',
  '  readonly start: number',
  '  readonly length: number',
  '}',
  '',
  'export interface IbanCountry {',
  '  readonly country: string',
  '  /** True for the regions this release supports and tests (EG, SA). */',
  '  readonly supported: boolean',
  '  /** Confidence of the corpus record this entry was taken from. */',
  '  readonly confidence: IbanCorpusConfidence',
  '  readonly swiftRegistered: boolean',
  '  /** Total length, or null when the corpus sources disagree (see lengthClaims). */',
  '  readonly length: number | null',
  '  /**',
  '   * One SWIFT class letter per position of the IBAN (n digit, a upper-case letter, c either), or null when the',
  '   * structure is unknown.',
  '   */',
  '  readonly classes: string | null',
  '  readonly segments: readonly IbanSegment[]',
  '  /** True when the segments cover the whole BBAN without gaps. */',
  '  readonly segmentsComplete: boolean',
  '  /** Registry example recorded by the corpus (passes MOD 97-10). */',
  '  readonly example: string | null',
  '  /** Unconfirmed lengths recorded as claims. */',
  '  readonly lengthClaims: readonly { readonly value: number; readonly confidence: IbanCorpusConfidence }[]',
  '  /** Examples the corpus keeps only as unconfirmed claims. */',
  '  readonly unofficialExamples: readonly { readonly value: string; readonly confidence: IbanCorpusConfidence }[]',
  '}',
  '',
  `export const IBAN_SUPPORTED_COUNTRIES: readonly string[] = ${lit(SUPPORTED)}`,
  '',
  'export const IBAN_COUNTRIES: Readonly<Record<string, IbanCountry>> = {',
  ...countries.map((c) => `  ${c.country}: ${lit(c)},`),
  '}',
  '',
].join('\n')

const file = path.join(repoRoot, 'packages', 'arabic', 'src', 'generated', 'iban.ts')
const rel = path.relative(repoRoot, file)
const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
if (check) {
  if (current !== out) {
    console.error(`iban.mjs: ${rel} is stale`)
    process.exit(1)
  }
  console.log(`iban.mjs: ${rel} is up to date`)
} else {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  if (current !== out) fs.writeFileSync(file, out)
  console.log(`iban.mjs: ${current === out ? 'unchanged' : 'wrote'} ${rel} (${Buffer.byteLength(out)} bytes, ${countries.length} countries)`)
}
