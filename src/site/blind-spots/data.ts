/**
 * The catalogue of blind spots, read from docs/arabic at build time. Nothing is copied by hand: the cases come from
 * the JSON, the Arabic explanation from the same entry in the Markdown document.
 */
import rawEntries from '../../../docs/arabic/blind-spots.cases.json'
import markdown from '../../../docs/arabic/BLIND_SPOTS.md?raw'
import type { Bi } from '../prefs'
import { PROBLEMS_EN } from './problems.en'

export type SpotStatus = 'fact' | 'regional-convention' | 'style-choice'

export interface SpotCase {
  input: unknown
  expected: unknown
  note?: string
  codepoints?: Readonly<Record<string, string>>
}

export interface SpotEntry {
  id: string
  family: string
  owner: string
  status: SpotStatus
  name_ar: string
  name_en: string
  op: string
  needs_review: boolean
  verified: string
  rule_en: string
  cases: readonly SpotCase[]
}

export const ENTRIES = rawEntries as unknown as readonly SpotEntry[]
export const CASE_COUNT = ENTRIES.reduce((sum, e) => sum + e.cases.length, 0)

/** Family names in reading order. A family that appears in the data and not here is shown under its own id. */
const FAMILY_NAMES: Record<string, Bi> = {
  encoding: { ar: 'الترميز', en: 'Encoding' },
  tashkeel: { ar: 'التشكيل', en: 'Tashkeel' },
  'hamza-alef': { ar: 'الهمزة والألف', en: 'Hamza and alef' },
  digits: { ar: 'الأرقام', en: 'Digits' },
  'number-grammar': { ar: 'العدد والمعدود', en: 'Number grammar' },
  wording: { ar: 'الصياغة', en: 'Wording' },
  bidi: { ar: 'الاتجاه المختلط', en: 'Mixed direction' },
  input: { ar: 'الإدخال', en: 'Input' },
  collation: { ar: 'الترتيب', en: 'Sorting' },
  typography: { ar: 'الطباعة', en: 'Typography' },
  names: { ar: 'الأسماء', en: 'Names' },
  security: { ar: 'الأمان والهوية', en: 'Security' },
}
export const FAMILIES: readonly { id: string; name: Bi; entries: readonly SpotEntry[] }[] = [...new Set(ENTRIES.map((e) => e.family))].map((id) => ({
  id,
  name: FAMILY_NAMES[id] ?? { ar: id, en: id },
  entries: ENTRIES.filter((e) => e.family === id),
}))

export const STATUS_NAMES: Record<SpotStatus, Bi> = {
  fact: { ar: 'حقيقة ثابتة', en: 'Fixed fact' },
  'regional-convention': { ar: 'عرف إقليمي', en: 'Regional convention' },
  'style-choice': { ar: 'اختيار أسلوبي', en: 'Style choice' },
}

export interface SpotProse {
  what: string
  impact: string
  rule: string
}

/** The «ما يحدث», «الأثر» and «القاعدة» bullets of every `### ID · …` entry of the document. */
export function parseProse(source: string): Map<string, SpotProse> {
  const out = new Map<string, SpotProse>()
  for (const block of source.split(/^### /m).slice(1)) {
    const id = /^([A-Z]\d+) ·/.exec(block)?.[1]
    if (!id) continue
    const bullet = (name: string) => new RegExp(String.raw`^- \*\*${name}:\*\* (.+)$`, 'm').exec(block)?.[1]?.replace(/\*\*/g, '').trim() ?? ''
    out.set(id, { what: bullet('ما يحدث'), impact: bullet('الأثر'), rule: bullet('القاعدة') })
  }
  return out
}
const PROSE = parseProse(markdown)

export function describe(entry: SpotEntry): { what: Bi; impact: Bi | null; rule: Bi } {
  const ar = PROSE.get(entry.id)
  return {
    what: { ar: ar?.what || entry.name_ar, en: PROBLEMS_EN[entry.id] ?? entry.name_en },
    impact: ar?.impact ? { ar: ar.impact, en: '' } : null,
    rule: { ar: ar?.rule || entry.rule_en, en: entry.rule_en },
  }
}

/** `"text, headless numeric-input"` → package subpaths. */
export function owners(entry: SpotEntry): string[] {
  return entry.owner.split(',').map((part) => {
    const name = part.trim()
    if (name.startsWith('headless ')) return '@hayzo/headless/' + name.slice('headless '.length)
    if (['headless', 'react', 'styles', 'audit'].includes(name)) return '@hayzo/' + name
    return '@hayzo/arabic/' + name
  })
}
