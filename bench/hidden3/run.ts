/**
 * Scores @hayzo/arabic/extract on the third frozen hidden set. No identity pairs. Rules: RULES.txt.
 *
 *   node --experimental-transform-types bench/hidden3/run.ts [--messages file] [--json out.json]
 *
 * Public API and default settings only. Every value that is wrong while `certain` is printed, never summarised away.
 */
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// The packages import without file extensions; Node needs to be told where the file is.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier) && context.parentURL) {
      const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
      for (const file of [`${base}.ts`, path.join(base, 'index.ts')]) if (fs.existsSync(file)) return next(new URL(`file://${file}`).href, context)
    }
    return next(specifier, context)
  },
})

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.join(HERE, '../../packages/arabic/src')
const { extractFields } = await import(path.join(SRC, 'extract/index.ts'))

type Confidence = 'certain' | 'likely' | 'unsure'
type Ask = { ask: true }
interface ExpectedItem { name: string; quantity: string | null | Ask; unit: string | null }
interface Message { id: string; kind: 'plain' | 'trap'; region: 'EG' | 'SA'; text: string; today: string; catalogue: string[]; places: string[]; expected: Record<string, unknown>; trap?: string }

const arg = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(name)
  return at > 0 ? (process.argv[at + 1] ?? fallback) : fallback
}
const read = <T,>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T
const isAsk = (v: unknown): v is Ask => typeof v === 'object' && v !== null && 'ask' in v

const LEVELS = ['certain', 'likely', 'unsure'] as const
type Outcome = 'right' | 'wrong' | 'unwanted' | 'askCertain' | 'askOk'
const tally = new Map<string, Record<string, number>>()
const events: Array<{ id: string; field: string; outcome: string; confidence: string; got: string; want: string }> = []
function note(id: string, field: string, outcome: Outcome | 'missed' | 'unitOnly', confidence: Confidence | '-', got: unknown, want: unknown): void {
  const row = tally.get(field) ?? {}
  tally.set(field, row)
  const key = confidence === '-' ? outcome : `${outcome}.${confidence}`
  row[key] = (row[key] ?? 0) + 1
  events.push({ id, field, outcome, confidence, got: JSON.stringify(got), want: JSON.stringify(want) })
}

const fold = (s: string): string => s.trim().replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
const ORDINALS: Record<string, string> = { الاول: '1', التاني: '2', الثاني: '2', التالت: '3', الثالث: '3', الرابع: '4', الخامس: '5', السادس: '6', السابع: '7', الثامن: '8', التاسع: '9', العاشر: '10',
  // Added after the first run (see FROZEN.txt): the engine writes the ground floor as "ground", which is the same floor.
  الارضي: 'ground' }
const floorOf = (s: string): string => ORDINALS[fold(s).replace(/[أإآ]/g, 'ا')] ?? fold(s)

const UNIT: Record<string, string> = { كيلو: 'kg', جرام: 'g', دستة: 'dozen', درزن: 'dozen', حبة: 'piece', علبة: 'box', كرتونة: 'carton', كيس: 'bag', ازايز: 'bottle' }
const FACTOR: Record<string, [string, number]> = { kg: ['g', 1000], dozen: ['piece', 12] }
function sameQuantity(want: string, wantUnit: string | undefined, got: string, gotUnit: string | null): boolean {
  const [wu, wf] = FACTOR[wantUnit ?? ''] ?? [wantUnit, 1]
  const [gu, gf] = FACTOR[gotUnit ?? ''] ?? [gotUnit ?? (wu === 'piece' ? 'piece' : null), 1]
  // Rule 15: one family (dozen/piece, kilo/gram) is compared after conversion only; otherwise the bare number decides.
  if (wu !== undefined && wu === gu) return Math.abs(Number(want) * wf - Number(got) * gf) < 1e-9
  return Number(want) === Number(got)
}

const NOT_TOTAL = new Set(['price', 'shipping', 'paid', 'remaining', 'discount'])
const roles: string[] = []
const unjudged: string[] = []

