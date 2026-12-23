/**
 * @hayzo/arabic/extract — a pasted message as structured fields, each with the words that prove it.
 *
 *   import { extractFields } from '@hayzo/arabic/extract'
 *   const r = extractFields('عايز ٢ كيلو طماطم، الاسم: منى سعيد 01000000101',
 *     { name: 'name', phone: 'phone', items: { kind: 'items', catalogue: ['طماطم'] } }, { region: 'EG' })
 *   r.fields.phone?.value.e164   // '+201000000101'
 *
 * Rules only: no model, no network, no clock. A field without evidence is absent. See README.md.
 */
import { isIsoDate, type IsoDate } from '../date/iso'
import { unitTable } from '../quantity/units'
import { NUMBER_WORDS } from '../quantity/lexicon'
import { Context, pick, reasonOf, weaker, type Alt, type Hit } from './context'
import { blockTimes, readDates, type DateBase } from './dates'
import { blockGreetings, blockLinks, blockListNumbers, readCodes, readHeaders, readIbans, readPhones, settlePhones } from './identifiers'
import { Catalogue, readItems, type ItemHit } from './items'
import { CURRENCY_UNITS, freePhrases, readMoney } from './money'
import { isTitled, PlaceIndex, readAddress, readLoneNames, readNames, readNotes } from './people'
import { Scope, type Standing } from './scope'
import type { Candidate, CatalogueEntry, ExtractedField, ExtractOptions, ExtractResult, ExtractSchema, FieldKind, FieldSpec, ItemsSpec, ItemValue, MultipleReport, PlaceEntry, PlaceSpec, Span } from './types'

export type * from './types'

const KINDS: readonly FieldKind[] = ['name', 'phone', 'money', 'items', 'date', 'place', 'street', 'building', 'floor', 'apartment', 'landmark', 'iban', 'code', 'note']

/** Thrown for a mistake in the calling code only. Message text never throws. */
export class ExtractError extends Error {
  readonly code: 'extract/bad-schema' | 'extract/bad-option'
  readonly fix: { ar: string; en: string }
  constructor(code: ExtractError['code'], problem: string, fix: { ar: string; en: string }) {
    super(`[${code}] ${problem} Fix: ${fix.en}`)
    this.name = 'ExtractError'
    this.code = code
    this.fix = fix
  }
}

function kindOf(key: string, spec: FieldSpec): FieldKind {
  const kind = typeof spec === 'string' ? spec : spec?.kind
  if (!KINDS.includes(kind)) {
    throw new ExtractError('extract/bad-schema', `field "${key}" has kind ${JSON.stringify(kind)}.`, { en: `use one of ${KINDS.join(', ')}.`, ar: `استخدم أحد الأنواع: ${KINDS.join('، ')}.` })
  }
  if (kind === 'items' && !Array.isArray((spec as ItemsSpec).catalogue)) throw new ExtractError('extract/bad-schema', `field "${key}" has no catalogue.`, { en: "pass { kind: 'items', catalogue: [...] }.", ar: "مرّر { kind: 'items', catalogue: [...] }." })
  if (kind === 'place' && !Array.isArray((spec as PlaceSpec).places)) throw new ExtractError('extract/bad-schema', `field "${key}" has no list of places.`, { en: "pass { kind: 'place', places: [...] }.", ar: "مرّر { kind: 'place', places: [...] }." })
  return kind
}

const catalogues = new WeakMap<object, Catalogue<string | CatalogueEntry>>()
function catalogueFor(entries: readonly (string | CatalogueEntry)[]): Catalogue<string | CatalogueEntry> {
  let found = catalogues.get(entries)
  if (!found || found.entries.length !== entries.length || found.names.some((n, i) => n !== nameOf(entries[i]))) {
    found = new Catalogue(entries)
    catalogues.set(entries, found)
  }
  return found
}
const nameOf = (e: string | CatalogueEntry | undefined): string => (typeof e === 'string' ? e : (e?.name ?? ''))

