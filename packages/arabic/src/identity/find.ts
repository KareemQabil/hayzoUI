/** findDuplicates, createIdentityIndex and findSimilar. Pure; the result does not depend on the order of the records. */
import { normalizeDigits } from '../digits'
import {
  atLeast,
  explain,
  IdentityContext,
  judge,
  rankOf,
  type IdentityComparison,
  type IdentityOptions,
  type IdentityRecord,
  type Judgement,
  type PreparedRecord,
} from './compare'
import { item, ltr } from './evidence'
import { compareNames, type NameComparison } from './names-compare'
import { isClose, type NamePiece, type PartInfo } from './parts'
import { COMMON_NAME_BELOW, PART_FACTOR, PART_POINTS, type IdentityVerdict } from './rules'

export interface FindDuplicatesOptions extends IdentityOptions {
  /** The weakest link that puts two records in one group. Default 'likely'. */
  minimum?: 'same' | 'likely'
  /** A phone, email or identity number under more given names than this belongs to a place, not a person. Default 8. */
  sharedByNames?: number
  /** Records that share a key are compared in pairs up to this many; beyond it a narrower key is used. Default 60. */
  maxBlock?: number
}

/** Positions in the array that was passed. `a < b`. */
export interface DuplicateLink extends IdentityComparison {
  a: number
  b: number
}

export interface DuplicateGroup {
  /** Positions of the records, ascending. Every two of them reach `minimum` when compared. */
  members: number[]
  /** Evidence that holds the group together: at least one link for every member. */
  links: DuplicateLink[]
  /** The weakest verdict between any two members. */
  weakest: 'same' | 'likely'
}

export interface SeparatedLink extends DuplicateLink {
  /** Why the two are not in one group: this pair, one from each side, did not reach `minimum`. */
  because: { a: number; b: number; verdict: IdentityVerdict }
}

export interface DuplicateReport {
  groups: DuplicateGroup[]
  /** Pairs that look alike but whose groups contradict each other: A~B and B~C, while A and C do not match. */
  separated: SeparatedLink[]
  stats: {
    records: number
    compared: number
    /** Phones, emails and identity numbers set aside because too many given names use them. */
    sharedValues: number
    /** Blocks above `maxBlock` that were compared under a narrower key: a match may have been missed there. */
    narrowedBlocks: number
    /** Records in blocks that stayed too large and were not compared on their names. */
    skippedRecords: number
  }
}

function contentKey(r: IdentityRecord): string {
  const phones = r.phones === null || r.phones === undefined ? [] : typeof r.phones === 'string' ? [r.phones] : [...r.phones].map(String).sort()
  return JSON.stringify([r.name ?? '', phones, r.email ?? '', r.nationalId ?? '', r.address ?? '', r.code ?? ''])
}

const compareText = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0)

/** Names carried by this many of the records are common here, whatever the lexicon says. */
const DATA_COMMON = { least: 1000, veryCommon: 0.01, common: 0.001 } as const

function tiersFromData(prepared: readonly PreparedRecord[]): Map<PartInfo, 1 | 2> | null {
  if (prepared.length < DATA_COMMON.least) return null
  const count = new Map<PartInfo, number>()
  for (const p of prepared) for (const part of new Set(p.name.pieces.map((x) => x.part))) count.set(part, (count.get(part) ?? 0) + 1)
  const out = new Map<PartInfo, 1 | 2>()
  for (const [part, n] of count) {
    if (n >= Math.max(20, prepared.length * DATA_COMMON.veryCommon)) out.set(part, 1)
    else if (n >= Math.max(10, prepared.length * DATA_COMMON.common)) out.set(part, 2)
  }
  return out
}

function groupBy<K>(size: number, keysOf: (i: number) => Iterable<K>): Map<K, number[]> {
  const map = new Map<K, number[]>()
  for (let i = 0; i < size; i++) {
    for (const k of keysOf(i)) {
      const list = map.get(k)
      if (!list) map.set(k, [i])
      else if (list[list.length - 1] !== i) list.push(i)
    }
  }
  return map
}

/**
 * Finds the records that look like one person, without comparing every pair: only records that share a phone, an
 * email, an identity number, a code, or the sound of two of their names are compared.
 *
 * A group is never a chain. If A matches B and B matches C, the three are one group only when A also matches C;
 * otherwise the stronger pair is the group and the other link is reported in `separated`.
 */