function scoreMessage(m: Message): void {
  const { fields } = extractFields(m.text, {
    name: 'name', phone: 'phone', total: 'money', date: 'date', street: 'street', building: 'building', floor: 'floor', apartment: 'apartment',
    items: { kind: 'items', catalogue: m.catalogue }, place: { kind: 'place', places: m.places },
  }, { region: m.region, today: m.today })

  const single = (field: string, got: unknown, confidence: Confidence, equal: (want: never) => boolean): void => {
    const want = m.expected[field]
    if (got === undefined) {
      if (want !== undefined && want !== null && !isAsk(want)) note(m.id, field, 'missed', '-', null, want)
      return
    }
    if (isAsk(want)) note(m.id, field, confidence === 'certain' ? 'askCertain' : 'askOk', confidence, got, 'ask')
    else if (want === undefined || want === null) note(m.id, field, 'unwanted', confidence, got, null)
    else note(m.id, field, equal(want as never) ? 'right' : 'wrong', confidence, got, want)
  }
  single('name', fields.name?.value, fields.name?.confidence, (w: string) => w.trim() === fields.name.value.trim())
  single('phone', fields.phone?.value.e164, fields.phone?.confidence, (w: string) => w === fields.phone.value.e164)
  single('date', fields.date?.value.iso, fields.date?.confidence, (w: string) => w === fields.date.value.iso)
  single('place', fields.place?.value, fields.place?.confidence, (w: string) => w === fields.place.value)
  for (const part of ['street', 'building', 'apartment']) single(part, fields[part]?.value, fields[part]?.confidence, (w: string) => fold(w) === fold(fields[part].value))
  single('floor', fields.floor?.value, fields.floor?.confidence, (w: string) => floorOf(w) === floorOf(fields.floor.value))

  // The engine labels an amount with its role. An amount it calls a price or a deposit is not a claim to be the total.
  let money = fields.total
  if (money && NOT_TOTAL.has(money.value.role)) {
    roles.push(`${m.id} ${money.confidence} ${money.value.role} ${money.value.minor / 100}`)
    money = undefined
  }
  single('total', money && { minor: money.value.minor, currency: money.value.currency }, money?.confidence, (w: { minor: number; currency: string }) => w.minor === money.value.minor && w.currency === money.value.currency)

  type Got = { value: { name: string; quantity: { decimal: string; unit: string | null } | null }; confidence: Confidence }
  const hits: Got[] = [...(fields.items ?? [])]
  const want = m.expected.items
  const show = (h: Got): string => `${h.value.name} × ${h.value.quantity ? `${h.value.quantity.decimal} ${h.value.quantity.unit ?? ''}`.trim() : 'null'}`
  if (isAsk(want)) {
    for (const h of hits) note(m.id, 'item', h.confidence === 'certain' ? 'askCertain' : 'askOk', h.confidence, show(h), 'ask')
    return
  }
  for (const w of (want ?? []) as ExpectedItem[]) {
    const at = hits.findIndex((h) => h.value.name === w.name)
    if (at < 0) {
      note(m.id, 'item', 'missed', '-', null, w.name)
      continue
    }
    const h = hits.splice(at, 1)[0] as Got
    note(m.id, 'item', 'right', h.confidence, show(h), w.name)
    const q = h.value.quantity
    if (isAsk(w.quantity)) {
      if (q) note(m.id, 'quantity', h.confidence === 'certain' ? 'askCertain' : 'askOk', h.confidence, show(h), 'ask')
    } else if (w.quantity === null) {
      if (q) note(m.id, 'quantity', 'unwanted', h.confidence, show(h), null)
    } else if (!q) note(m.id, 'quantity', 'missed', '-', show(h), `${w.quantity} ${w.unit ?? ''}`.trim())
    else {
      const unit = w.unit === null ? undefined : UNIT[w.unit]
      const ok = sameQuantity(w.quantity, unit, q.decimal, q.unit)
      note(m.id, 'quantity', ok ? 'right' : 'wrong', h.confidence, show(h), `${w.quantity} ${w.unit ?? ''}`.trim())
      const kind = (u: string): string => (FACTOR[u] ?? [u])[0]
      if (w.unit !== null && unit === undefined) unjudged.push(`${m.id} want ${w.quantity} ${w.unit}, got ${show(h)}`)
      else if (ok && unit && (!q.unit || kind(unit) !== kind(q.unit))) note(m.id, 'unit', 'unitOnly', h.confidence, show(h), w.unit)
    }
  }
  for (const h of hits) note(m.id, 'item', 'unwanted', h.confidence, show(h), null)
}

const messages = read<Message[]>(arg('--messages', path.join(HERE, 'messages.json')))
for (const m of messages) scoreMessage(m)

