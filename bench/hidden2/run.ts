/**
 * Scores @hayzo/arabic/extract and @hayzo/arabic/identity on the second frozen hidden set. Rules: RULES.txt.
 *
 *   node --experimental-transform-types bench/hidden2/run.ts [--messages file] [--pairs file] [--json out.json]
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
const { compareIdentity } = await import(path.join(SRC, 'identity/index.ts'))

type Confidence = 'certain' | 'likely' | 'unsure'
type Ask = { ask: true }
interface ExpectedItem { name: string; quantity: string | null | Ask; unit: string | null }
interface Message { id: string; region: 'EG' | 'SA'; text: string; today: string; catalogue: string[]; places: string[]; expected: Record<string, unknown>; trap?: string }
interface Pair { id: string; a: { name: string; phone?: string }; b: { name: string; phone?: string }; region: string; same: boolean | 'unclear'; why: string }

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
  if (Number(want) === Number(got)) return true
  const [wu, wf] = FACTOR[wantUnit ?? ''] ?? [wantUnit, 1]
  const [gu, gf] = FACTOR[gotUnit ?? ''] ?? [gotUnit ?? (wu === 'piece' ? 'piece' : null), 1]
  return wu === gu && Math.abs(Number(want) * wf - Number(got) * gf) < 1e-9
}

const NOT_TOTAL = new Set(['price', 'shipping', 'paid', 'remaining', 'discount'])
const roles: string[] = []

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
      if (ok && unit && q.unit && kind(unit) !== kind(q.unit)) note(m.id, 'unit', 'unitOnly', h.confidence, show(h), w.unit)
    }
  }
  for (const h of hits) note(m.id, 'item', 'unwanted', h.confidence, show(h), null)
}

const messages = read<Message[]>(arg('--messages', path.join(HERE, 'messages.json')))
const pairs = read<Pair[]>(arg('--pairs', path.join(HERE, 'pairs.json')))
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

const VERDICTS = ['same', 'likely', 'unsure', 'different'] as const
const table: Record<string, Record<string, number>> = {}
const lines: Record<string, string[]> = { falseSame: [], falseDifferent: [], unclear: [], differentLikely: [], sameWeak: [] }
for (const p of pairs) {
  const record = (r: Pair['a']): { name: string; phones?: string } => (r.phone ? { name: r.name, phones: r.phone } : { name: r.name })
  const { verdict, score } = compareIdentity(record(p.a), record(p.b))
  const row = (table[String(p.same)] ??= {})
  row[verdict] = (row[verdict] ?? 0) + 1
  const phones = !p.a.phone || !p.b.phone ? 'no shared phone data' : p.a.phone === p.b.phone || p.b.phone.startsWith('+') ? 'one phone' : 'two phones'
  const line = `${p.id}\t${p.a.name} | ${p.b.name}\t${phones}\t${verdict} ${score}\t${p.why}`
  if (p.same === false && verdict === 'same') lines.falseSame?.push(line)
  if (p.same === false && verdict === 'likely') lines.differentLikely?.push(line)
  if (p.same === true && verdict === 'different') lines.falseDifferent?.push(line)
  if (p.same === true && verdict === 'unsure') lines.sameWeak?.push(line)
  if (p.same === 'unclear' && (verdict === 'same' || verdict === 'different')) lines.unclear?.push(line)
}
console.log(`\n# ${pairs.length} pairs\ntruth\t${VERDICTS.join('\t')}`)
for (const t of ['true', 'false', 'unclear']) console.log([t, ...VERDICTS.map((v) => table[t]?.[v] ?? 0)].join('\t'))
for (const [title, found] of [['DIFFERENT PEOPLE CALLED same', lines.falseSame], ['ONE PERSON CALLED different', lines.falseDifferent], ['unclear, but decided', lines.unclear], ['different people called likely', lines.differentLikely], ['one person called unsure', lines.sameWeak]] as const) console.log(`\n# ${title}: ${found?.length ?? 0}\n${(found ?? []).join('\n')}`)