export function findDuplicates(records: readonly IdentityRecord[], options: FindDuplicatesOptions = {}): DuplicateReport {
  const minimum = options.minimum ?? 'likely'
  const maxBlock = Math.max(2, options.maxBlock ?? 60)
  const sharedByNames = Math.max(1, options.sharedByNames ?? 8)
  const stats: DuplicateReport['stats'] = { records: records.length, compared: 0, sharedValues: 0, narrowedBlocks: 0, skippedRecords: 0 }

  // Work in the order of the content, so that shuffling the input changes nothing. Rows with the same content are
  // one unit with several positions.
  const byContent = new Map<string, number[]>()
  records.forEach((r, i) => {
    const key = contentKey(r)
    const list = byContent.get(key)
    if (list) list.push(i)
    else byContent.set(key, [i])
  })
  const units = [...byContent.entries()].sort((x, y) => compareText(x[0], y[0])).map(([, positions]) => positions)
  const ctx = new IdentityContext(options)
  const prepared = units.map((positions) => ctx.prepare(records[positions[0] as number] as IdentityRecord))
  ctx.dataTier = tiersFromData(prepared)

  const firstOf = (i: number): string => (prepared[i] as PreparedRecord).name.pieces[0]?.part.coarse[0] ?? ''
  /** Only for records that entered the name step, which have a first part. */
  const firstPart = (i: number): PartInfo => ((prepared[i] as PreparedRecord).name.pieces[0] as NamePiece).part
  const namesIn = (block: readonly number[]): number => {
    const names = new Set<PartInfo | null>()
    for (const i of block) names.add((prepared[i] as PreparedRecord).name.pieces[0]?.part ?? null)
    return names.size
  }

  const pairs = new Map<number, Judgement>()
  const size = prepared.length
  const judgePair = (x: number, y: number): Judgement => {
    const i = Math.min(x, y)
    const j = Math.max(x, y)
    const id = i * size + j
    let result = pairs.get(id)
    if (!result) {
      stats.compared++
      result = judge(ctx, prepared[i] as PreparedRecord, prepared[j] as PreparedRecord)
      pairs.set(id, result)
    }
    return result
  }
  /** Pairs already judged, so that two shared keys do not cost two comparisons. */
  const seen = new Set<number>()
  const linked: Array<{ i: number; j: number; judgement: Judgement }> = []
  const consider = (i: number, j: number, namesOnly: boolean): void => {
    // Without a shared identifier, two different given names end it.
    if (namesOnly && ctx.reader.compare(firstPart(i), firstPart(j)).kind === 'distinct') return
    const id = i * size + j
    if (seen.has(id)) return
    seen.add(id)
    stats.compared++
    const result = judge(ctx, prepared[i] as PreparedRecord, prepared[j] as PreparedRecord)
    if (atLeast(result.verdict, minimum)) {
      pairs.set(id, result)
      linked.push({ i, j, judgement: result })
    }
  }
  const allPairs = (block: readonly number[], namesOnly: boolean): void => {
    for (let x = 0; x < block.length; x++) for (let y = x + 1; y < block.length; y++) consider(block[x] as number, block[y] as number, namesOnly)
  }
  /** Compares a block, dividing it by narrower keys while it is too large. */
  const run = (block: readonly number[], keys: ReadonlyArray<(i: number) => Iterable<string>>, namesOnly = false): void => {
    if (block.length < 2) return
    if (block.length <= maxBlock) return allPairs(block, namesOnly)
    const [key, ...rest] = keys
    if (!key) {
      stats.skippedRecords += block.length
      return
    }
    stats.narrowedBlocks++
    for (const inner of groupBy(block.length, (k) => key(block[k] as number)).values()) run(inner.map((k) => block[k] as number), rest, namesOnly)
  }
  const fullKey = (i: number): string[] => [(prepared[i] as PreparedRecord).name.pieces.map((p) => p.part.coarse[0]).join('|')]
  const exactKey = (i: number): string[] => [(prepared[i] as PreparedRecord).name.pieces.map((p) => p.part.id).join('|')]

  // 1. Shared identifiers.
  const phoneBlocks = groupBy(size, (i) => (prepared[i] as PreparedRecord).phones.flatMap((p) => p.readings.map((r) => r.value)))
  for (const [value, block] of phoneBlocks) {
    if (block.length > sharedByNames && namesIn(block) > sharedByNames) {
      ctx.shared.add(value)
      stats.sharedValues++
    }
  }
  const emailBlocks = groupBy(size, (i) => {
    const e = (prepared[i] as PreparedRecord).email
    return e && !e.role ? [e.value] : []
  })
  for (const block of emailBlocks.values()) {
    if (block.length > sharedByNames && namesIn(block) > sharedByNames) {
      for (const i of block) ((prepared[i] as PreparedRecord).email as { role: boolean }).role = true
      stats.sharedValues++
    }
  }
  const idBlocks = groupBy(size, (i) => {
    const id = (prepared[i] as PreparedRecord).id
    return id ? [id.value] : []
  })
  for (const block of idBlocks.values()) {
    if (block.length > sharedByNames && namesIn(block) > sharedByNames) {
      for (const i of block) prepared[i] = { ...(prepared[i] as PreparedRecord), id: null, idIgnored: true }
      stats.sharedValues++
    }
  }
  const tails = groupBy(size, (i) => (prepared[i] as PreparedRecord).phones.map((p) => p.bare.slice(-9)).filter((t) => t.length === 9))
  const codeBlocks = groupBy(size, (i) => {
    const c = (prepared[i] as PreparedRecord).code
    return c !== null ? [c] : []
  })
  const narrower = [(i: number) => [firstOf(i)], fullKey, exactKey]
  for (const [value, block] of phoneBlocks) if (!ctx.shared.has(value)) run(block, narrower)
  for (const block of tails.values()) if (block.some((i) => (prepared[i] as PreparedRecord).phones.some((p) => p.readings[0]?.kind === 'unverified'))) run(block, narrower)
  for (const blocks of [emailBlocks, idBlocks, codeBlocks]) for (const block of blocks.values()) run(block, narrower)

  // 2. Names alone. A pair can only get there when the parts of each name are worth COMMON_NAME_BELOW, so most
  //    records with common names never enter this step.
  const nameBlocks = groupBy(size, (i) => {
    const pieces = (prepared[i] as PreparedRecord).name.pieces
    if (pieces.length < 2) return []
    let worth = 0
    for (const p of pieces) worth += PART_POINTS[ctx.rarity(p.part)]
    if (worth < COMMON_NAME_BELOW) return []
    const keys = new Set<string>()
    const second = (pieces[1] as NamePiece).part.coarse
    const last = (pieces[pieces.length - 1] as NamePiece).part.coarse
    for (const f of (pieces[0] as NamePiece).part.coarse) {
      for (const s of second) keys.add(`${f}|${s}`)
      if (pieces.length > 2) for (const l of last) keys.add(`${f}|${l}`)
    }
    return keys
  })
  for (const block of nameBlocks.values()) run(block, [fullKey, exactKey], true)

  // 3. Groups. Strongest links first; two groups join only when every pair across them reaches the minimum.
  linked.sort((x, y) => y.judgement.score - x.judgement.score || x.i - y.i || x.j - y.j)
  const groupOf = new Map<number, number[]>()
  const members = (i: number): number[] => groupOf.get(i) ?? [i]
  const kept = new Map<number[], Array<{ i: number; j: number }>>()
  const refused: Array<{ i: number; j: number; because: [number, number, IdentityVerdict] }> = []
  for (const { i, j } of linked) {
    const A = members(i)
    const B = members(j)
    if (A === B) {
      ;(kept.get(A) as Array<{ i: number; j: number }>).push({ i, j })
      continue
    }
    let because: [number, number, IdentityVerdict] | null = null
    for (const x of A) {
      for (const y of B) {
        const v = judgePair(x, y).verdict
        if (!atLeast(v, minimum) && (because === null || !atLeast(v, because[2]))) because = [x, y, v]
      }
    }
    if (because) {
      refused.push({ i, j, because })
      continue
    }
    const merged = [...A, ...B]
    kept.set(merged, [...(kept.get(A) ?? []), ...(kept.get(B) ?? []), { i, j }])
    kept.delete(A)
    kept.delete(B)
    for (const x of merged) groupOf.set(x, merged)
  }

  // 4. Back to positions in the input.
  const at = (i: number): number => (units[i] as number[])[0] as number
  const linkOf = (i: number, j: number, posI: number, posJ: number): DuplicateLink => {
    const swap = posI > posJ
    const a = prepared[swap ? j : i] as PreparedRecord
    const b = prepared[swap ? i : j] as PreparedRecord
    return { a: Math.min(posI, posJ), b: Math.max(posI, posJ), ...explain(judge(ctx, a, b), a, b) }
  }
  const groups: DuplicateGroup[] = []
  const done = new Set<number[]>()
  for (let i = 0; i < size; i++) {
    const group = groupOf.get(i)
    if (group ? done.has(group) : (units[i] as number[]).length < 2) continue
    const inGroup = group ?? [i]
    if (group) done.add(group)
    const links: DuplicateLink[] = (group ? (kept.get(group) ?? []) : []).map((l) => linkOf(l.i, l.j, at(l.i), at(l.j)))
    const positions: number[] = []
    let weakest: 'same' | 'likely' = 'same'
    for (const x of inGroup) {
      const own = units[x] as number[]
      if (own.length > 1) {
        // Rows with identical content still need enough evidence: two rows «محمد أحمد» are not one person.
        const self = judgePair(x, x)
        if (!atLeast(self.verdict, minimum)) {
          if (!group) continue
          weakest = 'likely'
        } else if (self.verdict === 'likely') weakest = 'likely'
        for (const other of own.slice(1)) links.push(linkOf(x, x, own[0] as number, other))
      }
      positions.push(...own)
    }
    if (positions.length < 2) continue
    for (let x = 0; x < inGroup.length; x++) for (let y = x + 1; y < inGroup.length; y++) if (judgePair(inGroup[x] as number, inGroup[y] as number).verdict === 'likely') weakest = 'likely'
    links.sort((x, y) => x.a - y.a || x.b - y.b)
    groups.push({ members: positions.sort((x, y) => x - y), links, weakest })
  }
  groups.sort((x, y) => (x.members[0] as number) - (y.members[0] as number))
  const separated = refused
    .filter((r) => members(r.i) !== members(r.j))
    .map((r): SeparatedLink => {
      const [x, y, verdict] = r.because
      return { ...linkOf(r.i, r.j, at(r.i), at(r.j)), because: { a: Math.min(at(x), at(y)), b: Math.max(at(x), at(y)), verdict } }
    })
    .sort((x, y) => x.a - y.a || x.b - y.b)
  return { groups, separated, stats }
}

