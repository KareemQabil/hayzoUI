#!/usr/bin/env node
/**
 * knowledge/compile/fonts.mjs — compiles the measured font records of the research corpus into one small runtime
 * table for @hayzo/styles/typography.
 *
 * Plain Node, no dependencies, deterministic output (no dates, no host paths in the emitted file).
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/fonts.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/fonts.mjs --check  # exit 1 when the file is stale
 *
 * The corpus root is `process.env.HAYZO_KB`, or `./knowledge/data` when the variable is not set.
 *
 * Emits
 *   packages/styles/src/generated/font-metrics.ts
 *
 * What is copied
 *   data/fonts/<id>.json   family, authored category and interfaceText, licence, file confidence, unitsPerEm, the
 *                          hhea / OS/2 typo / OS/2 win vertical metrics, declared x-height and cap height, weights,
 *                          italic, variable, tabular-digit facts, and the measured ink extents of every file.
 *   tools/extract/fonts/generated/latin-reference.json
 *                          six Latin reference faces measured by the same extractor (a report file of the corpus,
 *                          not a corpus record: it has no provenance block, so its entries are `unrated`).
 *                          Looked up next to the corpus root: `<root>/../reference/fonts/latin-reference.json`
 *                          (an imported copy) or `<root>/../tools/extract/fonts/generated/latin-reference.json`
 *                          (a corpus checkout).
 *
 * What is decided here and nowhere else
 *   - Licence gate. Only records whose licence is in LICENCE_ALLOWLIST and whose file confidence is `verified`
 *     are emitted. EXCLUDED names the records this gate removes in corpus b833d48; any other record that fails
 *     the gate stops the generator, so a new licence is a human decision and never a silent inclusion.
 *   - Ink extents are emitted as the ENVELOPE over the measured files of a family (highest top, deepest bottom
 *     per scenario), because a product uses more than one weight and bold reaches further than regular. A file
 *     the corpus itself leaves out of its bounds (named in `arabic.notes`, today one defective Tajawal file) is
 *     left out here too.
 *   - Depths are emitted positive (distance below the baseline); the corpus stores bottoms as negative y.
 *   - `alternates` holds the vertical-metric set a browser may use instead of hhea (OS/2 typo when
 *     USE_TYPO_METRICS is set, otherwise OS/2 win) and only when it differs from hhea.
 *   - A declared x-height or cap height of 0 is emitted as null (not declared), never as a measurement.
 *   - Limit codes are derived from data, not copied from prose: `heaviest-weight-not-measured` when the heaviest
 *     measured file is lighter than the heaviest listed weight, `cursive-attachment-not-modelled` from
 *     `extents.cursiveAttachment`, `file-excluded-from-bounds` when the corpus names an excluded file,
 *     `instance-metrics-differ` when the containment self-check below does not reproduce exactly.
 *
 * Self-check: the corpus line-height bounds (`arabic.lineHeightBounds`) are recomputed from the copied numbers with
 * the corpus formula. Stacking bounds must match to the hundredth or the generator fails. Containment bounds may
 * differ by at most 0.05 and only in a family with several measured files (a static instance with other vertical
 * metrics than the primary file); such a family gets the limit `instance-metrics-differ`.
 * Nothing is invented: a missing fact or a shape this script does not understand makes it fail.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/fonts.mjs'
const OUTPUT = 'packages/styles/src/generated/font-metrics.ts'
const LATIN_REFERENCE_REL = 'tools/extract/fonts/generated/latin-reference.json'
const LICENCE_ALLOWLIST = ['OFL-1.1']
/** Records removed by the licence gate in corpus b833d48. Printed in the header whether or not the file is present. */
const EXCLUDED = {
  'vazir-code': 'licence "Bitstream-Vera AND LicenseRef-public-domain", file confidence needs-review: the LICENSE and README of the upstream project disagree about the Latin source',
}
const CATEGORIES = ['sans', 'geometric', 'kufi', 'naskh', 'monospace', 'display', 'calligraphic', 'ruqaa', 'nastaliq', 'handwriting']
const SCENARIOS = ['unvocalised', 'singleMark', 'fullStack']

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const kbRoot = path.resolve(process.env.HAYZO_KB ?? path.join(repoRoot, 'knowledge', 'data'))
const check = process.argv.includes('--check')

