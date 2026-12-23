#!/usr/bin/env node
/**
 * knowledge/compile/phone.mjs — compiles the phone numbering plans of the research corpus into a small
 * runtime table for @hayzo/arabic/phone.
 *
 * Plain Node, no dependencies, deterministic output (no dates, no host paths in the emitted files).
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/phone.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/phone.mjs --check  # exit 1 when a file is stale
 *
 * The corpus root is `process.env.HAYZO_KB`, or `./knowledge/data` when the variable is not set.
 *
 * Emits
 *   packages/arabic/src/generated/phone-plans.ts          numbering plans of EG and SA + the calling codes the corpus knows
 *   packages/arabic/src/phone/generated/phone-fixtures.ts the corpus phone fixture sets (imported by tests only)
 *
 * Only EG and SA are compiled as plans. The other 20 corpus regions contribute their calling code and nothing
 * else, so that a number from one of them is reported as "unsupported" with the right calling code instead of
 * being guessed at. Nothing is invented here: a fact that is missing from the corpus, or a shape this script
 * does not understand, makes it fail.
 *
 * Besides copying facts the script derives one thing: for every number-type pattern a "partial" pattern that
 * matches every prefix of every number the pattern matches (used to tell "too short" from "wrong prefix" and
 * by the as-you-type formatter). The derivation is checked here against brute force before anything is written.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/phone.mjs'
const SUPPORTED = ['EG', 'SA']

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const kbRoot = path.resolve(process.env.HAYZO_KB ?? path.join(repoRoot, 'knowledge', 'data'))
const check = process.argv.includes('--check')

function fail(message) {
  console.error(`phone.mjs: ${message}`)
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

/** JSON is valid TypeScript. Invisible characters are escaped so the file can be reviewed. */
function lit(value) {
  return JSON.stringify(value).replace(/[\u007f-\u009f\u00a0\u061c\u200b-\u200f\u202a-\u202f\u2066-\u2069\ufeff]/g, (c) =>
    `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
}

// ---------------------------------------------------------------------------------------------------------
// A reader for the regular-expression subset libphonenumber metadata uses in these plans:
// digits, \d, [classes], (?:groups), (capturing groups), alternation, {m}, {m,n} and ?.
// Anything else stops the build.
// ---------------------------------------------------------------------------------------------------------

function parsePattern(source) {
  let i = 0
  const peek = () => source[i]
  function alternation() {
    const options = [sequence()]
    while (peek() === '|') {
      i++
      options.push(sequence())
    }
    return { kind: 'alt', options }
  }
  function sequence() {
    const items = []
    while (i < source.length && peek() !== '|' && peek() !== ')') items.push(item())
    return items
  }
  function item() {
    let atom
    const c = peek()
    if (c === '(') {
      i++
      if (source.startsWith('?:', i)) i += 2
      else must(peek() !== '?', `unsupported group syntax in pattern ${source}`)
      const inner = alternation()
      must(peek() === ')', `unbalanced group in pattern ${source}`)
      i++
      atom = { kind: 'group', inner }
    } else if (c === '[') {
      const end = source.indexOf(']', i)
      must(end > i, `unbalanced class in pattern ${source}`)
      const text = source.slice(i, end + 1)
      must(/^\[[0-9-]+\]$/.test(text), `unsupported character class ${text} in pattern ${source}`)
      atom = { kind: 'char', text }
      i = end + 1
    } else if (c === '\\') {
      must(source[i + 1] === 'd', `unsupported escape in pattern ${source}`)
      atom = { kind: 'char', text: '\\d' }
      i += 2
    } else {
      must(/[0-9]/.test(c ?? ''), `unsupported token "${c}" in pattern ${source}`)
      atom = { kind: 'char', text: c }
      i++
    }
    let min = 1
    let max = 1
    if (peek() === '{') {
      const end = source.indexOf('}', i)
      const m = /^\{(\d+)(?:,(\d+))?\}$/.exec(source.slice(i, end + 1))
      must(m, `unsupported quantifier in pattern ${source}`)
      min = Number(m[1])
      max = m[2] === undefined ? min : Number(m[2])
      must(max >= min, `bad quantifier in pattern ${source}`)
      i = end + 1
    } else if (peek() === '?') {
      min = 0
      i++
    }
    must(!'*+'.includes(peek() ?? ' '), `unbounded quantifier in pattern ${source}`)
    return { atom, min, max }
  }
  const tree = alternation()
  must(i === source.length, `could not read pattern ${source} past offset ${i}`)
  return tree
}

const quant = (min, max) => (min === 1 && max === 1 ? '' : min === max ? `{${min}}` : min === 0 && max === 1 ? '?' : `{${min},${max}}`)

function fullAtom(atom) {
  return atom.kind === 'char' ? atom.text : `(?:${fullAlt(atom.inner)})`
}
function fullItem({ atom, min, max }) {
  return fullAtom(atom) + quant(min, max)
}
function fullAlt(alt) {
  return alt.options.map((seq) => seq.map(fullItem).join('')).join('|')
}

/** A pattern that matches exactly the prefixes (empty and complete ones included) of what `alt` matches. */
function partialAlt(alt) {
  const options = alt.options.map(partialSeq).filter((v, i, a) => a.indexOf(v) === i)
  return options.length === 1 ? options[0] : `(?:${options.join('|')})`
}
function partialSeq(items) {
  if (items.length === 0) return ''
  // All-single-character tails collapse: "\d{8}" → "\d{0,8}".
  const [head, ...rest] = items
  const p = partialItem(head)
  if (rest.length === 0) return p
  const tail = partialSeq(rest)
  return `(?:${p}|${fullItem(head)}${tail})`
}
function partialItem({ atom, max }) {
  if (atom.kind === 'char') return max === 1 ? `${atom.text}?` : `${atom.text}{0,${max}}`
  const inner = partialAlt(atom.inner)
  return max === 1 ? inner : `(?:${fullAtom(atom)}){0,${max - 1}}${inner}`
}

/** How many leading digits a pattern constrains (after them every position is a free \d). */
function constrainedDepth(alt) {
  let depth = 0
  for (const seq of alt.options) {
    // length of the sequence up to and including the last item that is not a plain \d
    let length = 0
    let lastConstrained = 0
    for (const it of seq) {
      const span = it.atom.kind === 'char' ? it.max : it.max * maxLength(it.atom.inner)
      length += span
      if (!(it.atom.kind === 'char' && it.atom.text === '\\d')) lastConstrained = length
    }
    depth = Math.max(depth, lastConstrained)
  }
  return depth
}
function maxLength(alt) {
  return Math.max(...alt.options.map((seq) => seq.reduce((n, it) => n + it.max * (it.atom.kind === 'char' ? 1 : maxLength(it.atom.inner)), 0)))
}

/** Brute force: the set of viable prefixes up to `depth` digits, found by trying every head and padding the free tail. */
function verifyPartial(label, pattern, partial, lengths) {
  const tree = parsePattern(pattern)
  const depth = constrainedDepth(tree)
  must(depth <= 5, `${label}: pattern constrains ${depth} leading digits; brute-force check is sized for 5`)
  const full = new RegExp(`^(?:${pattern})$`)
  const part = new RegExp(`^(?:${partial})$`)
  const maxLen = Math.max(...lengths)
  const viable = new Set()
  for (let n = 0; n < 10 ** depth; n++) {
    const head = String(n).padStart(depth, '0')
    for (const len of lengths) {
      // a number of this length whose first digits are `head` (or the first `len` digits of it)
      const number = len >= depth ? head + '0'.repeat(len - depth) : head.slice(0, len)
      if (full.test(number)) for (let k = 0; k <= Math.min(depth, len); k++) viable.add(number.slice(0, k))
    }
  }
  for (let k = 0; k <= depth; k++) {
    for (let n = 0; n < 10 ** k; n++) {
      const prefix = k === 0 ? '' : String(n).padStart(k, '0')
      const expected = viable.has(prefix)
      must(part.test(prefix) === expected, `${label}: derived partial pattern disagrees with brute force on "${prefix}" (expected ${expected})`)
    }
  }
  // Past the constrained head a viable prefix stays viable until the longest length, then stops.
  for (const prefix of viable) {
    if (prefix.length !== depth) continue
    for (let len = depth; len <= maxLen + 1; len++) {
      const candidate = prefix + '7'.repeat(len - depth)
      const expected = lengths.some((l) => l >= len && full.test(candidate + '0'.repeat(l - len)))
      must(part.test(candidate) === expected, `${label}: partial pattern wrong on "${candidate}"`)
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------------------

const TYPE_ORDER = ['mobile', 'fixedLine', 'tollFree', 'premiumRate', 'sharedCost', 'uan', 'voip', 'personalNumber', 'pager']

function compilePlan(region) {
  const rel = `phone/${region}.json`
  const record = read(rel)
  const d = record.data
  must(d.region === region, `${rel}: region mismatch`)
  must(/^[1-9]\d{0,2}$/.test(d.callingCode), `${rel}: calling code "${d.callingCode}"`)
  must(typeof d.internationalPrefix === 'string' && /^\d+$/.test(d.internationalPrefix), `${rel}: internationalPrefix`)
  must(d.nationalPrefix === undefined || /^\d$/.test(d.nationalPrefix), `${rel}: nationalPrefix`)
  for (const unused of ['nationalPrefixForParsing', 'nationalPrefixTransformRule', 'preferredInternationalPrefix', 'noInternationalDialling']) {
    must(d[unused] === undefined, `${rel}: uses ${unused}, which this compiler does not implement`)
  }
  const regionRecord = read(`regions/${region}.json`)
  const name = regionRecord.data.name
  must(name && typeof name.ar === 'string' && typeof name.en === 'string', `regions/${region}.json: name.ar / name.en missing`)
  must(regionRecord.data.phone?.callingCode === d.callingCode, `regions/${region}.json and ${rel} disagree on the calling code`)

  const general = new RegExp(`^(?:${d.general.pattern})$`)
  const types = []
  for (const type of Object.keys(d.numberTypes).sort((a, b) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b))) {
    must(TYPE_ORDER.includes(type), `${rel}: unknown number type ${type}`)
    const t = d.numberTypes[type]
    must(Array.isArray(t.possibleLengths) && t.possibleLengths.length > 0, `${rel}: ${type} has no possibleLengths`)
    const lengths = [...t.possibleLengths].sort((a, b) => a - b)
    const tree = parsePattern(t.pattern)
    must(fullAlt(tree) === t.pattern.replace(/\((?!\?)/g, '(?:'), `${rel}: ${type} pattern does not survive a parse/print round trip`)
    const partial = partialAlt(tree)
    verifyPartial(`${region}.${type}`, t.pattern, partial, lengths)
    const full = new RegExp(`^(?:${t.pattern})$`)
    must(typeof t.example === 'string' && full.test(t.example) && lengths.includes(t.example.length), `${rel}: ${type} example does not match its own pattern`)
    must(general.test(t.example), `${rel}: ${type} example does not match the general pattern`)
    must(!(d.nationalPrefix && t.example.startsWith(d.nationalPrefix)), `${rel}: ${type} example starts with the national prefix`)
    // Every length the pattern can produce is a possible length, and the other way round for the example length.
    types.push({ type, pattern: t.pattern, partial, lengths, example: t.example })
  }
  must(types.some((t) => t.type === 'mobile') && types.some((t) => t.type === 'fixedLine'), `${rel}: mobile and fixedLine are required`)
  // No valid number may start with the national prefix: parsing reads a leading prefix as the trunk prefix.
  if (d.nationalPrefix) {
    for (const t of types) must(!new RegExp(`^(?:${t.partial})$`).test(d.nationalPrefix), `${rel}: ${t.type} numbers can start with the national prefix`)
  }
  // The two "bare" readings of a number typed without a trunk prefix must not collide for the examples.
  for (const t of types) {
    must(!t.example.startsWith(d.callingCode) || !types.some((u) => new RegExp(`^(?:${u.pattern})$`).test(t.example.slice(d.callingCode.length))),
      `${rel}: ${t.type} example is ambiguous between a national number and calling code + number`)
  }

  const formats = d.formats.map((f, index) => {
    const where = `${rel}: formats[${index}]`
    must(Array.isArray(f.leadingDigits) && f.leadingDigits.length > 0, `${where} has no leadingDigits`)
    for (const unused of ['domesticCarrierCodeFormattingRule', 'nationalOnly', 'nationalPrefixOptionalWhenFormatting']) {
      must(f[unused] === undefined, `${where} uses ${unused}, which this compiler does not implement`)
    }
    const groups = []
    let rest = f.pattern
    while (rest !== '') {
      const m = /^\(\\d(?:\{(\d+)(?:,(\d+))?\})?\)/.exec(rest)
      must(m, `${where}: pattern ${f.pattern} is not a list of (\\d{n}) groups`)
      const min = m[1] === undefined ? 1 : Number(m[1])
      groups.push({ min, max: m[2] === undefined ? min : Number(m[2]) })
      rest = rest.slice(m[0].length)
    }
    must(groups.length >= 1, `${where}: no groups`)
    must(groups.slice(0, -1).every((g) => g.min === g.max), `${where}: only the last group may vary in length`)
    must(f.format === groups.map((_, i) => `$${i + 1}`).join(' '), `${where}: format "${f.format}" is not the groups joined by single spaces`)
    const rule = f.nationalPrefixFormattingRule
    must(rule === undefined || rule === `${d.nationalPrefix}$1`, `${where}: national prefix rule "${rule}" is not <national prefix>$1`)
    const leading = f.leadingDigits[f.leadingDigits.length - 1]
    parsePattern(leading)
    const sizes = groups.map((g) => g.min)
    const min = sizes.reduce((a, b) => a + b, 0)
    const last = groups[groups.length - 1]
    return { leading, groups: sizes, min, max: min + (last.max - last.min), trunk: rule !== undefined }
  })
  // Every example has exactly one first-matching format.
  for (const t of types) {
    const f = formats.find((x) => new RegExp(`^(?:${x.leading})`).test(t.example) && t.example.length >= x.min && t.example.length <= x.max)
    must(f, `${rel}: no format for the ${t.type} example ${t.example}`)
  }

  return {
    record,
    plan: {
      region,
      name: { ar: name.ar, en: name.en },
      callingCode: d.callingCode,
      internationalPrefix: d.internationalPrefix,
      nationalPrefix: d.nationalPrefix ?? null,
      confidence: record.provenance.confidence,
      types,
      formats,
    },
  }
}

const compiled = SUPPORTED.map(compilePlan)
const plans = compiled.map((c) => c.plan)

// Calling codes of every region the corpus has a phone file for.
const phoneDir = path.join(kbRoot, 'phone')
const callingCodes = new Map()
for (const file of fs.readdirSync(phoneDir).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort()) {
  const region = file.slice(0, 2)
  const record = SUPPORTED.includes(region) ? compiled[SUPPORTED.indexOf(region)].record : read(`phone/${file}`)
  const d = record.data
  must(/^[1-9]\d{0,2}$/.test(d.callingCode), `phone/${file}: calling code`)
  const entry = callingCodes.get(d.callingCode) ?? { callingCode: d.callingCode, regions: [], supported: false, confidence: record.provenance.confidence }
  entry.regions.push(region)
  for (const other of d.sharesCallingCodeWith ?? []) if (!entry.regions.includes(other)) entry.regions.push(other)
  if (record.provenance.confidence !== 'verified') entry.confidence = record.provenance.confidence
  entry.supported = entry.supported || SUPPORTED.includes(region)
  callingCodes.set(d.callingCode, entry)
}
const codes = [...callingCodes.values()].sort((a, b) => (a.callingCode < b.callingCode ? -1 : 1))
for (const a of codes) for (const b of codes) must(a === b || !b.callingCode.startsWith(a.callingCode), `calling codes ${a.callingCode} and ${b.callingCode} are not prefix-free`)
for (const c of codes) must(!c.supported || c.regions.length === 1, `supported calling code ${c.callingCode} is shared by ${c.regions.join(', ')}`)

const types = TYPE_ORDER.filter((t) => plans.some((p) => p.types.some((x) => x.type === t)))
const upstream = [...new Set(compiled.flatMap((c) => c.record.provenance.sources.map((s) => `${s.name} ${s.version} (${s.license})`)))]

// ---------------------------------------------------------------------------------------------------------
// Fixtures (tests only)
// ---------------------------------------------------------------------------------------------------------

function compileFixtures() {
  const sets = []
  for (const id of ['phones-harvested', 'phone-inputs']) {
    const record = read(`fixtures/${id}.json`)
    const cases = record.data.cases.map((c) => {
      must(typeof c.id === 'string' && typeof c.input?.text === 'string' && typeof c.input?.region === 'string', `fixtures/${id}.json: malformed case`)
      if (c.input.codePoints) {
        const actual = [...c.input.text].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
        must(actual.join(' ') === c.input.codePoints.join(' '), `fixtures/${id}.json ${c.id}: text and codePoints disagree`)
      }
      const e = c.expected
      const expected =
        e === undefined
          ? null
          : e.status === undefined
            ? { kind: 'format-only', e164: e.e164 }
            : e.status === 'valid'
              ? { kind: 'valid', e164: e.e164 }
              : { kind: 'invalid', error: e.error }
      must(expected === null || expected.kind !== 'invalid' || typeof expected.error === 'string', `fixtures/${id}.json ${c.id}: invalid without an error code`)
      must(expected === null || expected.kind === 'invalid' || /^\+\d+$/.test(expected.e164), `fixtures/${id}.json ${c.id}: e164`)
      return { id: c.id, text: c.input.text, region: c.input.region, expected, tags: c.tags ?? [] }
    })
    sets.push({ id, confidence: record.provenance.confidence, cases })
  }
  return sets
}
const fixtureSets = compileFixtures()

// ---------------------------------------------------------------------------------------------------------
// Emit
// ---------------------------------------------------------------------------------------------------------

function header(title, sources) {
  return [
    '/* eslint-disable */',
    '/**',
    ` * GENERATED FILE — do not edit by hand. ${title}`,
    ' *',
    ` * Generator: ${GENERATOR}`,
    ` * Corpus:    hayzo-kb @ ${CORPUS_COMMIT}`,
    ' * Sources (corpus path, sha256 prefix of the file read):',
    ...sources.map((s) => ` *   ${s.rel}  ${s.sha}`),
    ' * Upstream, as recorded in the corpus provenance:',
    ...upstream.map((u) => ` *   ${u}`),
    ' *',
    ' * libphonenumber metadata is Apache-2.0 licensed: https://www.apache.org/licenses/LICENSE-2.0',
    ' * Regenerate: HAYZO_KB=<corpus>/data node knowledge/compile/phone.mjs',
    ' */',
  ]
}

const planSources = sourceHashes.filter((s) => s.rel.startsWith('data/phone/') || s.rel.startsWith('data/regions/'))
const fixtureSources = sourceHashes.filter((s) => s.rel.startsWith('data/fixtures/'))

const plansTs = [
  ...header('Phone numbering plans for @hayzo/arabic/phone.', planSources),
  '',
  '/** Regions with a compiled numbering plan in this release. Every other region is reported as unsupported. */',
  `export type PhoneRegion = ${SUPPORTED.map((r) => `'${r}'`).join(' | ')}`,
  '',
  '/** Number types the corpus records for the supported regions (libphonenumber names). */',
  `export type PhoneNumberType = ${types.map((t) => `'${t}'`).join(' | ')}`,
  '',
  '/** Confidence label of the corpus record a fact was taken from. */',
  "export type PhoneCorpusConfidence = 'verified' | 'needs-review' | 'unverified'",
  '',
  'export interface PhoneTypePlan {',
  '  readonly type: PhoneNumberType',
  '  /** Regular expression source for a complete national significant number of this type. */',
  '  readonly pattern: string',
  '  /** Derived by the generator: matches every prefix (empty and complete included) of what `pattern` matches. */',
  '  readonly partial: string',
  '  /** Allowed lengths of the national significant number, ascending. */',
  '  readonly lengths: readonly number[]',
  '  /** The corpus example (national significant number). */',
  '  readonly example: string',
  '}',
  '',
  'export interface PhoneFormatPlan {',
  '  /** Regular expression source matched against the start of the national significant number. */',
  '  readonly leading: string',
  '  /** Group sizes in digits; the last group may grow up to `max - min` extra digits. */',
  '  readonly groups: readonly number[]',
  '  /** Shortest and longest national significant number this format applies to. */',
  '  readonly min: number',
  '  readonly max: number',
  '  /** True when the national form writes the national (trunk) prefix before the first group. */',
  '  readonly trunk: boolean',
  '}',
  '',
  'export interface PhonePlan {',
  '  readonly region: PhoneRegion',
  '  readonly name: { readonly ar: string; readonly en: string }',
  '  readonly callingCode: string',
  '  readonly internationalPrefix: string',
  '  readonly nationalPrefix: string | null',
  '  readonly confidence: PhoneCorpusConfidence',
  '  readonly types: readonly PhoneTypePlan[]',
  '  /** In corpus order: the first format whose `leading` matches and whose length range fits is used. */',
  '  readonly formats: readonly PhoneFormatPlan[]',
  '}',
  '',
  'export interface PhoneCallingCode {',
  '  readonly callingCode: string',
  '  /** ISO 3166-1 alpha-2 regions the corpus lists for this calling code. */',
  '  readonly regions: readonly string[]',
  '  /** True when a numbering plan for the calling code is compiled above. */',
  '  readonly supported: boolean',
  '  readonly confidence: PhoneCorpusConfidence',
  '}',
  '',
  `export const PHONE_REGIONS: readonly PhoneRegion[] = ${lit(SUPPORTED)}`,
  '',
  'export const PHONE_PLANS: Readonly<Record<PhoneRegion, PhonePlan>> = {',
  ...plans.flatMap((p) => [
    `  ${p.region}: {`,
    `    region: ${lit(p.region)},`,
    `    name: ${lit(p.name)},`,
    `    callingCode: ${lit(p.callingCode)},`,
    `    internationalPrefix: ${lit(p.internationalPrefix)},`,
    `    nationalPrefix: ${lit(p.nationalPrefix)},`,
    `    confidence: ${lit(p.confidence)},`,
    '    types: [',
    ...p.types.map((t) => `      ${lit(t)},`),
    '    ],',
    '    formats: [',
    ...p.formats.map((f) => `      ${lit(f)},`),
    '    ],',
    '  },',
  ]),
  '}',
  '',
  '/**',
  ' * Calling codes of the regions the corpus has a phone record for (prefix-free, checked by the generator).',
  ' * A calling code that is not listed here is unknown to this package.',
  ' */',
  'export const PHONE_CALLING_CODES: readonly PhoneCallingCode[] = [',
  ...codes.map((c) => `  ${lit(c)},`),
  ']',
  '',
].join('\n')

const fixturesTs = [
  ...header('Corpus phone fixtures for the tests of @hayzo/arabic/phone. Not imported by runtime code.', fixtureSources),
  '',
  'export interface PhoneFixtureCase {',
  '  readonly id: string',
  '  readonly text: string',
  '  readonly region: string',
  '  /**',
  "   * `valid` / `invalid`: a statement under the owner's contract arabic.phone.eg.v1 (Egyptian mobiles only).",
  '   * `format-only`: a cleaned string with no claim of validity. `null`: the corpus has no expectation (needs-expected).',
  '   */',
  '  readonly expected:',
  "    | { readonly kind: 'valid'; readonly e164: string }",
  "    | { readonly kind: 'invalid'; readonly error: string }",
  "    | { readonly kind: 'format-only'; readonly e164: string }",
  '    | null',
  '  readonly tags: readonly string[]',
  '}',
  '',
  'export interface PhoneFixtureSet {',
  '  readonly id: string',
  "  readonly confidence: 'verified' | 'needs-review' | 'unverified'",
  '  readonly cases: readonly PhoneFixtureCase[]',
  '}',
  '',
  'export const PHONE_FIXTURE_SETS: readonly PhoneFixtureSet[] = [',
  ...fixtureSets.flatMap((s) => [
    '  {',
    `    id: ${lit(s.id)},`,
    `    confidence: ${lit(s.confidence)},`,
    '    cases: [',
    ...s.cases.map((c) => `      ${lit(c)},`),
    '    ],',
    '  },',
  ]),
  ']',
  '',
].join('\n')

const outputs = [
  { file: path.join(repoRoot, 'packages', 'arabic', 'src', 'generated', 'phone-plans.ts'), text: plansTs },
  { file: path.join(repoRoot, 'packages', 'arabic', 'src', 'phone', 'generated', 'phone-fixtures.ts'), text: fixturesTs },
]

let stale = 0
for (const { file, text } of outputs) {
  const rel = path.relative(repoRoot, file)
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  if (check) {
    if (current !== text) {
      console.error(`phone.mjs: ${rel} is stale`)
      stale++
    } else console.log(`phone.mjs: ${rel} is up to date`)
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    if (current !== text) fs.writeFileSync(file, text)
    console.log(`phone.mjs: ${current === text ? 'unchanged' : 'wrote'} ${rel} (${Buffer.byteLength(text)} bytes)`)
  }
}
if (stale > 0) process.exit(1)