// ---------------------------------------------------------------------------------------------------------
// While a name is being typed
// ---------------------------------------------------------------------------------------------------------

export interface IdentityIndex<T extends IdentityRecord = IdentityRecord> {
  readonly size: number
  /** @internal */
  readonly internals: IndexInternals<T>
}

interface IndexInternals<T> {
  ctx: IdentityContext
  records: readonly T[]
  prepared: PreparedRecord[]
  /** Records by the id of a part, first parts and later parts apart. */
  first: Map<number, number[]>
  later: Map<number, number[]>
  /** Parts sorted by key, and by the key read backwards. */
  forward: SortedParts
  backward: SortedParts
  byCoarse: Map<string, PartInfo[]>
  phones: Map<string, number[]>
  digits: string[]
  emails: Map<string, number[]>
  ids: Map<string, number[]>
  codes: Map<string, number[]>
  weights: Uint16Array
}

interface SortedParts {
  keys: readonly string[]
  parts: readonly PartInfo[]
}

function sortParts(parts: readonly PartInfo[], keyOf: (key: string) => string): SortedParts {
  const rows = parts.map((part) => ({ part, key: keyOf(part.key) })).sort((x, y) => compareText(x.key, y.key) || x.part.id - y.part.id)
  return { keys: rows.map((r) => r.key), parts: rows.map((r) => r.part) }
}

