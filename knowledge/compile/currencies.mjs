#!/usr/bin/env node
/**
 * knowledge/compile/currencies.mjs — compiles the currency records of the research corpus, and the two Arabic
 * currency number formats CLDR states, into one small runtime table for @hayzo/arabic/money.
 *
 * Plain Node, no dependencies, deterministic output (no dates, no host paths in the emitted file).
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/currencies.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/currencies.mjs --check  # exit 1 when the file is stale
 *
 * The corpus root is `process.env.HAYZO_KB`, or `./knowledge/data` when the variable is not set.
 *
 * Emits
 *   packages/arabic/src/generated/currencies.ts
 *
 * What is copied
 *   data/currencies/<ISO 4217>.json   every record the corpus has: code, numeric code, ISO minor digits, CLDR
 *                                     display digits, Arabic and English names, CLDR count forms, symbols
 *                                     (standard, narrow, variant sign), subunit name / ratio / hand-written
 *                                     Arabic count forms, regions, and the confidence the corpus gives each part.
 *   data/language/ar/number-patterns.json     the CLDR currency patterns of the `arab` and `latn` systems
 *   data/language/ar/numbering-systems.json   decimal, group, plus and minus symbols for ar-EG and ar-SA
 *
 * What is decided here and nowhere else
 *   - `countForms.ar` is emitted only when CLDR states all six plural categories (`plural.arStated`). The corpus
 *     also holds a fallback-filled view in which every category is the singular; shipping that view would turn
 *     "CLDR says nothing" into an ungrammatical form, so it becomes `null`.
 *   - Only ar-EG and ar-SA number symbols are emitted (the supported regions of this release).
 *   - Locale-specific symbol overrides (`symbol.byLocale`, all for unsupported regions) are not emitted.
 * Nothing is invented: a missing fact or a shape this script does not understand makes it fail.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/currencies.mjs'
const OUTPUT = 'packages/arabic/src/generated/currencies.ts'
const LOCALES = ['ar-EG', 'ar-SA']
const SYSTEMS = ['arab', 'latn']
const SIX = ['zero', 'one', 'two', 'few', 'many', 'other']
const FIVE = ['one', 'two', 'few', 'many', 'other']

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const kbRoot = path.resolve(process.env.HAYZO_KB ?? path.join(repoRoot, 'knowledge', 'data'))
const check = process.argv.includes('--check')

function fail(message) {
  console.error(`currencies.mjs: ${message}`)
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

/**
 * A TypeScript string literal. Everything outside printable ASCII and the basic Arabic letters and tashkeel is
 * written as a \uXXXX escape, so the emitted file contains no invisible character and can be reviewed.
 */
function str(value) {
  must(typeof value === 'string', `expected a string, got ${JSON.stringify(value)}`)
  let out = "'"
  for (const unit of value.split('')) {
    const code = unit.charCodeAt(0)
    if (unit === "'" || unit === '\\') out += `\\${unit}`
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0x0621 && code <= 0x0652)) out += unit
    else out += `\\u${code.toString(16).padStart(4, '0')}`
  }
  return `${out}'`
}
const isConfidence = (value) => value === 'verified' || value === 'needs-review'

// ---------------------------------------------------------------------------------------------- currencies

const currencyDir = path.join(kbRoot, 'currencies')
must(fs.existsSync(currencyDir), `corpus folder not found: currencies (corpus root: ${kbRoot}). Set HAYZO_KB to the corpus "data" folder.`)
const files = fs.readdirSync(currencyDir).filter((name) => name.endsWith('.json')).sort()
must(files.length > 0, 'no currency records in the corpus')