function fail(message) {
  console.error(`fonts.mjs: ${message}`)
  process.exit(1)
}
function must(condition, message) {
  if (!condition) fail(message)
}
const isInt = (value) => Number.isInteger(value)
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
/** Round up to the hundredth the way the corpus does, without turning 1.7000000000000002 into 1.71. */
const ceil2 = (value) => Math.ceil(value * 100 - 1e-9) / 100

/** A TypeScript string literal restricted to printable ASCII: family names in the corpus are ASCII. */
function str(value) {
  must(typeof value === 'string' && /^[\x20-\x7e]+$/.test(value), `expected a printable ASCII string, got ${JSON.stringify(value)}`)
  return `'${value.replace(/[\\']/g, (ch) => `\\${ch}`)}'`
}

// ------------------------------------------------------------------------------------------------- Arabic records

const fontDir = path.join(kbRoot, 'fonts')
must(fs.existsSync(fontDir), `corpus folder not found: fonts (corpus root: ${kbRoot}). Set HAYZO_KB to the corpus "data" folder.`)
const files = fs.readdirSync(fontDir).filter((name) => name.endsWith('.json')).sort()
must(files.length > 0, 'no font records in the corpus')

const sources = []

/** The vertical-metric sets a browser may use, as the corpus states them: hhea, plus typo or win. */
function metricSets(rel, m) {
  const hhea = { source: 'hhea', ascent: m.hhea.ascender, descent: -m.hhea.descender, lineGap: m.hhea.lineGap }
  const other = m.useTypoMetrics
    ? { source: 'typo', ascent: m.typo.ascender, descent: -m.typo.descender, lineGap: m.typo.lineGap }
    : { source: 'win', ascent: m.win.ascent, descent: m.win.descent, lineGap: 0 }
  for (const set of [hhea, other]) must(isInt(set.ascent) && isInt(set.descent) && isInt(set.lineGap) && set.ascent > 0 && set.descent >= 0 && set.lineGap >= 0, `${rel}: ${set.source} metrics are not usable integers`)
  const same = other.ascent === hhea.ascent && other.descent === hhea.descent && other.lineGap === hhea.lineGap
  return { hhea, alternates: same ? [] : [other] }
}

/** [top, bottom] with bottom as negative y in the corpus → { top, depth } with depth positive. */
function extent(rel, pair) {
  must(Array.isArray(pair) && pair.length === 2 && isInt(pair[0]) && isInt(pair[1]), `${rel}: an extent is not [top, bottom]`)
  return { top: pair[0], depth: -pair[1] }
}
function envelope(extents) {
  return { top: Math.max(...extents.map((e) => e.top)), depth: Math.max(...extents.map((e) => e.depth)) }
}

/** File names the corpus leaves out of its own bounds, read from `arabic.notes`. Unknown limit prose is an error. */
function excludedFiles(rel, notes) {
  if (notes === undefined) return []
  must(typeof notes === 'string' && notes.startsWith('Limits: '), `${rel}: arabic.notes does not start with "Limits: "`)
  const names = []
  for (const raw of notes.slice('Limits: '.length).split(/; (?=variable font|font has cursive)/)) {
    const part = raw.replace(/\.$/, '')
    if (part === 'variable font: upstream file measured at its default master only') continue
    if (part === 'font has cursive attachment (GPOS curs), which moves glyphs vertically and is not modelled: real extents can exceed these') continue
    const match = /^([\w.-]+\.(?:ttf|otf|woff)) is measured \(see files\) but left out of lineHeightBounds: .+$/.exec(part)
    must(match !== null, `${rel}: a limit this script does not understand: ${JSON.stringify(part)}`)
    names.push(match[1])
  }
  return names
}