function reverse(key: string): string {
  return [...key].reverse().join('')
}

function startingWith(sorted: SortedParts, prefix: string): readonly PartInfo[] {
  const { keys, parts } = sorted
  let lo = 0
  let hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((keys[mid] as string) < prefix) lo = mid + 1
    else hi = mid
  }
  let end = lo
  while (end < keys.length && (keys[end] as string).startsWith(prefix)) end++
  return parts.slice(lo, end)
}

/** Reads the records once. Build it when the list loads; `findSimilar` then answers while the person types. */
export function createIdentityIndex<T extends IdentityRecord>(records: readonly T[], options: IdentityOptions = {}): IdentityIndex<T> {
  const ctx = new IdentityContext(options)
  const prepared = records.map((r) => ctx.prepare(r))
  const first = new Map<number, number[]>()
  const later = new Map<number, number[]>()
  const push = <K>(map: Map<K, number[]>, key: K, i: number): void => {
    const list = map.get(key)
    if (!list) map.set(key, [i])
    else if (list[list.length - 1] !== i) list.push(i)
  }
  const phones = new Map<string, number[]>()
  const emails = new Map<string, number[]>()
  const ids = new Map<string, number[]>()
  const codes = new Map<string, number[]>()
  const digits: string[] = []
  prepared.forEach((p, i) => {
    p.name.pieces.forEach((x, k) => push(k === 0 ? first : later, x.part.id, i))
    for (const phone of p.phones) for (const r of phone.readings) push(phones, r.value, i)
    digits.push(p.phones.map((x) => x.bare).join(' '))
    if (p.email && !p.email.role) push(emails, p.email.value, i)
    if (p.id) push(ids, p.id.value, i)
    if (p.code !== null) push(codes, p.code, i)
  })
  const parts = ctx.reader.parts
  const byCoarse = new Map<string, PartInfo[]>()
  for (const part of parts) {
    for (const c of part.coarse) {
      const list = byCoarse.get(c)
      if (list) list.push(part)
      else byCoarse.set(c, [part])
    }
  }
  return { size: records.length, internals: { ctx, records, prepared, first, later, forward: sortParts(parts, (k) => k), backward: sortParts(parts, reverse), byCoarse, phones, digits, emails, ids, codes, weights: new Uint16Array(records.length) } }
}

