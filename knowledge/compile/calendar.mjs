#!/usr/bin/env node
/**
 * knowledge/compile/calendar.mjs — compiles the calendar part of the research corpus into small runtime tables.
 *
 * Plain Node, no dependencies, deterministic output (no dates, no host paths in the emitted files).
 *
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/calendar.mjs          # write
 *   HAYZO_KB=/path/to/hayzo-kb/data node knowledge/compile/calendar.mjs --check  # exit 1 when a file is stale
 *
 * The corpus root is `process.env.HAYZO_KB`, or `./knowledge/data` when the variable is not set.
 *
 * Emits
 *   packages/arabic/src/generated/umalqura.ts              Umm al-Qura month-length table, 1300–1600 AH
 *   packages/arabic/src/date/generated/calendar-data.ts    month / weekday / era names, date patterns, week facts
 *   packages/arabic/src/date/generated/date-fixtures.ts    the corpus `dates` fixture set (imported by tests only)
 *
 * Only EG and SA are compiled. Nothing is invented here: a fact that is missing from the corpus makes the
 * script fail, it is never filled in.
 */
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const CORPUS_COMMIT = 'b833d48'
const GENERATOR = 'knowledge/compile/calendar.mjs'
const REGIONS = ['EG', 'SA']

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const kbRoot = path.resolve(process.env.HAYZO_KB ?? path.join(repoRoot, 'knowledge', 'data'))
const check = process.argv.includes('--check')

function fail(message) {
  console.error(`calendar.mjs: ${message}`)
  process.exit(1)
}

function read(rel) {
  const file = path.join(kbRoot, rel)
  if (!fs.existsSync(file)) fail(`corpus file not found: ${rel} (corpus root: ${kbRoot}). Set HAYZO_KB to the corpus "data" folder.`)
  const json = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!json.provenance || !json.data) fail(`${rel}: not a corpus record (no provenance/data)`)
  return json
}

function must(condition, message) {
  if (!condition) fail(message)
}