function digitWidth(rel, detail) {
  must(detail !== null && typeof detail === 'object' && typeof detail.present === 'boolean', `${rel}: arabic.digits.detail entry`)
  if (!detail.present) return 'absent'
  if (detail.defaultEqualWidth === true) return 'default'
  if (detail.tnumSubstitutes === true) return 'tnum'
  return 'none'
}

function compileFont(file) {
  const rel = `fonts/${file}`
  const bytes = fs.readFileSync(path.join(fontDir, file))
  const record = JSON.parse(bytes.toString('utf8'))
  must(record.kind === 'font' && record.schemaVersion === 1 && `${record.id}.json` === file && record.provenance && record.data, `${rel}: not a font record of schema 1`)
  const d = record.data
  const confidence = record.provenance.confidence
  must(confidence === 'verified' || confidence === 'needs-review', `${rel}: provenance.confidence`)

  if (record.id in EXCLUDED) return null
  must(LICENCE_ALLOWLIST.includes(d.license), `${rel}: licence ${JSON.stringify(d.license)} is not in the allowlist (${LICENCE_ALLOWLIST.join(', ')}). Add the record to EXCLUDED or review the licence; do not ship it silently.`)
  must(confidence === 'verified', `${rel}: file confidence is ${confidence}. Decide explicitly: add the record to EXCLUDED or extend the gate.`)
  sources.push({ rel: `data/${rel}`, sha: sha(bytes) })

  must(CATEGORIES.includes(d.category), `${rel}: unknown category ${JSON.stringify(d.category)}`)
  must(typeof d.interfaceText === 'boolean' && typeof d.italic === 'boolean', `${rel}: interfaceText / italic`)
  const m = d.metrics
  must(isInt(m.unitsPerEm) && m.unitsPerEm > 0 && typeof m.useTypoMetrics === 'boolean', `${rel}: unitsPerEm / useTypoMetrics`)
  const { hhea, alternates } = metricSets(rel, m)
  for (const key of ['xHeight', 'capHeight']) must(m[key] === undefined || m[key] === null || (isInt(m[key]) && m[key] >= 0), `${rel}: metrics.${key}`)
  const xHeight = m.xHeight ? m.xHeight : null
  const capHeight = m.capHeight ? m.capHeight : null

  must(Array.isArray(d.weights) && d.weights.length > 0 && d.weights.every((w) => isInt(w) && w >= 1 && w <= 1000), `${rel}: weights`)
  const weights = [...d.weights].sort((a, b) => a - b)

  const a = d.arabic
  must(a.extents?.measured === true && typeof a.extents.cursiveAttachment === 'boolean' && typeof a.coversTashkeel === 'boolean', `${rel}: arabic.extents is not measured`)
  const excluded = excludedFiles(rel, a.notes)
  must(Array.isArray(d.files) && d.files.length > 0, `${rel}: files`)
  for (const name of excluded) must(d.files.some((f) => f.file.endsWith(`/${name}`)), `${rel}: excluded file ${name} is not in files`)
  const included = d.files.filter((f) => !excluded.some((name) => f.file.endsWith(`/${name}`)))
  must(included.length > 0, `${rel}: no measured file left`)

  const perFile = included.map((f) => {
    must(isInt(f.weightClass) && f.extents, `${rel}: file entry ${f.file}`)
    const e = Object.fromEntries(SCENARIOS.map((name) => [name, extent(rel, f.extents[name])]))
    e.latinBasic = f.extents.latinBasic === undefined ? null : extent(rel, f.extents.latinBasic)
    return { weightClass: f.weightClass, ...e }
  })
  const extents = Object.fromEntries(SCENARIOS.map((name) => [name, envelope(perFile.map((f) => f[name]))]))
  const latinFiles = perFile.filter((f) => f.latinBasic !== null).map((f) => f.latinBasic)
  extents.latinBasic = latinFiles.length > 0 ? envelope(latinFiles) : null
  must(extents.singleMark.top >= extents.unvocalised.top && extents.fullStack.top >= extents.singleMark.top, `${rel}: tops do not grow with mark stacking`)
  must(extents.singleMark.depth >= extents.unvocalised.depth && extents.fullStack.depth >= extents.singleMark.depth, `${rel}: depths do not grow with mark stacking`)
  const measuredWeights = [...new Set(perFile.map((f) => f.weightClass))].sort((x, y) => x - y)

  // Self-check against the corpus's own derived bounds (formula in every record's recommendedLineHeight.basis).
  // Stacking uses ink only, so it must reproduce exactly. Containment also uses each FILE's vertical metrics, and
  // the corpus publishes the metrics of the primary file only: where a static instance carries other metrics the
  // recomputation differs by a few hundredths. That is recorded as a limit, and the corpus bound is emitted so the
  // runtime can take the larger of the two.
  const sets = [hhea, ...alternates]
  const upm = m.unitsPerEm
  const containment = (e) => Math.max(...sets.map((s) => Math.max(2 * e.top - (s.ascent - s.descent), 2 * e.depth + (s.ascent - s.descent)))) / upm
  const stacking = (e) => (e.top + e.depth) / upm
  const withLatin = (e, latin) => (latin === null ? e : { top: Math.max(e.top, latin.top), depth: Math.max(e.depth, latin.depth) })
  const scenarioOf = { unvocalised: (f) => f.unvocalised, unvocalisedWithLatin: (f) => withLatin(f.unvocalised, f.latinBasic), singleMark: (f) => f.singleMark, fullStack: (f) => f.fullStack }
  const b = a.lineHeightBounds
  const corpusBounds = {}
  let containmentDiffers = false
  for (const [name, pick] of Object.entries(scenarioOf)) {
    must(typeof b?.[name]?.stacking === 'number' && typeof b[name].containment === 'number', `${rel}: lineHeightBounds.${name}`)
    const s = ceil2(Math.max(...perFile.map((f) => stacking(pick(f)))))
    const c = ceil2(Math.max(...perFile.map((f) => containment(pick(f)))))
    must(Math.abs(s - b[name].stacking) < 1e-9, `${rel}: recomputed ${name} stacking ${s} differs from the corpus value ${b[name].stacking}; the formula or the record shape changed`)
    must(Math.abs(c - b[name].containment) < 0.05 + 1e-9, `${rel}: recomputed ${name} containment ${c} is far from the corpus value ${b[name].containment}`)
    if (Math.abs(c - b[name].containment) > 1e-9) containmentDiffers = true
    corpusBounds[name] = [b[name].stacking, b[name].containment]
  }
  must(!(containmentDiffers && perFile.length === 1), `${rel}: one measured file, yet its containment does not reproduce`)
  const corpus = a.recommendedLineHeight
  must(corpus?.ui === b.unvocalisedWithLatin.containment && corpus.body === b.singleMark.stacking && corpus.withTashkeel === b.fullStack.stacking, `${rel}: recommendedLineHeight is not (ui, body, withTashkeel) = (unvocalisedWithLatin.containment, singleMark.stacking, fullStack.stacking)`)

  const limits = []
  if (Math.max(...measuredWeights) < Math.max(...weights)) limits.push('heaviest-weight-not-measured')
  if (a.extents.cursiveAttachment) limits.push('cursive-attachment-not-modelled')
  if (excluded.length > 0) limits.push('file-excluded-from-bounds')
  if (containmentDiffers) limits.push('instance-metrics-differ')

  const detail = a.digits?.detail
  must(detail && typeof detail === 'object', `${rel}: arabic.digits.detail`)
  const digits = { latin: digitWidth(rel, detail.latin), arabicIndic: digitWidth(rel, detail.arabicIndic), extendedArabicIndic: digitWidth(rel, detail.extendedArabicIndic) }

  const pair = (e) => (e === null ? 'null' : `[${e.top}, ${e.depth}]`)
  const set = (s) => `{ source: '${s.source}', ascent: ${s.ascent}, descent: ${s.descent}, lineGap: ${s.lineGap} }`
  const text =
    `  { id: ${str(record.id)}, family: ${str(d.family)}, category: '${d.category}', interfaceText: ${d.interfaceText}, license: ${str(d.license)}, confidence: '${confidence}', ` +
    `unitsPerEm: ${upm}, ascent: ${hhea.ascent}, descent: ${hhea.descent}, lineGap: ${hhea.lineGap}, alternates: [${alternates.map(set).join(', ')}], ` +
    `xHeight: ${xHeight}, capHeight: ${capHeight}, weights: [${weights.join(', ')}], variable: ${d.variable !== undefined}, italic: ${d.italic}, measuredWeights: [${measuredWeights.join(', ')}], ` +
    `extents: { unvocalised: ${pair(extents.unvocalised)}, singleMark: ${pair(extents.singleMark)}, fullStack: ${pair(extents.fullStack)}, latinBasic: ${pair(extents.latinBasic)} }, ` +
    `digits: { latin: '${digits.latin}', arabicIndic: '${digits.arabicIndic}', extendedArabicIndic: '${digits.extendedArabicIndic}' }, coversTashkeel: ${a.coversTashkeel}, ` +
    `limits: [${limits.map((l) => `'${l}'`).join(', ')}], ` +
    `corpusBounds: { unvocalised: [${corpusBounds.unvocalised.join(', ')}], unvocalisedWithLatin: [${corpusBounds.unvocalisedWithLatin.join(', ')}], singleMark: [${corpusBounds.singleMark.join(', ')}], fullStack: [${corpusBounds.fullStack.join(', ')}] } },`
  return { id: record.id, text }
}