export interface FindSimilarOptions {
  /** How many to return. Default 5. */
  limit?: number
  /**
   * The person is still typing: the last name may be unfinished («محمد عب»), and so may the phone. Default true.
   * Pass false for a finished form.
   */
  typing?: boolean
  /** Leave this position out: the record being edited. */
  except?: number
}

export interface SimilarRecord<T> extends IdentityComparison {
  record: T
  /** Position in the array the index was built from. */
  index: number
}

/**
 * The stored records closest to a new customer, with the evidence for each. Fast enough for every key press.
 * Only the name is required: `findSimilar({ name: 'محمد عب' }, index)`.
 *
 * An unfinished name is completed within its own script; a finished one is also matched across scripts.
 */
export function findSimilar<T extends IdentityRecord>(query: IdentityRecord, index: IdentityIndex<T>, options: FindSimilarOptions = {}): Array<SimilarRecord<T>> {
  const { ctx, records, prepared, first, later, forward, backward, byCoarse, weights } = index.internals
  const limit = Math.max(0, options.limit ?? 5)
  const typing = options.typing !== false
  // The query is read by its own reader: typing must not make the index grow.
  const own = queryContext(ctx)
  const asked = own.prepare(query)
  const touched: number[] = []
  const add = (i: number, w: number): void => {
    const before = weights[i] as number
    if (before === 0) touched.push(i)
    weights[i] = Math.min(65535, before + w)
  }

  const pieces = asked.name.pieces
  pieces.forEach((piece, k) => {
    const unfinished = typing && k === pieces.length - 1
    const found = new Map<PartInfo, number>()
    const look = (part: PartInfo): void => {
      if (found.has(part)) return
      const m = own.reader.compare(piece.part, part)
      if (m.kind !== 'distinct') found.set(part, 20 + Math.round(PART_FACTOR[m.kind] * 80))
    }
    for (const c of piece.part.coarse) for (const part of byCoarse.get(c) ?? []) look(part)
    const key = piece.part.key
    const alike = (part: PartInfo): boolean => part.script === piece.part.script && part.aal === piece.part.aal
    if (unfinished) for (const part of startingWith(forward, key)) if (alike(part) && part.key.length > key.length && !found.has(part)) found.set(part, 60)
    if (key.length >= 4) {
      // One slip leaves the beginning or the end of a word whole, so only words that share one of them are read.
      const half = Math.max(1, Math.floor(key.length / 2) - 1)
      for (const part of startingWith(forward, key.slice(0, half))) if (alike(part) && isClose(part.key, key)) look(part)
      for (const part of startingWith(backward, reverse(key).slice(0, half))) if (alike(part) && isClose(part.key, key)) look(part)
    }
    for (const [part, w] of found) {
      for (const i of (k === 0 ? first : later).get(part.id) ?? []) add(i, k === 0 ? w + 100 : w)
    }
  })
  const strong = (list: readonly number[] | undefined): void => {
    for (const i of list ?? []) add(i, 1000)
  }
  for (const p of asked.phones) for (const r of p.readings) strong(index.internals.phones.get(r.value))
  if (asked.email) strong(index.internals.emails.get(asked.email.value))
  if (asked.id) strong(index.internals.ids.get(asked.id.value))
  if (asked.code !== null) strong(index.internals.codes.get(asked.code))
  const partial = typing && asked.phones.length === 0 ? asked.ignoredPhones.map((p) => normalizeDigits(p).text.replace(/\D/g, '').replace(/^0+/, '')).filter((d) => d.length >= 4) : []
  const partialHits = new Map<number, string>()
  for (const d of partial) {
    index.internals.digits.forEach((have, i) => {
      if (have.includes(d)) {
        add(i, 150)
        partialHits.set(i, d)
      }
    })
  }

  // The best by quick weight get the full comparison. Ties go to the earlier record.
  const keep = Math.max(40, limit * 6)
  let floor = 1
  if (touched.length > keep) {
    const counts = new Map<number, number>()
    for (const i of touched) counts.set(weights[i] as number, (counts.get(weights[i] as number) ?? 0) + 1)
    let total = 0
    for (const w of [...counts.keys()].sort((x, y) => y - x)) {
      total += counts.get(w) as number
      floor = w
      if (total >= keep) break
    }
  }
  const chosen = touched.filter((i) => (weights[i] as number) >= floor && i !== options.except).sort((x, y) => (weights[y] as number) - (weights[x] as number) || x - y).slice(0, keep)
  for (const i of touched) weights[i] = 0

  const out: Array<{ index: number; judgement: Judgement; b: PreparedRecord; typing: boolean }> = []
  for (const i of chosen) {
    const b = prepared[i] as PreparedRecord
    const whole = judge(own, asked, b)
    let best = { index: i, judgement: whole, b, typing: false }
    if (typing) {
      const completed = completeName(own, asked, b)
      if (completed) {
        const j = judge(own, asked, b, { name: completed })
        if (j.score > whole.score) best = { index: i, judgement: j, b, typing: true }
      }
    }
    if (best.judgement.verdict !== 'different' || partialHits.has(i)) out.push(best)
  }
  out.sort((x, y) => rankOf(y.judgement.verdict) - rankOf(x.judgement.verdict) || y.judgement.score - x.judgement.score || x.index - y.index)
  return out.slice(0, limit).map((r) => {
    const result = explain(r.judgement, asked, r.b, r.typing)
    const d = partialHits.get(r.index)
    if (d !== undefined) result.evidence.push(item('phone', 'phone-typed-so-far', 0, d, r.b.phones[0]?.raw ?? null, `هاتف هذا السجل يحتوي على ما كُتب حتى الآن: ${ltr(d)}.`, `The phone of this record contains what has been typed so far: ${ltr(d)}.`))
    return { record: records[r.index] as T, index: r.index, ...result }
  })
}