/**
 * Turns a message into the fields of `schema`.
 *
 * Every value comes with the exact span it was read from, how sure the reading is and why, other readings, and
 * values that contradict it. What no field used is in `leftover`; what looked like a field and failed is in
 * `rejected`.
 */
export function extractFields<const S extends ExtractSchema>(message: string, schema: S, options: ExtractOptions = {}): ExtractResult<S> {
  const specs = Object.entries(schema).map(([key, spec]) => ({ key, spec, kind: kindOf(key, spec) }))
  const today = options.today ?? null
  if (today !== null && !isIsoDate(today)) throw new ExtractError('extract/bad-option', `today is ${JSON.stringify(today)}.`, { en: "pass a date as 'YYYY-MM-DD'.", ar: "مرّر التاريخ بصيغة 'YYYY-MM-DD'." })
  if (options.region !== undefined && options.region !== 'EG' && options.region !== 'SA') throw new ExtractError('extract/bad-option', `region is ${JSON.stringify(options.region)}.`, { en: "pass 'EG' or 'SA', or leave it out.", ar: "مرّر 'EG' أو 'SA' أو اتركها." })

  const ctx = new Context(message, unitTable(CURRENCY_UNITS))
  const items = specs.filter((s) => s.kind === 'items').map((s) => ({ key: s.key, catalogue: catalogueFor((s.spec as ItemsSpec).catalogue) }))
  const isItem = (i: number): boolean => items.some(({ catalogue }) => catalogue.exact(ctx, i) !== null)
  const placeSpecs = specs.filter((s) => s.kind === 'place')
  const placeEntries = placeSpecs.flatMap((s) => (s.spec as PlaceSpec).places as readonly (string | PlaceEntry)[])

  // Order matters: a shape that proves itself (check digits, a numbering plan) is read before free words are.
  const headers = readHeaders(ctx, today)
  blockLinks(ctx)
  blockListNumbers(ctx)
  blockGreetings(ctx)
  // Who says what, decided once for the whole message and before any value is read.
  const scope = new Scope(ctx, isItem)
  const ibans = readIbans(ctx)
  const phones = readPhones(ctx, options.region)
  const countsSomething = (i: number): boolean => ctx.units.has(ctx.word(i)) || isItem(i)
  const codes = readCodes(ctx, countsSomething)
  const notes = readNotes(ctx)
  blockTimes(ctx)
  const names = readNames(ctx, isItem)
  const address = readAddress(ctx, isItem, new PlaceIndex(placeEntries))
  const baseAt = (a: number): DateBase | null => {
    const header = headers.filter((h) => h.b <= a).pop() ?? headers[0]
    if (header?.date && header.date !== today) return { iso: header.date, fromHeader: true }
    return today === null ? null : { iso: today as IsoDate, fromHeader: false }
  }
  const dates = readDates(ctx, today as IsoDate | null, baseAt)
  const { hits: amounts, rest } = readMoney(ctx, freePhrases(ctx), { region: options.region, currency: options.currency }, isItem)
  const itemHits = new Map(items.map(({ key, catalogue }) => [key, readItems(ctx, catalogue, rest, scope)]))
  for (const list of itemHits.values()) for (const h of list) ctx.take(h.itemSpan[0], h.itemSpan[1])
  names.push(...readLoneNames(ctx, isItem))

  const mine = [...names.filter((h) => !isTitled(ctx, h)), ...address.street, ...address.building, ...address.floor, ...address.apartment, ...address.landmark, ...address.place]
  settlePhones(ctx, phones, mine.filter((h) => h.rank > 0).map((h) => [h.a, h.b] as const))

  const due = new Set(amounts.filter((h) => h.value.role === 'total' && h.rank > 0))
  // Every value takes the stance of the clause and the block it stands in.
  const known = (i: number): boolean => ctx.taken[i] !== 0 || isItem(i)
  const standing = (h: Hit<unknown>): Standing => scope.over(ctx.tokenAt(h.label ? Math.min(h.label[0], h.a) : h.a), ctx.tokenAt(h.b))
  const lower = (h: Pick<Hit<unknown>, 'conf' | 'reason'>, to: Hit<unknown>['conf'], why: Hit<unknown>['reason']): void => {
    if (weaker(h.conf, to) !== h.conf) h.reason = why
    h.conf = weaker(h.conf, to)
  }
  const fieldHits: ReadonlyArray<readonly [string, Hit<unknown>[]]> = [['name', names], ['phone', phones], ['money', amounts], ['date', dates], ['place', address.place], ['street', address.street], ['building', address.building], ['floor', address.floor], ['apartment', address.apartment], ['landmark', address.landmark], ['code', codes], ['iban', ibans]]
  for (const [kind, hits] of fieldHits) {
    for (const h of hits) {
      const s = standing(h)
      // «الأوردر رقم 4471 مجاش», «فين الأوردر 4471؟»: the number of an order is right in a complaint and in a question.
      if (kind === 'code' && (s.reason === 'reported' || s.reason === 'asked')) continue
      if (s.reason) lower(h, s.max, s.reason)
      if (s.yields) h.rank -= 10
      if (kind === 'date' && h.conf === 'certain' && !scope.ordered(ctx.tokenAt(h.a), ctx.tokenAt(h.b), known)) lower(h, 'likely', 'stance-unknown')
    }
  }
  // Two places: the street and the building are known, and which of the two they are in is not.
  if (new Set(address.place.map((h) => h.key)).size > 1) for (const h of [...address.street, ...address.building, ...address.floor, ...address.apartment, ...address.landmark]) lower(h, 'likely', 'several-values')
  reachBack(ctx, scope, [...fieldHits, ...[...itemHits.values()].map((list) => ['items', list] as const)], lower)

  // «الإجمالي ٣٠٠، غلط، الصح ٣٥٠»: the corrected figure is the total, though the word is not said again.
  for (const h of amounts) {
    if (h.value.role !== 'unspecified') continue
    const cue = scope.changes.filter((i) => (ctx.tokens[i]?.a ?? 0) < h.a).pop()
    const from = cue === undefined ? -1 : (ctx.tokens[cue]?.a ?? -1)
    if (from < 0 || ctx.tokens[cue as number]?.text === 'بدل' || h.a - from > 24 || ctx.text.slice(from, h.a).includes('\n') || ![...due].some((t) => t.b <= from)) continue
    h.value = { ...h.value, role: 'total' }
    lower(h, 'likely', 'corrected')
    due.add(h)
  }

  // «ما تبعتوش النهاردة»: a day that is ruled out is not a day to offer.
  for (const h of [...dates]) {
    if (!scope.in(ctx.tokenAt(h.a), 'negated')) continue
    dates.splice(dates.indexOf(h), 1)
    ctx.reject('date', 'negated', h.a, h.b)
  }

  const multiple = findMultiple(ctx, headers, names)
  const several = multiple !== null
  const used: Array<[number, number]> = []
  const use = (a: number, b: number): Span => {
    used.push([a, b])
    return ctx.span(a, b)
  }
  const candidate = <V,>(c: Alt<V>): Candidate<V> => ({ value: c.value, reason: reasonOf(c.reason), ...use(c.a, c.b) })
  const single = <V,>(hits: readonly Hit<V>[], others: readonly Hit<V>[] = []): ExtractedField<V> | null => {
    const p = pick(ctx, hits, several)
    if (!p) return null
    return {
      ...candidate(p.hit),
      confidence: p.conf,
      reason: reasonOf(p.reason),
      label: p.hit.label ? use(p.hit.label[0], p.hit.label[1]) : null,
      alternatives: [...p.hit.alts.map(candidate), ...others.map((h) => candidate({ ...h, reason: 'not-the-total' }))],
      conflicts: p.conflicts.map((c) => candidate({ ...c, reason: 'several-values' })),
    }
  }
  const itemField = (h: ItemHit<string | CatalogueEntry>): ExtractedField<ItemValue<string | CatalogueEntry>> => {
    if (h.quantitySpan) use(h.quantitySpan[0], h.quantitySpan[1])
    const other = (c: ItemHit<string | CatalogueEntry>['alts'][number]) => ({ value: c.value, reason: reasonOf(c.reason), ...use(c.a, c.b) })
    // Words between the two that neither used stay in the leftover.
    used.push(h.itemSpan)
    return { value: h.value, ...ctx.span(h.a, h.b), confidence: several ? 'unsure' : h.conf, reason: reasonOf(several ? 'several-people' : h.reason), label: null, alternatives: h.alts.map((c) => ({ value: c.value, reason: reasonOf(c.reason), ...ctx.span(c.a, c.b) })), conflicts: h.conflicts.map(other) }
  }

  const fields: Record<string, unknown> = {}
  for (const { key, kind, spec } of specs) {
    let found: unknown = null
    if (kind === 'items') {
      const list = (itemHits.get(key) ?? []).map(itemField)
      found = list.length > 0 ? list : null
    } else if (kind === 'phone') found = single(phones)
    else if (kind === 'iban') found = single(ibans)
    else if (kind === 'code') found = single(codes)
    else if (kind === 'date') found = single(dates)
    else if (kind === 'name') found = single(mergeNames(names))
    else if (kind === 'note') found = single(notes)
    else if (kind === 'money') {
      // Rank 0 is a total the writer has replaced («كان ٥٠٠ بقى ٤٥٠»).
      const totals = amounts.filter((h) => due.has(h))
      found = totals.length > 0 ? single(totals, amounts.filter((h) => h.value.role !== 'total' && !totals.some((t) => t.key === h.key))) : single(amounts)
    } else if (kind === 'place') {
      const own = new Set((spec as PlaceSpec).places.map((p) => (typeof p === 'string' ? p : p.name)))
      found = single(address.place.filter((h) => own.has(h.value)))
    } else found = single(address[kind])
    if (found !== null) fields[key] = found
  }

  return {
    fields: fields as ExtractResult<S>['fields'],
    leftover: leftoverOf(ctx, [...used, ...headers.map((h): [number, number] => [h.a, h.b])]),
    headers: headers.map(({ a: _a, b: _b, ...h }) => h),
    multiple,
    rejected: [...ctx.rejected].sort((x, y) => x.start - y.start),
    security: ctx.scan.findings,
  }
}

