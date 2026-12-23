/**
 * The fairness rules, as code. A case counts only when this file says so; the runner and the report have no other
 * way to give a case weight. The rules in words, and what was left out, are in FAIRNESS.md.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BenchCase, BenchTask } from './types.ts'

export const BENCH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(BENCH, '..')

/** What an expected result may lean on besides the words of the request. Public, and not ours. */
export const STANDARDS: Record<string, { title: string; url: string }> = {
  'unicode-nd': { title: 'Unicode Standard, ch. 9.2 (Arabic digits, decimal and thousands separators U+066B and U+066C)', url: 'https://www.unicode.org/versions/latest/' },
  'uax9': { title: 'UAX #9, Unicode Bidirectional Algorithm', url: 'https://www.unicode.org/reports/tr9/' },
  'uax15': { title: 'UAX #15, Unicode Normalization Forms (canonical equivalence)', url: 'https://www.unicode.org/reports/tr15/' },
  'uax29': { title: 'UAX #29, Unicode Text Segmentation (user-perceived characters)', url: 'https://www.unicode.org/reports/tr29/' },
  'cldr-plurals': { title: 'Unicode CLDR, Language Plural Rules (Arabic)', url: 'https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html' },
  'cldr-numbers': { title: 'Unicode CLDR, number symbols of ar-EG, ar-SA and ar-KW', url: 'https://cldr.unicode.org/' },
  'cldr-dates': { title: 'Unicode CLDR, Arabic date patterns (U+200F before each slash)', url: 'https://cldr.unicode.org/' },
  'cldr-collation': { title: 'Unicode CLDR, collation for Arabic (ar)', url: 'https://www.unicode.org/reports/tr35/tr35-collation.html' },
  'iso4217': { title: 'ISO 4217, minor units (EGP 2, SAR 2, KWD 3)', url: 'https://www.iso.org/iso-4217-currency-codes.html' },
  'e164': { title: 'ITU-T E.164 and the Egyptian and Saudi national numbering plans', url: 'https://www.itu.int/oth/T0202.aspx?parent=T0202' },
  'umm-al-qura': { title: 'Umm al-Qura calendar table (ICU islamic-umalqura)', url: 'https://unicode-org.github.io/icu/userguide/datetime/calendar/' },
  'wcag-22': { title: 'WCAG 2.2: 1.3.1, 3.3.1, 3.3.2, 4.1.2', url: 'https://www.w3.org/TR/WCAG22/' },
  'html': { title: 'HTML Living Standard: dir, bdi, and value sanitization of input types', url: 'https://html.spec.whatwg.org/' },
}

interface BlindSpot {
  id: string
  status: string
  needs_review: boolean
}

let catalogue: Map<string, BlindSpot> | undefined
function blindSpots(): Map<string, BlindSpot> {
  catalogue ??= new Map((JSON.parse(fs.readFileSync(path.join(REPO, 'docs/arabic/blind-spots.cases.json'), 'utf8')) as BlindSpot[]).map((b) => [b.id, b]))
  return catalogue
}

const fixtures = new Map<string, Set<string>>()
function fixtureIds(file: string): Set<string> {
  let ids = fixtures.get(file)
  if (!ids) {
    const json = JSON.parse(fs.readFileSync(path.join(REPO, 'knowledge/data/fixtures', path.basename(file)), 'utf8')) as { data: { cases: { id: string }[] } }
    ids = new Set(json.data.cases.map((c) => c.id))
    fixtures.set(file, ids)
  }
  return ids
}

export type Standing = { scored: true } | { scored: false; reason: string }

/** The only gate to the score. */
export function standing(task: BenchTask, item: BenchCase, spots: ReadonlyMap<string, BlindSpot> = blindSpots()): Standing {
  if (item.cls === 'convention') return { scored: false, reason: 'convention' }
  for (const source of item.sources) {
    const [kind, ref = ''] = source.split(':')
    if (kind === 'blind-spot') {
      const spot = spots.get(ref)
      if (!spot) return { scored: false, reason: `unknown source ${source}` }
      if (spot.needs_review) return { scored: false, reason: `${ref} needs review` }
      if (spot.status !== 'fact') return { scored: false, reason: `${ref} is a ${spot.status}` }
    } else if (kind === 'fixture') {
      const [file = '', id = ''] = ref.split('#')
      if (!fixtureIds(file).has(id)) return { scored: false, reason: `unknown source ${source}` }
    } else if (source !== 'new') {
      return { scored: false, reason: `unknown source ${source}` }
    }
  }
  if (item.sources.length === 0) return { scored: false, reason: 'no source' }
  if (item.basis === null) return { scored: false, reason: 'no basis for the expected result' }
  if (item.basis.kind === 'standard') {
    return STANDARDS[item.basis.id] ? { scored: true } : { scored: false, reason: `unknown standard ${item.basis.id}` }
  }
  const { en, ar } = item.basis
  if (en === '' || ar === '' || !task.request.en.includes(en) || !task.request.ar.includes(ar)) {
    return { scored: false, reason: 'the quoted words are not in the request' }
  }
  return { scored: true }
}