/** Stable JSON-ish TypeScript literal: single quotes are not needed, JSON is valid TS. Invisible characters are escaped. */
function lit(value) {
  return JSON.stringify(value).replace(/[\u007f-\u009f\u00a0\u061c\u200b-\u200f\u202a-\u202f\u2066-\u2069\ufeff]/g, (c) =>
    `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
}

function upstream(record) {
  return record.provenance.sources.map((s) => `${s.name} ${s.version}`).filter((v, i, a) => a.indexOf(v) === i)
}

function header(title, sources, notes = []) {
  return [
    '/**',
    ` * GENERATED FILE — do not edit by hand. ${title}`,
    ' *',
    ` * Generator: ${GENERATOR}`,
    ` * Corpus commit: ${CORPUS_COMMIT}`,
    ' * Source files (relative to the corpus data root):',
    ...sources.map((s) => ` *   - ${s.file} — confidence: ${s.confidence}; upstream: ${s.upstream.join(', ')}`),
    ...(notes.length > 0 ? [' *', ...notes.map((n) => ` * ${n}`)] : []),
    ' */',
    '',
  ].join('\n')
}

const src = (file, record) => ({ file, confidence: record.provenance.confidence, upstream: upstream(record) })

// ───────────────────────────────────────────────────────────────── Umm al-Qura table

const tableFile = 'calendar/tables/islamic-umalqura.json'
const table = read(tableFile)
const t = table.data
must(t.tableOf === 'islamic-umalqura', `${tableFile}: tableOf is not islamic-umalqura`)
must(t.years.length === t.lastYear - t.firstYear + 1, `${tableFile}: year count does not match firstYear/lastYear`)

let masks = ''
let runningStart = t.years[0].startDay
let totalDays = 0
for (const [i, y] of t.years.entries()) {
  must(y.year === t.firstYear + i, `${tableFile}: years are not contiguous at ${y.year}`)
  const mask = Number.parseInt(y.mask, 16)
  must(Number.isInteger(mask) && mask >= 0 && mask <= 0xfff, `${tableFile}: bad mask for ${y.year}`)
  const lengths = []
  for (let m = 0; m < 12; m++) lengths.push(mask & (0x800 >> m) ? 30 : 29)
  must(lengths.join(' ') === y.monthLengths, `${tableFile}: mask and monthLengths disagree for ${y.year}`)
  const days = lengths.reduce((a, b) => a + b, 0)
  must(days === y.days, `${tableFile}: days sum is wrong for ${y.year}`)
  must(runningStart === y.startDay, `${tableFile}: startDay is not the cumulative sum at ${y.year}`)
  runningStart += days
  totalDays += days
  masks += mask.toString(16).padStart(3, '0')
}
must(totalDays === t.totals.days, `${tableFile}: totals.days does not match`)
const tableVerification = t.verification?.[0]
must(tableVerification && tableVerification.mismatchCount === 0, `${tableFile}: no clean verification record`)

const maskLines = []
for (let i = 0; i < masks.length; i += 90) maskLines.push(`  '${masks.slice(i, i + 90)}'`)

const umalquraOut =
  header('Umm al-Qura (islamic-umalqura) month lengths.', [src(tableFile, table)], [
    `The table is ICU's (${upstream(table).join('; ')}), not the official Umm al-Qura announcement: a published`,
    'date can differ by a day. Corpus verification record: compared day by day with',
    `Intl.DateTimeFormat (${tableVerification.daysCompared} days, ${tableVerification.mismatchCount} mismatches, ICU ${tableVerification.runtime.icu}).`,
    'Outside the table there is no Umm al-Qura data; callers must report "out of range".',
  ]) +
  [
    `/** Confidence of the source record in the corpus. */`,
    `export const UMALQURA_CONFIDENCE = ${lit(table.provenance.confidence)} as const`,
    `/** First and last Hijri year in the table (inclusive). */`,
    `export const UMALQURA_FIRST_YEAR = ${t.firstYear}`,
    `export const UMALQURA_LAST_YEAR = ${t.lastYear}`,
    `/** Julian day number of day 0 of the count the table uses. */`,
    `export const UMALQURA_EPOCH_JDN = ${t.epochJulianDay}`,
    `/** Days from the epoch to 1 Muharram of UMALQURA_FIRST_YEAR. */`,
    `export const UMALQURA_FIRST_START_DAY = ${t.years[0].startDay}`,
    `/** Gregorian dates of the first and last day in the table (ISO 8601). */`,
    `export const UMALQURA_GREGORIAN_FROM = ${lit(t.gregorianRange.from)}`,
    `export const UMALQURA_GREGORIAN_TO = ${lit(t.gregorianRange.to)}`,
    `/** Number of days the table covers. */`,
    `export const UMALQURA_TOTAL_DAYS = ${totalDays}`,
    `/**`,
    ` * One 12-bit mask per year as three hex digits, years in order. Bit 11 (0x800) is month 1 … bit 0 is month 12;`,
    ` * a set bit means 30 days, a clear bit 29 (the ICU encoding).`,
    ` */`,
    `export const UMALQURA_MONTH_MASKS =`,
    maskLines.join(' +\n'),
    '',
  ].join('\n')

// ───────────────────────────────────────────────────────────────── names, patterns, week facts

const gregoryFile = 'calendar/gregory.json'
const umalquraFile = 'calendar/islamic-umalqura.json'
const monthsFile = 'language/ar/gregorian-months.ar.json'
const weekdaysFile = 'language/ar/weekdays.json'
const patternsFile = 'language/ar/date-patterns.ar.json'
const gregory = read(gregoryFile)
const umalqura = read(umalquraFile)
const months = read(monthsFile)
const weekdays = read(weekdaysFile)
const patterns = read(patternsFile)

const LOCALES = REGIONS.map((r) => `ar-${r}`)
for (const tag of LOCALES) {
  must(months.data.scope.includes(tag), `${monthsFile}: scope does not include ${tag}`)
  must(patterns.data.scope.includes(tag), `${patternsFile}: scope does not include ${tag}`)
}
must(months.data.content.calendar === 'gregory', `${monthsFile}: not gregory`)
must(patterns.data.content.calendar === 'gregory', `${patternsFile}: not gregory`)
must((months.data.content.invisibleCharactersInNames ?? []).length === 0, `${monthsFile}: names carry invisible characters`)