interface Said {
  a: number
  b: number
  conf: Hit<unknown>['conf']
  reason: Hit<unknown>['reason']
  rank?: number
}

/**
 * The second pass, over the whole message: a correction («خلوه الأحد», «قصدي», «الصح») reaches back to every earlier
 * value of the kind it names, and to all of them when it names none; «الغوا الأوردر» reaches back to everything.
 */
function reachBack(ctx: Context, scope: Scope, kinds: ReadonlyArray<readonly [string, Said[]]>, lower: (h: Said, to: Said['conf'], why: Said['reason']) => void): void {
  const at = (i: number): number => ctx.tokens[i]?.a ?? ctx.text.length
  // «خلاص مش عايز الأوردر», then the form: called off as well, unless a new wish follows.
  if (scope.cancelled >= 0) for (const [, hits] of kinds) for (const h of hits) if (h.b <= at(scope.cancelled) || !scope.wantsAfter(scope.cancelled + 1)) lower(h, 'unsure', 'corrected')
  for (const i of scope.changes.slice(-200)) {
    const from = at(i)
    const word = ctx.tokens[i]?.text ?? ''
    const line = /[\n.!?]/.exec(ctx.text.slice(from))
    const to = line ? from + line.index : ctx.text.length
    const inside = (h: Said): boolean => h.a >= from && h.a < to
    if (word === 'بدل') {
      // «٣ بدل ٢»: what follows is the old value.
      for (const [, hits] of kinds) for (const h of hits) if (inside(h) && h.rank !== undefined && h.a - from < 24) h.rank -= 10
      continue
    }
    // «٤٠٠ لا ٤٥٠» in one breath is open; on a line of its own it is a correction.
    const clean = /(?:^|[\n,;.])[^\S\n]*$/.test(ctx.text.slice(0, from))
    const named = kinds.filter(([, hits]) => hits.some(inside))
    const verb = /^[وف]?(?:خل|غير)/.test(word)
    // «خليها ٣»: a bare number is a quantity. «خليها في كيس» changes nothing that is read here.
    const amount = /^[^,;\n]{0,24}\d/.test(ctx.text.slice(from, to)) || NUMBER_WORDS.has(ctx.tokens[i + 1]?.text ?? '')
    if (named.length === 0 && verb && !amount) continue
    if (word === 'لا' && clean) for (const [, hits] of named) for (const h of hits) if (inside(h) && h.rank !== undefined) h.rank += 5
    for (const [, hits] of named.length > 0 ? named : amount ? kinds.filter(([kind]) => kind === 'items' || kind === 'money') : kinds) {
      for (const h of hits) {
        if (h.b > from) continue
        lower(h, 'likely', 'corrected')
        if (named.length > 0 && h.rank !== undefined && (word !== 'لا' || clean)) h.rank -= 5
      }
    }
  }
}