function compileCurrency(file) {
  const rel = `currencies/${file}`
  const record = read(rel)
  const d = record.data
  const code = d.code
  must(record.kind === 'currency' && /^[A-Z]{3}$/.test(code) && `${code}.json` === file && record.id === code, `${rel}: code, id and file name disagree`)
  must(/^\d{3}$/.test(d.numeric), `${rel}: numeric code`)
  must([0, 2, 3].includes(d.minorUnits), `${rel}: ISO minor units ${d.minorUnits} is not 0, 2 or 3`)
  must(Number.isInteger(d.cldrFractions?.digits) && d.cldrFractions.digits >= 0 && d.cldrFractions.digits <= 3, `${rel}: cldrFractions.digits`)
  must(d.name?.ar && d.name?.en, `${rel}: name`)
  must(d.symbol?.standard?.ar && d.symbol?.standard?.en, `${rel}: symbol.standard`)
  must(d.plural?.en?.one && d.plural?.en?.other && Array.isArray(d.plural?.arStated), `${rel}: plural`)
  must(isConfidence(record.provenance.confidence), `${rel}: provenance.confidence`)

  const fieldConfidence = new Map()
  for (const entry of d.fieldProvenance ?? []) {
    must(typeof entry.path === 'string' && isConfidence(entry.confidence), `${rel}: fieldProvenance entry`)
    fieldConfidence.set(entry.path, entry.confidence)
  }

  const allSix = SIX.every((category) => d.plural.arStated.includes(category))
  let countFormsAr = null
  if (allSix) {
    for (const category of SIX) must(typeof d.plural.ar?.[category] === 'string', `${rel}: plural.ar.${category} is stated but missing`)
    countFormsAr = `{ ${SIX.map((category) => `${category}: ${str(d.plural.ar[category])}`).join(', ')} }`
  }

  let subunit = 'null'
  if (d.subunit != null) {
    const s = d.subunit
    must(s.name?.ar && s.name?.en && Number.isInteger(s.perUnit) && s.perUnit > 1, `${rel}: subunit`)
    for (const category of FIVE) must(typeof s.plural?.ar?.[category] === 'string', `${rel}: subunit.plural.ar.${category}`)
    must(fieldConfidence.has('subunit') && fieldConfidence.has('subunit.plural'), `${rel}: subunit has no field confidence`)
    subunit =
      `{ name: { ar: ${str(s.name.ar)}, en: ${str(s.name.en)} }, perUnit: ${s.perUnit}, isMinorUnit: ${s.perUnit === 10 ** d.minorUnits}, ` +
      `countFormsAr: { ${FIVE.map((category) => `${category}: ${str(s.plural.ar[category])}`).join(', ')} }, ` +
      `confidence: ${str(fieldConfidence.get('subunit'))}, countFormsConfidence: ${str(fieldConfidence.get('subunit.plural'))} }`
  }

  const narrow = d.symbol.narrow ? `{ ar: ${str(d.symbol.narrow.ar)}, en: ${str(d.symbol.narrow.en)} }` : 'null'
  if (d.symbol.variant) must(d.symbol.variant.ar === d.symbol.variant.en, `${rel}: the variant sign differs between ar and en`)
  const variant = d.symbol.variant ? str(d.symbol.variant.ar) : 'null'
  must(Array.isArray(d.regions), `${rel}: regions`)

  const lines = [
    `  ${code}: {`,
    `    code: ${str(code)}, numeric: ${str(d.numeric)}, minorDigits: ${d.minorUnits}, cldrDigits: ${d.cldrFractions.digits},`,
    `    name: { ar: ${str(d.name.ar)}, en: ${str(d.name.en)} },`,
    `    countForms: { ar: ${countFormsAr ?? 'null'}, en: { one: ${str(d.plural.en.one)}, other: ${str(d.plural.en.other)} } },`,
    `    symbol: { ar: ${str(d.symbol.standard.ar)}, en: ${str(d.symbol.standard.en)} }, narrowSymbol: ${narrow}, variantSymbol: ${variant},`,
    `    subunit: ${subunit},`,
    `    regions: [${d.regions.map(str).join(', ')}],`,
    `    confidence: ${str(record.provenance.confidence)},`,
    `  },`,
  ]
  return { code, confidence: record.provenance.confidence, text: lines.join('\n') }
}

const currencies = files.map(compileCurrency)

// ------------------------------------------------------------------------------------------ number formats

const patternsFile = read('language/ar/number-patterns.json')
const systemsFile = read('language/ar/numbering-systems.json')
must(patternsFile.provenance.confidence === 'verified' && systemsFile.provenance.confidence === 'verified', 'number patterns or numbering systems are no longer marked verified: review before shipping them unmarked')