/** Reads «محمد عب» as the stored «محمد عبد الله …», where the last word is the beginning of the name in its place. */
function completeName(ctx: IdentityContext, asked: PreparedRecord, b: PreparedRecord): NameComparison | null {
  const pieces = asked.name.pieces
  const last = pieces[pieces.length - 1]
  if (!last) return null
  const target = b.name.pieces.find((p, k) => (pieces.length === 1 ? k === 0 : k > 0) && p.part !== last.part && p.part.script === last.part.script && p.part.key.startsWith(last.part.key))
  if (!target) return null
  const completed: NamePiece = { part: target.part, text: last.text }
  const name = compareNames(ctx.reader, { ...asked.name, pieces: [...pieces.slice(0, -1), completed] }, b.name, ctx.rarity)
  const pair = name.pairs.find((p) => p.a === completed)
  if (!pair) return null
  const points = Math.round(PART_POINTS[ctx.rarity(target.part)] * PART_FACTOR.initial)
  return {
    ...name,
    points: name.points - pair.points + points,
    pairs: name.pairs.map((p) => (p === pair ? { ...p, points, match: { kind: 'initial' } } : p)),
    flags: [...name.flags, 'typing'],
  }
}

/** The context of one query over an index: the same options and shared numbers, a reader of its own. */
function queryContext(base: IdentityContext): IdentityContext {
  const ctx = new IdentityContext({ regions: base.regions, codeMeans: base.codeMeans }, base.reader.child())
  for (const v of base.shared) ctx.shared.add(v)
  return ctx
}
