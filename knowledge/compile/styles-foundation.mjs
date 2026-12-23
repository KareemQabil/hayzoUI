#!/usr/bin/env node
/**
 * Compiles the regional defaults the experience model needs (default locale, numerals, hour cycle, currency,
 * week start, weekend, calendars, time zones) from the research corpus into one small runtime table.
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/styles-foundation.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/styles-foundation.mjs --check  # fail if stale
 *
 * Input : <corpus>/regions/EG.json, <corpus>/regions/SA.json   (corpus = $HAYZO_KB or ./knowledge/data)
 * Output: packages/styles/src/generated/region-defaults.ts
 *
 * Plain Node, no dependencies, deterministic: no clock, no locale, no network; the same corpus gives the same bytes.
 * Only EG and SA are compiled. Every other region stays out of the table so the runtime reports it as unsupported.
 *
 * Confidence: the corpus says "every field is extracted and verified, except those listed in data.fieldProvenance,
 * which carry their own confidence; the file-level confidence is the lowest of them". So each emitted fact carries
 * its own confidence (`verified` unless fieldProvenance covers its path) and the file-level badge is kept beside it.
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REGIONS = ['EG', 'SA']
const CORPUS_COMMIT = process.env.HAYZO_KB_COMMIT || 'b833d48'
const GENERATOR = 'knowledge/compile/styles-foundation.mjs'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const corpus = resolve(process.env.HAYZO_KB || join(root, 'knowledge', 'data'))
const outputPath = join(root, 'packages', 'styles', 'src', 'generated', 'region-defaults.ts')

const ISO_WEEKDAY = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 }
const NUMBERING_SYSTEMS = ['arab', 'latn', 'arabext']
const HOUR_CYCLES = ['h11', 'h12', 'h23', 'h24']
const CONFIDENCES = ['verified', 'needs-review', 'unverified']

function fail(message) {
  console.error(`styles-foundation: ${message}`)
  process.exit(1)
}

function weekday(region, field, value) {
  const iso = ISO_WEEKDAY[value]
  if (!iso) fail(`${region}: ${field} is "${value}", expected one of ${Object.keys(ISO_WEEKDAY).join(', ')}.`)
  return iso
}

function oneOf(region, field, value, allowed) {
  if (!allowed.includes(value)) fail(`${region}: ${field} is ${JSON.stringify(value)}, expected one of ${allowed.join(', ')}.`)
  return value
}

function compileRegion(code) {
  const relative = `regions/${code}.json`
  let text
  try {
    text = readFileSync(join(corpus, relative), 'utf8')
  } catch {
    fail(`cannot read ${join(corpus, relative)}. Set HAYZO_KB to the corpus data directory.`)
  }
  const file = JSON.parse(text)
  const data = file.data
  if (file.kind !== 'region' || file.schemaVersion !== 1 || data?.code !== code) fail(`${relative} is not a schemaVersion 1 region file for ${code}.`)

  const fileConfidence = oneOf(code, 'provenance.confidence', file.provenance?.confidence, CONFIDENCES)
  const exceptions = Array.isArray(data.fieldProvenance) ? data.fieldProvenance : []
  const worldDefaults = Array.isArray(data.worldDefaults) ? data.worldDefaults : []
  /** A fact is verified unless fieldProvenance covers its path (exactly or as a parent). */
  const fact = (path, value) => {
    const exception = exceptions.find((entry) => path === entry.path || path.startsWith(`${entry.path}.`) || path.startsWith(`${entry.path}[`))
    const confidence = exception ? oneOf(code, `fieldProvenance(${exception.path}).confidence`, exception.confidence, CONFIDENCES) : 'verified'
    return { value, confidence, path, ...(worldDefaults.includes(path) ? { worldDefault: true } : {}) }
  }

  const locales = Array.isArray(data.locales) ? data.locales : []
  const primary = locales.filter((locale) => locale.primary === true)
  if (primary.length !== 1) fail(`${code}: expected exactly one primary locale, found ${primary.length}.`)
  const index = locales.indexOf(primary[0])
  const locale = primary[0]
  if (!Array.isArray(data.timeZones) || data.timeZones.length === 0) fail(`${code}: timeZones is empty.`)
  if (!Array.isArray(data.calendars) || data.calendars.length === 0) fail(`${code}: calendars is empty.`)
  if (!/^[A-Z]{3}$/.test(data.currency?.primary ?? '')) fail(`${code}: currency.primary is not an ISO 4217 code.`)

  return {
    relative,
    sha256: createHash('sha256').update(text).digest('hex'),
    sources: (file.provenance?.sources ?? []).map((source) => `${source.name} ${source.version}`),
    entry: {
      region: code,
      name: data.name,
      fileConfidence,
      needsReview: exceptions.filter((entry) => entry.confidence !== 'verified').map((entry) => entry.path).sort(),
      locale: fact(`locales[${index}].tag`, locale.tag),
      numberingSystem: fact(`locales[${index}].defaultNumberingSystem`, oneOf(code, 'defaultNumberingSystem', locale.defaultNumberingSystem, NUMBERING_SYSTEMS)),
      hourCycle: fact(`locales[${index}].hourCycle`, oneOf(code, 'hourCycle', locale.hourCycle, HOUR_CYCLES)),
      currency: fact('currency.primary', data.currency.primary),
      firstDayOfWeek: fact('week.firstDay', weekday(code, 'week.firstDay', data.week?.firstDay)),
      weekend: fact('week.weekend', (data.week?.weekend ?? []).map((day) => weekday(code, 'week.weekend', day))),
      calendars: fact('calendars', [...data.calendars]),
      timeZones: fact('timeZones', [...data.timeZones]),
    },
  }
}