function symbolsFor(system, locale) {
  const groups = systemsFile.data.content.symbols?.[system]
  must(Array.isArray(groups), `numbering-systems.json: no symbols for ${system}`)
  const hit = groups.filter((group) => group.locales.includes(locale))
  must(hit.length === 1, `numbering-systems.json: ${hit.length} symbol groups for ${system} / ${locale}`)
  const out = {}
  for (const key of ['decimal', 'group', 'plusSign', 'minusSign']) {
    const value = hit[0].symbols[key]?.value
    must(typeof value === 'string' && value.length > 0, `numbering-systems.json: ${system} / ${locale} has no ${key}`)
    out[key] = value
  }
  return out
}

function patternsFor(system) {
  const currency = patternsFile.data.content.numberingSystems?.[system]?.currency
  must(currency?.patterns?.standard && currency.patterns.accounting, `number-patterns.json: no currency patterns for ${system}`)
  const unit = currency.unitPattern?.other
  must(typeof unit === 'string' && unit.includes('{0}') && unit.includes('{1}'), `number-patterns.json: unitPattern.other for ${system}`)
  const split = (pattern) => {
    const parts = pattern.split(';')
    must(parts.length <= 2 && parts.every((part) => part.includes('#,##0.00')), `number-patterns.json: unexpected pattern ${JSON.stringify(pattern)}`)
    return `{ positive: ${str(parts[0])}, negative: ${parts[1] === undefined ? 'null' : str(parts[1])} }`
  }
  const p = currency.patterns
  must(p['standard-noCurrency'] && p['accounting-noCurrency'], `number-patterns.json: no noCurrency patterns for ${system}`)
  return {
    standard: split(p.standard),
    standardAlpha: split(p['standard-alphaNextToNumber'] ?? p.standard),
    standardNoCurrency: split(p['standard-noCurrency']),
    accounting: split(p.accounting),
    accountingAlpha: split(p['accounting-alphaNextToNumber'] ?? p.accounting),
    accountingNoCurrency: split(p['accounting-noCurrency']),
    unitPattern: str(unit),
  }
}

const formatBlocks = LOCALES.map((locale) => {
  const systems = SYSTEMS.map((system) => {
    const s = symbolsFor(system, locale)
    const p = patternsFor(system)
    return [
      `    ${system}: {`,
      `      decimal: ${str(s.decimal)}, group: ${str(s.group)}, plusSign: ${str(s.plusSign)}, minusSign: ${str(s.minusSign)},`,
      `      standard: ${p.standard},`,
      `      standardAlpha: ${p.standardAlpha},`,
      `      standardNoCurrency: ${p.standardNoCurrency},`,
      `      accounting: ${p.accounting},`,
      `      accountingAlpha: ${p.accountingAlpha},`,
      `      accountingNoCurrency: ${p.accountingNoCurrency},`,
      `      unitPattern: ${p.unitPattern},`,
      `    },`,
    ].join('\n')
  })
  return `  '${locale}': {\n${systems.join('\n')}\n  },`
})

// -------------------------------------------------------------------------------------------------- output

const verified = currencies.filter((c) => c.confidence === 'verified').map((c) => c.code)
const hashes = sourceHashes