const twelve = (list, pick, where) => {
  must(Array.isArray(list) && list.length === 12, `${where}: expected 12 months`)
  return list.map((m, i) => {
    must(m.index === i + 1, `${where}: month index out of order`)
    const v = pick(m)
    must(typeof v === 'string' && v.length > 0, `${where}: empty month name`)
    return v
  })
}

const mf = months.data.content.months.format
const gregorianMonthsAr = {
  wide: twelve(mf.wide, (m) => m.name, monthsFile),
  abbreviated: twelve(mf.abbreviated, (m) => m.name, monthsFile),
  narrow: twelve(mf.narrow, (m) => m.name, monthsFile),
}
must(
  twelve(gregory.data.months, (m) => m.name.ar, gregoryFile).join('|') === gregorianMonthsAr.wide.join('|'),
  `${gregoryFile} and ${monthsFile} disagree on Arabic month names`,
)
const gregorianMonthsEn = {
  wide: twelve(gregory.data.months, (m) => m.name.en, gregoryFile),
  abbreviated: twelve(gregory.data.months, (m) => m.abbreviation.en, gregoryFile),
}
const hijriMonthsAr = {
  wide: twelve(umalqura.data.months, (m) => m.name.ar, umalquraFile),
  abbreviated: twelve(umalqura.data.months, (m) => m.abbreviation.ar, umalquraFile),
}
const hijriMonthsEn = {
  wide: twelve(umalqura.data.months, (m) => m.name.en, umalquraFile),
  abbreviated: twelve(umalqura.data.months, (m) => m.abbreviation.en, umalquraFile),
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
must(weekdays.data.content.keys.join() === WEEKDAY_KEYS.join(), `${weekdaysFile}: unexpected weekday keys`)
const wd = weekdays.data.content.days.format
const pickDays = (width) => {
  const out = {}
  for (const k of WEEKDAY_KEYS) {
    must(typeof wd[width]?.[k] === 'string' && wd[width][k].length > 0, `${weekdaysFile}: missing ${width}.${k}`)
    out[k] = wd[width][k]
  }
  return out
}
const weekdaysAr = { wide: pickDays('wide'), short: pickDays('short'), narrow: pickDays('narrow') }

const era = (record, id, file) => {
  const e = record.data.eras.find((x) => x.id === id)
  must(e, `${file}: era ${id} not found`)
  return { ar: e.abbreviation.ar, en: e.abbreviation.en }
}
const eras = { gregory: era(gregory, 'ce', gregoryFile), 'islamic-umalqura': era(umalqura, 'ah', umalquraFile) }

const STYLES = ['full', 'long', 'medium', 'short']
const pickPatterns = (formats, where) => {
  const out = {}
  for (const s of STYLES) {
    must(typeof formats?.[s] === 'string', `${where}: missing ${s} date format`)
    out[s] = formats[s]
  }
  return out
}
const patternsAr = {
  gregory: pickPatterns(patterns.data.content.dateFormats, patternsFile),
  'islamic-umalqura': pickPatterns(umalqura.data.dateFormats?.ar, umalquraFile),
}
must(
  JSON.stringify(pickPatterns(gregory.data.dateFormats?.ar, gregoryFile)) === JSON.stringify(patternsAr.gregory),
  `${gregoryFile} and ${patternsFile} disagree on date formats`,
)
/** Field order of the numeric (short) pattern, e.g. "d‏/M‏/y" → day, month, year. */
const fieldOrder = (pattern, where) => {
  const order = []
  for (const ch of pattern) {
    const f = ch === 'd' ? 'day' : ch === 'M' ? 'month' : ch === 'y' ? 'year' : null
    if (f && !order.includes(f)) order.push(f)
  }
  must(order.length === 3, `${where}: short pattern does not have day, month and year`)
  return order
}
const numericOrderAr = fieldOrder(patternsAr.gregory.short, patternsFile)
must(
  fieldOrder(patternsAr['islamic-umalqura'].short, umalquraFile).join() === numericOrderAr.join(),
  'Gregorian and Hijri short patterns use different field orders',
)

const regionSources = []
const weekInfo = {}
const calendarsByRegion = {}
for (const code of REGIONS) {
  const file = `regions/${code}.json`
  const region = read(file)
  regionSources.push(src(file, region))
  const d = region.data
  must(d.code === code, `${file}: code mismatch`)
  const primary = d.locales.find((l) => l.primary)
  must(primary && primary.tag === `ar-${code}`, `${file}: primary locale is not ar-${code}`)
  must(primary.gregorianMonthNames === 'english-derived', `${file}: month-name family is not the one compiled here`)
  must(WEEKDAY_KEYS.includes(d.week.firstDay), `${file}: bad week.firstDay`)
  must(Array.isArray(d.week.weekend) && d.week.weekend.every((k) => WEEKDAY_KEYS.includes(k)), `${file}: bad week.weekend`)
  // Field-level confidence: the record says every field is extracted and verified except those listed in
  // data.fieldProvenance, which carry their own confidence. The file-level badge is the lowest of them.
  const own = (d.fieldProvenance ?? []).find((f) => f.path === 'week' || f.path.startsWith('week.'))
  const worldDefaults = (d.worldDefaults ?? []).filter((p) => p.startsWith('week.')).map((p) => p.slice(5))
  weekInfo[code] = {
    region: code,
    firstDay: d.week.firstDay,
    weekend: d.week.weekend,
    minimalDays: d.week.minDaysInFirstWeek,
    confidence: own ? own.confidence : 'verified',
    fileConfidence: region.provenance.confidence,
    worldDefaults,
    source: `${file} (${upstream(region)[0]})`,
  }
  // The corpus regions call the Gregorian calendar "gregorian" (CLDR id); the calendar record id is "gregory".
  calendarsByRegion[code] = d.calendars.map((c) => (c === gregory.data.cldrId ? gregory.data.id : c))
}

const dataSources = [
  src(monthsFile, months),
  src(weekdaysFile, weekdays),
  src(patternsFile, patterns),
  src(gregoryFile, gregory),
  src(umalquraFile, umalqura),
  ...regionSources,
]
const provenance = {
  gregorianMonthsAr: { file: monthsFile, confidence: months.provenance.confidence, scope: LOCALES },
  gregorianMonthsEn: { file: gregoryFile, confidence: gregory.provenance.confidence, scope: ['en'] },
  hijriMonthsAr: { file: umalquraFile, confidence: umalqura.provenance.confidence, scope: ['ar'] },
  hijriMonthsEn: { file: umalquraFile, confidence: umalqura.provenance.confidence, scope: ['en'] },
  weekdaysAr: { file: weekdaysFile, confidence: weekdays.provenance.confidence, scope: ['ar'] },
  eras: { file: `${gregoryFile}, ${umalquraFile}`, confidence: umalqura.provenance.confidence, scope: ['ar', 'en'] },
  patternsAr: { file: `${patternsFile}, ${umalquraFile}`, confidence: patterns.provenance.confidence, scope: LOCALES },
  weekInfo: {
    file: REGIONS.map((r) => `regions/${r}.json`).join(', '),
    confidence: 'see each entry (field-level) and fileConfidence (file-level)',
    scope: REGIONS,
  },
}

const calendarDataOut =
  header('Calendar names, date patterns and week facts for ar-EG and ar-SA.', dataSources, [
    'Region files are "needs-review" at file level because one authored field (dialectGroup) is; the week',
    'fields are CLDR extracts. Each WEEK_INFO entry carries both the field-level and the file-level confidence.',
    '"verified" means "equals the upstream source", not "confirmed against law or practice in the country".',
    'English weekday names and English date patterns are not in the corpus and are not in this file.',
  ]) +
  [
    `export type GeneratedConfidence = 'verified' | 'needs-review' | 'unverified'`,
    '',
    `/** Where each table below comes from. */`,
    `export const CALENDAR_DATA_PROVENANCE = ${lit(provenance)} as const`,
    '',
    `/** Gregorian month names used by ar-EG and ar-SA (CLDR "ar"; the Levantine and Maghrebi families are other files). */`,
    `export const GREGORIAN_MONTHS_AR = ${lit(gregorianMonthsAr)} as const`,
    `export const GREGORIAN_MONTHS_EN = ${lit(gregorianMonthsEn)} as const`,
    `export const HIJRI_MONTHS_AR = ${lit(hijriMonthsAr)} as const`,
    `export const HIJRI_MONTHS_EN = ${lit(hijriMonthsEn)} as const`,
    '',
    `/** Arabic weekday names keyed by weekday id. */`,
    `export const WEEKDAYS_AR = ${lit(weekdaysAr)} as const`,
    '',
    `/** Era abbreviations of the current era of each calendar. */`,
    `export const ERAS = ${lit(eras)} as const`,
    '',
    `/** CLDR date patterns for Arabic. The numeric patterns carry U+200F before each "/" (escaped below). */`,
    `export const DATE_PATTERNS_AR = ${lit(patternsAr)} as const`,
    `/** Field order of the Arabic numeric pattern. */`,
    `export const NUMERIC_ORDER_AR = ${lit(numericOrderAr)} as const`,
    '',
    `/** Week facts by region. Only the regions listed here are supported. */`,
    `export const WEEK_INFO = ${lit(weekInfo)} as const`,
    `/** Calendars CLDR lists for the region, most preferred first (ids as Intl uses them). */`,
    `export const REGION_CALENDARS = ${lit(calendarsByRegion)} as const`,
    '',
  ].join('\n')

// ───────────────────────────────────────────────────────────────── fixtures (tests only)

const fixturesFile = 'fixtures/dates.json'
const fixtures = read(fixturesFile)
const cases = fixtures.data.cases.map((c) => {
  const expected = c.expected ? { ...c.expected } : null
  if (expected) {
    // Code-point arrays repeat the strings; the strings are kept exactly (invisible characters are escaped).
    delete expected.longCodePoints
    delete expected.shortCodePoints
  }
  return { id: c.id, input: c.input, expected, tags: c.tags ?? [] }
})
const byOperation = {}
for (const c of cases) byOperation[c.input.operation] = (byOperation[c.input.operation] ?? 0) + 1

const fixturesOut =
  header('The corpus "dates" fixture set. Imported by tests only; never by runtime code.', [src(fixturesFile, fixtures)], [
    `Cases: ${cases.length} (${Object.entries(byOperation)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}). Cases with expected: null are tagged needs-expected in the corpus.`,
    'Expected values are ICU output recorded by the corpus (a second opinion, not the authority) or hand-written',
    'readings. The set is "needs-review" in the corpus and stays so here.',
  ]) +
  [
    `export interface DateFixtureCase {`,
    `  id: string`,
    `  input: { operation: string } & Record<string, unknown>`,
    `  expected: Record<string, unknown> | null`,
    `  tags: readonly string[]`,
    `}`,
    '',
    `export const DATE_FIXTURES_CONFIDENCE = ${lit(fixtures.provenance.confidence)} as const`,
    '',
    `export const DATE_FIXTURES: readonly DateFixtureCase[] = [`,
    ...cases.map((c) => `  ${lit(c)},`),
    `]`,
    '',
  ].join('\n')

// ───────────────────────────────────────────────────────────────── write / check

const outputs = [
  ['packages/arabic/src/generated/umalqura.ts', umalquraOut],
  ['packages/arabic/src/date/generated/calendar-data.ts', calendarDataOut],
  ['packages/arabic/src/date/generated/date-fixtures.ts', fixturesOut],
]

let stale = 0
for (const [rel, content] of outputs) {
  const file = path.join(repoRoot, rel)
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
  if (current === content) {
    console.log(`unchanged  ${rel}`)
    continue
  }
  if (check) {
    console.error(`stale      ${rel}`)
    stale++
    continue
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  console.log(`written    ${rel} (${Buffer.byteLength(content)} bytes)`)
}
if (stale > 0) process.exit(1)