const compiled = REGIONS.map(compileRegion)
const sources = [...new Set(compiled.flatMap((region) => region.sources))].sort()

const literal = (value) => JSON.stringify(value).replace(/"/g, "'")
const factLine = (name, fact) =>
  `    ${name}: { value: ${literal(fact.value)}, confidence: ${literal(fact.confidence)}, path: ${literal(fact.path)}${fact.worldDefault ? ', worldDefault: true' : ''} },`

const body = compiled.map(({ entry }) => [
  `  ${entry.region}: {`,
  `    region: ${literal(entry.region)},`,
  `    name: { ar: ${literal(entry.name.ar)}, en: ${literal(entry.name.en)} },`,
  `    fileConfidence: ${literal(entry.fileConfidence)},`,
  `    needsReview: ${literal(entry.needsReview)},`,
  factLine('locale', entry.locale),
  factLine('numberingSystem', entry.numberingSystem),
  factLine('hourCycle', entry.hourCycle),
  factLine('currency', entry.currency),
  factLine('firstDayOfWeek', entry.firstDayOfWeek),
  factLine('weekend', entry.weekend),
  factLine('calendars', entry.calendars),
  factLine('timeZones', entry.timeZones),
  '  },',
].join('\n')).join('\n')

const output = `/**
 * GENERATED FILE — do not edit by hand. Regenerate with:
 *   HAYZO_KB=<corpus data dir> node ${GENERATOR}
 *
 * Generator : ${GENERATOR}
 * Corpus    : hayzo-kb @ ${CORPUS_COMMIT}
 * Sources   :
${compiled.map((region) => ` *   data/${region.relative}  sha256 ${region.sha256}`).join('\n')}
 * Upstream  : ${sources.join('; ')}
 *
 * Regional defaults for the supported regions only (${REGIONS.join(', ')}). A region that is not a key of this table is
 * unsupported and must be reported as such — never approximated from a neighbour.
 *
 * Confidence is per fact: \`verified\` unless the corpus file lists the field in data.fieldProvenance. The corpus
 * file-level badge (the lowest confidence of any field in the file, including fields not compiled here) is kept in
 * \`fileConfidence\`, and \`needsReview\` names the fields of the source file that carry it. \`path\` is the JSON path
 * of the fact inside the source file's \`data\`. Weekdays are ISO-8601 numbers (Monday = 1 … Sunday = 7); the corpus
 * stores them as names. Calendars are CLDR identifiers in the corpus's order of preference ("gregorian" is the
 * calendar the engine calls "gregory").
 *
 * These are formatting defaults extracted from CLDR and tzdata. They are not legal, tax or compliance advice.
 */

export type CorpusConfidence = 'verified' | 'needs-review' | 'unverified'

export interface RegionFact<T> {
  readonly value: T
  readonly confidence: CorpusConfidence
  /** JSON path of the fact inside the source file's \`data\`. */
  readonly path: string
  /** True when CLDR does not state the fact for this country and the corpus recorded the world default. */
  readonly worldDefault?: true
}

export interface RegionDefaults {
  readonly region: SupportedRegion
  readonly name: { readonly ar: string; readonly en: string }
  /** The corpus file-level badge: the lowest confidence of any field in the source file. */
  readonly fileConfidence: CorpusConfidence
  /** Fields of the source file that are not verified (they are the reason for a needs-review badge). */
  readonly needsReview: readonly string[]
  readonly locale: RegionFact<string>
  readonly numberingSystem: RegionFact<'arab' | 'latn' | 'arabext'>
  readonly hourCycle: RegionFact<'h11' | 'h12' | 'h23' | 'h24'>
  readonly currency: RegionFact<string>
  readonly firstDayOfWeek: RegionFact<1 | 2 | 3 | 4 | 5 | 6 | 7>
  readonly weekend: RegionFact<readonly (1 | 2 | 3 | 4 | 5 | 6 | 7)[]>
  readonly calendars: RegionFact<readonly string[]>
  readonly timeZones: RegionFact<readonly string[]>
}

export const SUPPORTED_REGIONS = ${literal(REGIONS)} as const
export type SupportedRegion = (typeof SUPPORTED_REGIONS)[number]

export const REGION_DEFAULTS_SOURCE = {
  generator: ${literal(GENERATOR)},
  corpusCommit: ${literal(CORPUS_COMMIT)},
  files: ${literal(compiled.map((region) => `data/${region.relative}`))},
  upstream: ${literal(sources)},
} as const

export const REGION_DEFAULTS: Readonly<Record<SupportedRegion, RegionDefaults>> = {
${body}
}
`

if (process.argv.includes('--check')) {
  let current = ''
  try { current = readFileSync(outputPath, 'utf8') } catch { /* missing counts as stale */ }
  if (current !== output) fail(`${outputPath} is stale. Run the generator without --check.`)
  console.log(`styles-foundation: ${outputPath} is up to date.`)
} else {
  writeFileSync(outputPath, output)
  console.log(`styles-foundation: wrote ${outputPath} (${REGIONS.join(', ')}; corpus ${CORPUS_COMMIT}).`)
}
