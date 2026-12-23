/** Scores the engine against labelled messages: precision, recall, and how often a wrong value was marked certain. */
import { normalizeNameForMatch } from '../../names/index'
import { foldWord } from '../../quantity/fold'
import { extractFields, type Confidence, type ItemValue } from '../index'
import { CATALOGUE, PLACES, TODAY, type Gold, type LabelledMessage, type Product } from './shared.fixture'

export const SCHEMA = {
  name: 'name', phone: 'phone', money: 'money', items: { kind: 'items', catalogue: CATALOGUE }, date: 'date', place: { kind: 'place', places: PLACES },
  street: 'street', building: 'building', floor: 'floor', apartment: 'apartment', landmark: 'landmark', iban: 'iban', code: 'code', note: 'note',
} as const

export type FieldName = keyof Gold
export const FIELDS = Object.keys(SCHEMA) as FieldName[]

export interface FieldScore {
  /** Values in the labels, values returned, and values that are both. */
  gold: number
  found: number
  right: number
  certain: number
  wrongCertain: number
}
export interface Miss {
  id: string
  field: FieldName
  text: string
  expected: string
  got: string
  confidence: Confidence | null
}
export interface Score {
  fields: Record<FieldName, FieldScore>
  misses: Miss[]
  wrongCertain: Miss[]
  /** Messages whose «more than one person or order» flag is wrong. */
  multiple: string[]
}

const canonical = (field: FieldName, value: string): string => {
  if (field === 'name') return normalizeNameForMatch(value)
  if (field === 'date' || field === 'phone' || field === 'iban' || field === 'money') return value
  return foldWord(value).replace(/[\s.]/g, '')
}

const showItem = (v: ItemValue<Product>): string => {
  const q = v.quantity
  if (!q) return `${v.name}=?`
  return `${v.name}=${q.value.den === '1' ? q.value.num : `${q.value.num}/${q.value.den}`}${q.unit ? ` ${q.unit}` : ''}`
}

export function read(m: LabelledMessage): { values: Partial<Record<FieldName, Array<{ value: string; confidence: Confidence }>>>; multiple: boolean } {
  const { fields: f, multiple } = extractFields(m.text, SCHEMA, { region: m.region, today: TODAY })
  const values: Partial<Record<FieldName, Array<{ value: string; confidence: Confidence }>>> = {}
  const put = (field: FieldName, value: string, confidence: Confidence): void => {
    ;(values[field] ??= []).push({ value, confidence })
  }
  if (f.phone) put('phone', f.phone.value.e164, f.phone.confidence)
  if (f.money) put('money', `${(f.money.value.minor / 100).toFixed(2).replace(/\.00$/, '')} ${f.money.value.currency}`, f.money.confidence)
  if (f.date) put('date', f.date.value.iso, f.date.confidence)
  if (f.code) put('code', f.code.value.code, f.code.confidence)
  for (const k of ['name', 'place', 'street', 'building', 'floor', 'apartment', 'landmark', 'iban', 'note'] as const) {
    const x = f[k]
    if (x) put(k, x.value, x.confidence)
  }
  for (const i of f.items ?? []) put('items', showItem(i.value as ItemValue<Product>), i.confidence)
  return { values, multiple: multiple !== null }
}

export function score(messages: readonly LabelledMessage[]): Score {
  const fields = Object.fromEntries(FIELDS.map((f) => [f, { gold: 0, found: 0, right: 0, certain: 0, wrongCertain: 0 }])) as Record<FieldName, FieldScore>
  const out: Score = { fields, misses: [], wrongCertain: [], multiple: [] }
  for (const m of messages) {
    const { values, multiple } = read(m)
    if (multiple !== (m.multiple === true)) out.multiple.push(m.id)
    for (const field of FIELDS) {
      const s = fields[field]
      const got = values[field] ?? []
      const label = m.gold[field]
      // Every entry of `wanted` is one value, given as the spellings that count as it.
      const wanted: string[][] = label === undefined ? [] : field === 'items' ? (label as string[]).map(itemOptions) : [Array.isArray(label) ? label : [label]]
      s.gold += wanted.length
      const open = [...wanted]
      for (const g of got) {
        s.found++
        if (g.confidence === 'certain') s.certain++
        const at = open.findIndex((options) => options.some((o) => canonical(field, o) === canonical(field, g.value)))
        const options = at >= 0 ? (open.splice(at, 1)[0] as string[]) : null
        if (options) s.right++
        const miss: Miss = { id: m.id, field, text: m.text, expected: wanted.map((w) => w.join(' | ')).join(' ; ') || '(absent)', got: g.value, confidence: g.confidence }
        // A certain answer where the message allows several is wrong even when it is one of them.
        if (g.confidence === 'certain' && (!options || options.length > 1)) {
          s.wrongCertain++
          out.wrongCertain.push(miss)
        }
        if (!options) out.misses.push(miss)
      }
      for (const options of open) out.misses.push({ id: m.id, field, text: m.text, expected: options.join(' | '), got: '(nothing)', confidence: null })
    }
  }
  return out
}

/** «a|b=2 kg» accepts either product. */
function itemOptions(label: string): string[] {
  const [names = '', quantity = ''] = label.split('=')
  return names.split('|').map((n) => `${n}=${quantity}`)
}

const pct = (a: number, b: number): string => (b === 0 ? '—' : `${((100 * a) / b).toFixed(1)}%`)

export function report(s: Score): string {
  const rows = FIELDS.map((f) => {
    const x = s.fields[f]
    return `${f.padEnd(10)} P ${pct(x.right, x.found).padStart(6)}  R ${pct(x.right, x.gold).padStart(6)}  gold ${String(x.gold).padStart(3)}  found ${String(x.found).padStart(3)}  certain ${String(x.certain).padStart(3)}  wrong-certain ${x.wrongCertain}`
  })
  return rows.join('\n')
}