const byId = (x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)
const fonts = files.map(compileFont).filter((entry) => entry !== null).sort(byId)
sources.sort((x, y) => (x.rel < y.rel ? -1 : x.rel > y.rel ? 1 : 0))
must(fonts.length > 0, 'the licence gate left no font')

// ------------------------------------------------------------------------------------------ Latin reference faces

const latinCandidates = [path.resolve(kbRoot, '..', 'reference', 'fonts', 'latin-reference.json'), path.resolve(kbRoot, '..', LATIN_REFERENCE_REL)]
const latinPath = latinCandidates.find((candidate) => fs.existsSync(candidate))
must(latinPath !== undefined, `Latin reference faces not found. Looked for:\n  ${latinCandidates.join('\n  ')}\nFix: run with HAYZO_KB pointing at the "data" folder of a corpus checkout, or import ${LATIN_REFERENCE_REL} of corpus ${CORPUS_COMMIT} to knowledge/reference/fonts/latin-reference.json.`)
const latinBytes = fs.readFileSync(latinPath)
const latinRecords = JSON.parse(latinBytes.toString('utf8'))
must(Array.isArray(latinRecords) && latinRecords.length > 0, `${LATIN_REFERENCE_REL}: not a list`)
const latin = latinRecords.map((r) => {
  must(typeof r.family === 'string' && isInt(r.unitsPerEm) && r.unitsPerEm > 0 && r.hhea && isInt(r.hhea.ascender) && isInt(r.hhea.descender) && isInt(r.hhea.lineGap), `${LATIN_REFERENCE_REL}: ${r.family}: metrics`)
  must(isInt(r.xHeight) && r.xHeight > 0 && isInt(r.capHeight) && r.capHeight > r.xHeight, `${LATIN_REFERENCE_REL}: ${r.family}: x-height / cap height`)
  const ink = extent(LATIN_REFERENCE_REL, r.latinBasic)
  const id = r.family.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return { id, text: `  { id: ${str(id)}, family: ${str(r.family)}, confidence: 'unrated', unitsPerEm: ${r.unitsPerEm}, ascent: ${r.hhea.ascender}, descent: ${-r.hhea.descender}, lineGap: ${r.hhea.lineGap}, xHeight: ${r.xHeight}, capHeight: ${r.capHeight}, latinBasic: [${ink.top}, ${ink.depth}] },` }
}).sort(byId)