const header = `/* eslint-disable */
/**
 * GENERATED FILE — do not edit by hand. Currency table and CLDR Arabic currency formats for @hayzo/arabic/money.
 *
 * Generator: ${GENERATOR}
 * Corpus:    hayzo-kb @ ${CORPUS_COMMIT}
 * Sources (corpus path, sha256 prefix of the file read):
${hashes.map((entry) => ` *   ${entry.rel}  ${entry.sha}`).join('\n')}
 *
 * Confidence, as the corpus states it:
 *   - \`confidence\` on a record is the file-level value, i.e. the lowest of its parts. ${currencies.length - verified.length} of ${currencies.length} records are
 *     "needs-review"; verified: ${verified.join(', ') || 'none'}.
 *   - Everything in a record except \`subunit\` is a mechanical extract of CLDR 49.0.0 and ISO 4217 that the corpus
 *     marks verified. \`subunit.confidence\` covers the subunit name and ratio (two Wikipedia lists, CC-BY-SA-4.0),
 *     \`subunit.countFormsConfidence\` the Arabic count forms of the subunit, which were written by hand from grammar
 *     and come from no source. Both are "needs-review" wherever a subunit exists.
 *   - \`countForms.ar\` is null unless CLDR states all six plural categories for the currency.
 *   - The number formats are from two corpus files marked verified (CLDR 49.0.0 extracts).
 * Nothing here is legal, tax or compliance advice.
 */

export type CurrencyConfidence = 'verified' | 'needs-review'

export type KnownCurrencyCode = ${currencies.map((c) => `'${c.code}'`).join(' | ')}

export interface ArabicCountForms {
  zero: string
  one: string
  two: string
  few: string
  many: string
  other: string
}

export interface CurrencySubunit {
  name: { ar: string; en: string }
  /** How many of this subunit make one unit, as the corpus records it. */
  perUnit: number
  /** True when one subunit is exactly one ISO 4217 minor unit (perUnit === 10 ** minorDigits). */
  isMinorUnit: boolean
  /** Arabic forms by count: 1, 2, 3–10, 11–99, and after hundreds/thousands. Hand-written in the corpus. */
  countFormsAr: Omit<ArabicCountForms, 'zero'>
  confidence: CurrencyConfidence
  countFormsConfidence: CurrencyConfidence
}

export interface CurrencyRecord {
  code: KnownCurrencyCode
  /** ISO 4217 numeric code. */
  numeric: string
  /** ISO 4217 minor unit digits: the scale of stored minor units. */
  minorDigits: 0 | 2 | 3
  /** Fraction digits CLDR (and Intl.NumberFormat) displays. Differs from ISO for some currencies. */
  cldrDigits: number
  /** CLDR display names. The Arabic name is indefinite («جنيه مصري»). */
  name: { ar: string; en: string }
  /** CLDR count forms of the name. \`ar\` is null unless CLDR states all six categories. */
  countForms: { ar: ArabicCountForms | null; en: { one: string; other: string } }
  /** CLDR standard symbols, exactly as CLDR writes them (an Arabic abbreviation may end in U+200F). */
  symbol: { ar: string; en: string }
  narrowSymbol: { ar: string; en: string } | null
  /** CLDR alt="variant" symbol: the dedicated currency sign where one exists (for example U+20C1 for SAR). */
  variantSymbol: string | null
  subunit: CurrencySubunit | null
  /** ISO 3166 regions that use the currency, from CLDR. */
  regions: readonly string[]
  confidence: CurrencyConfidence
}

export interface CldrSignedPattern {
  positive: string
  /** null when CLDR states no negative sub-pattern: the minus sign is then put in front of the positive one. */
  negative: string | null
}

export interface CldrMoneyFormat {
  decimal: string
  group: string
  plusSign: string
  minusSign: string
  standard: CldrSignedPattern
  /** The pattern to use when the currency text next to the number is a letter. */
  standardAlpha: CldrSignedPattern
  /** The pattern for an amount shown without any currency text. */
  standardNoCurrency: CldrSignedPattern
  accounting: CldrSignedPattern
  accountingAlpha: CldrSignedPattern
  accountingNoCurrency: CldrSignedPattern
  /** Pattern for an amount followed by the currency name: {0} is the number, {1} the name. */
  unitPattern: string
}
`

const body = `
export const CURRENCY_CORPUS_COMMIT = '${CORPUS_COMMIT}'

export const CURRENCY_CODES: readonly KnownCurrencyCode[] = [${currencies.map((c) => `'${c.code}'`).join(', ')}]

export const CURRENCY_TABLE: Readonly<Record<KnownCurrencyCode, CurrencyRecord>> = {
${currencies.map((c) => c.text).join('\n')}
}

/** CLDR 49.0.0 currency formats for the two supported Arabic locales, per numbering system. */
export const CLDR_AR_MONEY_FORMAT: Readonly<Record<${LOCALES.map((l) => `'${l}'`).join(' | ')}, Readonly<Record<${SYSTEMS.map((s) => `'${s}'`).join(' | ')}, CldrMoneyFormat>>>> = {
${formatBlocks.join('\n')}
}
`

const output = header + body
const target = path.join(repoRoot, OUTPUT)
if (check) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null
  if (current !== output) fail(`${OUTPUT} is stale: run the generator without --check`)
  console.log(`currencies.mjs: ${OUTPUT} is up to date (${currencies.length} currencies)`)
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, output)
  console.log(`currencies.mjs: wrote ${OUTPUT} (${currencies.length} currencies, ${output.length} bytes)`)
}