/** «أحمد» and «أحمد علي» in one message are one person, and the longer form is the name. */
function mergeNames(hits: readonly Hit<string>[]): Hit<string>[] {
  return hits.filter((h) => !hits.some((o) => o !== h && o.key.length > h.key.length && o.key.startsWith(h.key) && o.rank >= h.rank - 2))
}

const LIST_MARK = /(?<=^|\n)[^\S\n]*(?:[^\p{L}\d\s]+[^\S\n]*)?(?:ال)?(?:(اوردر|طلب|order)|(عميل|عميله|زبون))[^\S\n]+(?:رقم[^\S\n]+)?((?:ال)?(?:اول|اولي|تاني|ثاني|تالت|ثالث|رابع)|\d{1,2}|(?!رقم|رقمه|بتاعي)\p{L}+(?:[^\S\n]\p{L}+)?)[^\S\n]*[:-]/gu

function findMultiple(ctx: Context, headers: ReadonlyArray<{ sender: string; a: number }>, names: readonly Hit<string>[]): MultipleReport | null {
  const cut = (starts: readonly number[]): Span[] => {
    const at = [...new Set(starts)].sort((x, y) => x - y)
    return at.map((a, i) => ctx.span(a, trimEnd(ctx.text, a, at[i + 1] ?? ctx.text.length))).filter((s) => s.text !== '')
  }
  const marks = [...ctx.text.matchAll(LIST_MARK)]
  if (new Set(marks.map((m) => m[3])).size > 1) return { of: marks.some((m) => m[2] !== undefined) ? 'people' : 'orders', parts: cut(marks.map((m) => m.index)) }
  const labelled = names.filter((n) => n.rank === 3 && n.label)
  if (new Set(mergeNames(labelled).map((n) => n.key)).size > 1) return { of: 'people', parts: cut(labelled.map((n) => (n.label as [number, number])[0])) }
  if (new Set(headers.map((h) => h.sender)).size > 1) return { of: 'senders', parts: cut(headers.filter((h, i) => i === 0 || h.sender !== headers[i - 1]?.sender).map((h) => h.a)) }
  return null
}

function trimEnd(text: string, a: number, b: number): number {
  let end = b
  while (end > a && /\s/.test(text.charAt(end - 1))) end--
  return end
}

/** The parts of the message no field used. Pieces that are only punctuation carry nothing and are left out. */
function leftoverOf(ctx: Context, used: ReadonlyArray<[number, number]>): Span[] {
  const text = ctx.text
  const mask = new Uint8Array(text.length)
  for (const [a, b] of used) mask.fill(1, a, b)
  const out: Span[] = []
  for (let i = 0; i < text.length; ) {
    if (mask[i] || /\s/.test(text.charAt(i))) {
      i++
      continue
    }
    let b = i
    let k = i
    while (k < text.length && !mask[k] && text.charAt(k) !== '\n') {
      if (!/\s/.test(text.charAt(k))) b = k + 1
      k++
    }
    if (/[^\s\p{P}]/u.test(text.slice(i, b))) out.push(ctx.span(i, b))
    i = Math.max(k, i + 1)
  }
  return out
}