// --------------------------------------------------------------------------------------------------------- output

const header = `/**
 * GENERATED FILE — do not edit by hand. Regenerate with:
 *   HAYZO_KB=<corpus data dir> node ${GENERATOR}
 *
 * Generator : ${GENERATOR}
 * Corpus    : hayzo-kb @ ${CORPUS_COMMIT}
 * Sources   : ${sources.length} font records and one report file
${sources.map((s) => ` *   ${s.rel.padEnd(42)} sha256 ${s.sha}`).join('\n')}
 *   ${LATIN_REFERENCE_REL}  sha256 ${sha(latinBytes)}
 * Excluded  : by the licence gate (licence in ${LICENCE_ALLOWLIST.join(', ')} and file confidence verified)
${Object.entries(EXCLUDED).map(([id, why]) => ` *   ${id} — ${why}`).join('\n')}
 *
 * Every number is read from font files by the corpus extractor (head, hhea, OS/2, glyf bounding boxes, GPOS mark
 * anchors). Nothing was rendered: no browser or shaping engine confirms these positions.
 *
 * Units and signs. All lengths are font units; divide by \`unitsPerEm\` for em. \`descent\` and every extent depth
 * are POSITIVE distances below the baseline (the corpus stores them as negative y). An extent is
 * \`[top, depth]\`: the highest and the deepest ink any measured file of the family reaches in that scenario —
 * the envelope over the measured weights, not one weight.
 *   unvocalised  letters, both digit sets and Arabic punctuation, no tashkeel
 *   singleMark   any one tashkeel mark on any letter form
 *   fullStack    shadda with a vowel above it, with the deepest single mark below
 *   latinBasic   Basic Latin of the same family, or null when the family has no Latin letters
 * \`ascent\` / \`descent\` / \`lineGap\` are the hhea set. \`alternates\` is the other set a browser may use (OS/2 typo
 * when USE_TYPO_METRICS is set, otherwise OS/2 win) when it differs from hhea; which platform uses which set is
 * general knowledge of browser behaviour, not something the corpus tested.
 * \`xHeight\` and \`capHeight\` are the values DECLARED in OS/2 (null when the font declares 0), not outline
 * measurements. The corpus does not measure Arabic tooth or loop heights, so none is carried here.
 * \`corpusBounds\` are the corpus's own derived line-height bounds, kept because they use per-file metrics this
 * table does not carry; the runtime takes the larger of its own computation and these.
 * \`confidence\` is the corpus's file confidence; Latin reference faces come from a report file with no provenance
 * record and are \`unrated\`. \`category\` and \`interfaceText\` are authored labels, not measurements.
 */

export type FontCategory = ${CATEGORIES.map((c) => `'${c}'`).join(' | ')}
export type FontConfidence = 'verified' | 'needs-review' | 'unrated'
/** How the ten digits of a set get one advance width: by default, through the \`tnum\` feature, not at all, or the set is missing. */
export type DigitWidth = 'default' | 'tnum' | 'none' | 'absent'
/**
 * heaviest-weight-not-measured     the heaviest measured file is lighter than the heaviest listed weight: bold reaches further than the extents say
 * cursive-attachment-not-modelled  the font uses GPOS cursive attachment, which the extractor does not apply: real extents can exceed these
 * file-excluded-from-bounds        the corpus measured a file and left it out of the bounds because of a font defect
 * instance-metrics-differ          a measured static instance has other vertical metrics than the primary file, whose metrics are the ones carried here
 */
export type FontLimit = 'heaviest-weight-not-measured' | 'cursive-attachment-not-modelled' | 'file-excluded-from-bounds' | 'instance-metrics-differ'

export interface VerticalMetricSet {
  readonly source: 'hhea' | 'typo' | 'win'
  readonly ascent: number
  /** Positive distance below the baseline. */
  readonly descent: number
  readonly lineGap: number
}

/** \`[top, depth]\` in font units: highest ink above and deepest ink below the baseline (depth is positive). */
export type InkExtent = readonly [top: number, depth: number]

export interface FontMetrics {
  readonly id: string
  readonly family: string
  readonly category: FontCategory
  /** Authored in the corpus: a candidate for interface text (false: display, calligraphic or colour faces). */
  readonly interfaceText: boolean
  readonly license: string
  readonly confidence: FontConfidence
  readonly unitsPerEm: number
  readonly ascent: number
  readonly descent: number
  readonly lineGap: number
  readonly alternates: readonly VerticalMetricSet[]
  readonly xHeight: number | null
  readonly capHeight: number | null
  readonly weights: readonly number[]
  readonly variable: boolean
  readonly italic: boolean
  /** usWeightClass of the files the extents were measured from. */
  readonly measuredWeights: readonly number[]
  readonly extents: {
    readonly unvocalised: InkExtent
    readonly singleMark: InkExtent
    readonly fullStack: InkExtent
    readonly latinBasic: InkExtent | null
  }
  readonly digits: { readonly latin: DigitWidth; readonly arabicIndic: DigitWidth; readonly extendedArabicIndic: DigitWidth }
  readonly coversTashkeel: boolean
  readonly limits: readonly FontLimit[]
  /**
   * The corpus's own derived bounds per scenario, \`[stacking, containment]\` as unitless line heights rounded up to
   * 0.01. They are the maximum over the measured files using each file's own vertical metrics, which this table
   * does not carry per file. The corpus names three of them: ui = unvocalisedWithLatin containment,
   * body = singleMark stacking, withTashkeel = fullStack stacking.
   */
  readonly corpusBounds: {
    readonly unvocalised: CorpusBound
    readonly unvocalisedWithLatin: CorpusBound
    readonly singleMark: CorpusBound
    readonly fullStack: CorpusBound
  }
}

/** \`[stacking, containment]\`: unitless line heights derived by the corpus, rounded up to 0.01. */
export type CorpusBound = readonly [stacking: number, containment: number]

/** A Latin face measured by the same extractor. Used as the other half of a font pairing. */
export interface LatinFaceMetrics {
  readonly id: string
  readonly family: string
  readonly confidence: FontConfidence
  readonly unitsPerEm: number
  readonly ascent: number
  readonly descent: number
  readonly lineGap: number
  readonly xHeight: number
  readonly capHeight: number
  readonly latinBasic: InkExtent
}
`

const body = `
export const FONT_METRICS_CORPUS_COMMIT = '${CORPUS_COMMIT}'

/** ${fonts.length} measured Arabic families, sorted by id. */
export const FONT_METRICS: readonly FontMetrics[] = [
${fonts.map((f) => f.text).join('\n')}
]

/** ${latin.length} Latin reference faces, sorted by id. */
export const LATIN_REFERENCE_FACES: readonly LatinFaceMetrics[] = [
${latin.map((f) => f.text).join('\n')}
]
`

const output = header + body
const target = path.join(repoRoot, OUTPUT)
if (check) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null
  if (current !== output) fail(`${OUTPUT} is stale: run the generator without --check`)
  console.log(`fonts.mjs: ${OUTPUT} is up to date (${fonts.length} Arabic families, ${latin.length} Latin faces)`)
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, output)
  console.log(`fonts.mjs: wrote ${OUTPUT} (${fonts.length} Arabic families, ${latin.length} Latin faces, ${output.length} bytes)`)
}
