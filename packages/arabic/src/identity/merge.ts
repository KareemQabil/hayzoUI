/** suggestMerge: a proposal, field by field. It never merges and never drops a value. Pure. */
import { IdentityContext, explain, judge, phoneList, type IdentityComparison, type IdentityOptions, type IdentityRecord } from './compare'
import { readAddress, readCode, readEmail, readId, readPhone } from './contacts'

export type MergeStatus =
  /** The two values are the same. */
  | 'same'
  /** Only one record has a value. */
  | 'fill'
  /** The values can live side by side: all the phones. */
  | 'combine'
  /** The same value written in two ways, or two values: a person chooses. */
  | 'decide'
  | 'empty'

export interface MergeValue {
  value: unknown
  from: 'a' | 'b' | 'both'
}

export interface MergeField {
  field: string
  status: MergeStatus
  /** What to store, or null when a person has to choose. */
  proposed: unknown
  /** Every value the two records hold, as written. Nothing is left out, whatever is proposed. */
  values: MergeValue[]
  reason: { ar: string; en: string }
}

export interface MergeSuggestion extends IdentityComparison {
  /**
   * 'review' : read the fields marked 'decide', then merge. 'caution': the records may be two people; decide that
   * first. 'keep-apart': the evidence says two people. A person confirms a merge in every case.
   */
  advice: 'review' | 'caution' | 'keep-apart'
  fields: MergeField[]
  /** Names of the fields a person has to decide. */
  decide: string[]
}

const isEmpty = (v: unknown): boolean => v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

const SAY = {
  same: { ar: 'القيمة واحدة في السجلين.', en: 'Both records hold the same value.' },
  fill: { ar: 'القيمة في سجل واحد فقط.', en: 'Only one record has a value.' },
  empty: { ar: 'لا قيمة في السجلين.', en: 'Neither record has a value.' },
  phones: { ar: 'تبقى كل الأرقام، والرقم المكتوب بطريقتين يُذكر مرة.', en: 'All the numbers stay; a number written in two ways is listed once.' },
  spelling: { ar: 'القيمة نفسها مكتوبة بطريقتين: اختر الكتابة التي يستعملها صاحبها.', en: 'One value written in two ways: choose the one its owner uses.' },
  fuller: { ar: 'أحد الاسمين أكمل من الآخر ولا يخالفه.', en: 'One name is fuller and does not contradict the other.' },
  differ: { ar: 'القيمتان مختلفتان: يختار إنسان.', en: 'The values differ: a person chooses.' },
  conflict: { ar: 'رقمان مختلفان: تحقّق من أصحاب السجلين قبل أي دمج.', en: 'Two different numbers: check who the records belong to before any merge.' },
} as const

/**
 * Proposes how two records could become one. Every value of both stays in `fields[].values`; where the records
 * disagree, `proposed` is null and the field is listed in `decide`.
 *
 * Fields the engine does not know (a note, a balance, a tag) are included: equal → same, one-sided → fill,
 * otherwise a person decides.
 */