const sum = (row: Record<string, number>, outcome: string): string => LEVELS.map((l) => row[`${outcome}.${l}`] ?? 0).join('/')
console.log(`# ${messages.length} messages. Cells are certain/likely/unsure.`)
console.log(['field', 'right', 'missed', 'wrong', 'unwanted', 'ask: certain', 'ask: not certain'].join('\t'))
for (const f of ['name', 'phone', 'total', 'item', 'quantity', 'date', 'place', 'street', 'building', 'floor', 'apartment']) {
  const r = tally.get(f) ?? {}
  console.log([f, sum(r, 'right'), r.missed ?? 0, sum(r, 'wrong'), sum(r, 'unwanted'), r['askCertain.certain'] ?? 0, `${r['askOk.likely'] ?? 0}/${r['askOk.unsure'] ?? 0}`].join('\t'))
}
const bad = new Set(['wrong', 'unwanted', 'askCertain'])
const list = (title: string, keep: (e: (typeof events)[number]) => boolean): void => {
  const found = events.filter(keep)
  console.log(`\n# ${title}: ${found.length}`)
  for (const e of found) console.log(`${e.id}\t${e.field}\t${e.outcome}\t${e.confidence}\tgot ${e.got}\twant ${e.want}`)
}
list('CERTAIN BUT WRONG', (e) => bad.has(e.outcome) && e.confidence === 'certain')
list('wrong or unwanted, likely or unsure', (e) => bad.has(e.outcome) && e.confidence !== 'certain')
list('missed', (e) => e.outcome === 'missed')
list('unit differs', (e) => e.outcome === 'unitOnly')
console.log(`\n# amounts returned with a role other than total (not scored as a total): ${roles.length}\n${roles.join('\n')}`)

console.log(`\n# units the scorer does not know (number judged, unit not): ${unjudged.length}\n${unjudged.join('\n')}`)

// Silence and whole-message counts, added for this set.
const has = (id: string, field: string, outcomes: string[]): boolean => events.some((e) => e.id === id && e.field === field && outcomes.includes(e.outcome))
const GIVEN = ['right', 'wrong', 'unwanted', 'askCertain', 'askOk']
for (const kind of ['plain', 'trap'] as const) {
  const group = messages.filter((m) => m.kind === kind)
  const ids = new Set(group.map((m) => m.id))
  let asks = 0, askSilent = 0
  for (const m of group) for (const [field, want] of Object.entries(m.expected)) {
    if (isAsk(want)) {
      asks++
      if (!has(m.id, field === 'items' ? 'item' : field, GIVEN)) askSilent++
    } else if (field === 'items') for (const w of want as ExpectedItem[]) if (isAsk(w.quantity)) {
      asks++
      if (!events.some((e) => e.id === m.id && e.field === 'quantity' && GIVEN.includes(e.outcome) && e.want === '"ask"' && e.got.startsWith(`"${w.name} × `))) askSilent++
    }
  }
  const mine = events.filter((e) => ids.has(e.id) && e.field !== 'unit')
  const count = (o: string, c?: string): number => mine.filter((e) => e.outcome === o && (!c || e.confidence === c)).length
  const answered = count('right') + count('wrong') + count('missed')
  const pass = (bads: (e: (typeof events)[number]) => boolean): number => group.filter((m) => !mine.some((e) => e.id === m.id && bads(e))).length
  console.log(`\n# ${kind}: ${group.length} messages`)
  console.log(`fields with an answer (item and quantity apart): ${answered}; right ${count('right')} (certain ${count('right', 'certain')}); wrong ${count('wrong')} (certain ${count('wrong', 'certain')}); SILENT ${count('missed')}`)
  console.log(`fields labelled ask: ${asks}; SILENT ${askSilent}; ask events: certain ${count('askCertain')}, not certain ${count('askOk')}`)
  console.log(`unwanted fills: ${count('unwanted')} (certain ${count('unwanted', 'certain')})`)
  console.log(`messages with every field right, nothing missed, wrong, unwanted or certain on ask: ${pass((e) => ['missed', 'wrong', 'unwanted', 'askCertain'].includes(e.outcome))}`)
  console.log(`messages with something missed: ${group.length - pass((e) => e.outcome === 'missed')}; with a wrong or unwanted value at any level: ${group.length - pass((e) => e.outcome === 'wrong' || e.outcome === 'unwanted')}; with a certain error: ${group.length - pass((e) => bad.has(e.outcome) && e.confidence === 'certain')}`)
}
const jsonOut = arg('--json', '')
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(events, null, 1))