export function suggestMerge<T extends IdentityRecord>(a: T, b: T, options: IdentityOptions = {}): MergeSuggestion {
  const ctx = new IdentityContext(options)
  const x = ctx.prepare(a)
  const y = ctx.prepare(b)
  const judgement = judge(ctx, x, y)
  const result = explain(judgement, x, y)

  const own = a as Readonly<Record<string, unknown>>
  const other = b as Readonly<Record<string, unknown>>
  const known = ['name', 'phones', 'email', 'nationalId', 'address', 'code']
  const extra = [...new Set([...Object.keys(own), ...Object.keys(other)])].filter((k) => !known.includes(k)).sort()
  const fields: MergeField[] = []

  for (const field of [...known, ...extra]) {
    const u = own[field]
    const v = other[field]
    const none = isEmpty(u) && isEmpty(v)
    if (none) {
      if (field in own || field in other) fields.push({ field, status: 'empty', proposed: null, values: [], reason: SAY.empty })
      continue
    }
    if (field === 'phones') {
      fields.push(phones(a, b, ctx))
      continue
    }
    if (isEmpty(u) || isEmpty(v)) {
      const from = isEmpty(u) ? 'b' : 'a'
      const value = from === 'a' ? u : v
      fields.push({ field, status: 'fill', proposed: value, values: [{ value, from }], reason: SAY.fill })
      continue
    }
    if (equal(u, v)) {
      fields.push({ field, status: 'same', proposed: u, values: [{ value: u, from: 'both' }], reason: SAY.same })
      continue
    }
    const values: MergeValue[] = [{ value: u, from: 'a' }, { value: v, from: 'b' }]
    if (field === 'name') {
      const n = judgement.name
      const plain = (n.relation === 'full' || n.relation === 'missing-later') && n.pairs.every((p) => p.a.text === p.b.text) && !n.glued
      // Titles and «بن» are part of how a name is written: with them the choice is a person's.
      const bare = x.name.titles.length + y.name.titles.length === 0 && x.name.hadLineage === y.name.hadLineage
      if (plain && bare && (n.onlyA.length === 0) !== (n.onlyB.length === 0)) {
        fields.push({ field, status: 'combine', proposed: n.onlyA.length > 0 ? u : v, values, reason: SAY.fuller })
        continue
      }
      fields.push({ field, status: 'decide', proposed: null, values, reason: n.pairs.length > 0 && n.conflicts.length === 0 && n.relation === 'full' ? SAY.spelling : SAY.differ })
      continue
    }
    const read = READ[field]
    const same = read !== undefined && read(String(u)) !== null && read(String(u)) === read(String(v))
    fields.push({ field, status: 'decide', proposed: null, values, reason: same ? SAY.spelling : field === 'nationalId' ? SAY.conflict : SAY.differ })
  }

  const advice = result.verdict === 'different' ? 'keep-apart' : result.verdict === 'same' ? 'review' : 'caution'
  return { ...result, advice, fields, decide: fields.filter((f) => f.status === 'decide').map((f) => f.field) }
}

const READ: Readonly<Record<string, (v: string) => string | null>> = {
  email: (v) => readEmail(v)?.value ?? null,
  nationalId: (v) => readId(v)?.value ?? null,
  code: readCode,
  address: (v) => readAddress(v)?.join(' ') ?? null,
}

function equal(u: unknown, v: unknown): boolean {
  if (Object.is(u, v)) return true
  if (typeof u !== 'object' || typeof v !== 'object' || u === null || v === null) return false
  if (Array.isArray(u) !== Array.isArray(v)) return false
  const ku = Object.keys(u)
  const kv = Object.keys(v)
  return ku.length === kv.length && ku.every((k) => k in v && equal((u as Record<string, unknown>)[k], (v as Record<string, unknown>)[k]))
}

function phones(a: IdentityRecord, b: IdentityRecord, ctx: IdentityContext): MergeField {
  const values: MergeValue[] = []
  const proposed: string[] = []
  const seen = new Set<string>()
  for (const [record, from] of [[a, 'a'], [b, 'b']] as const) {
    for (const raw of phoneList(record.phones)) {
      const before = values.find((v) => v.value === raw)
      if (before) {
        if (before.from !== from) before.from = 'both'
      } else values.push({ value: raw, from })
      const read = readPhone(raw, ctx.regions)
      // A number that is valid in two regions is proposed as it was written: nothing here says which region it is.
      const keys = read ? read.readings.map((r) => r.value) : [`raw:${raw.trim()}`]
      if (keys.some((k) => seen.has(k))) continue
      for (const k of keys) seen.add(k)
      const only = read && read.readings.length === 1 ? read.readings[0] : undefined
      proposed.push(only && only.kind !== 'unverified' ? only.value : raw)
    }
  }
  const sides = new Set(values.map((v) => v.from))
  const status: MergeStatus = !sides.has('both') && sides.size === 1 ? 'fill' : values.every((v) => v.from === 'both') ? 'same' : 'combine'
  return { field: 'phones', status, proposed, values, reason: status === 'fill' ? SAY.fill : status === 'same' ? SAY.same : SAY.phones }
}
