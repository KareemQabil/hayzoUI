/** How two whole names relate: which parts match, which are missing, which contradict. Pure and symmetric. */
import type { NamePiece, NameReader, PartInfo, PartMatch, ReadName } from './parts'
import { TITLE_OR_NAME } from './lexicon'
import { foldArabicWord, yaaEnding } from './parts'
import { COMMON_NAME_BELOW, NAME_POINTS_MAX, NAME_RELATION_POINTS, PART_FACTOR, PART_POINTS, type IdentityFlag, type NameRelation } from './rules'

export interface PartPair {
  a: NamePiece
  b: NamePiece
  match: PartMatch
  points: number
}

export interface NameComparison {
  relation: NameRelation
  /** Points of the relation and the parts, before the cap on a name. */
  points: number
  pairs: PartPair[]
  onlyA: NamePiece[]
  onlyB: NamePiece[]
  /** Parts that stand in the same place and differ. */
  conflicts: Array<{ a: NamePiece; b: NamePiece; match: PartMatch }>
  flags: IdentityFlag[]
  /** The whole names are one string of letters divided differently: «محمدعبدالله». */
  glued: boolean
}

export type RarityOf = (part: PartInfo) => 1 | 2 | 3 | 'unknown'

const TITLE_WORDS = new Set(TITLE_OR_NAME.map(foldArabicWord))

/** «أم سعود», «أبو محمد»; not «أبو بكر», which is a given name. */
function isKunya(p: NamePiece): boolean {
  return p.part.script === 'arabic' && p.part.known === null && /^(?:ام|ابو|ابا|ابي|بو) /.test(p.text.trim().split(/\s+/u).map(foldArabicWord).join(' '))
}

function matched(m: PartMatch): boolean {
  return m.kind !== 'distinct'
}

function size(name: ReadName): string {
  return name.pieces.map((p) => (p.part.aal ? '!' : '') + p.part.key).join(' ')
}

/** Compares in one fixed order whatever order it was called in, so the result cannot depend on it. */
export function compareNames(reader: NameReader, a: ReadName, b: ReadName, rarity: RarityOf): NameComparison {
  const swap = a.pieces.length > b.pieces.length || (a.pieces.length === b.pieces.length && size(a) > size(b))
  const r = swap ? compareOrdered(reader, b, a, rarity) : compareOrdered(reader, a, b, rarity)
  if (!swap) return r
  return {
    ...r,
    pairs: r.pairs.map((p) => ({ ...p, a: p.b, b: p.a })),
    onlyA: r.onlyB,
    onlyB: r.onlyA,
    conflicts: r.conflicts.map((c) => ({ ...c, a: c.b, b: c.a })),
  }
}

function compareOrdered(reader: NameReader, a: ReadName, b: ReadName, rarity: RarityOf): NameComparison {
  const S = a.pieces
  const L = b.pieces
  if (S.length === 0 || L.length === 0) return finish('unknown', [], [...S], [...L], [], ['name-missing'], false)

  const direct = align(reader, S, L, rarity)
  if (direct) return direct

  // Typed without any space: «محمدعبدالله».
  if (S.length !== L.length && S.every((p) => p.part.script === 'arabic' && !p.part.aal) && L.every((p) => p.part.script === 'arabic' && !p.part.aal)) {
    const joined = (xs: readonly NamePiece[]): string => xs.map((p) => p.part.key).join('')
    if (joined(S) === joined(L)) {
      const pairs = L.map((p) => ({ a: S[0] as NamePiece, b: p, match: { kind: 'variant' } as PartMatch, points: pointsOf(p.part, p.part, 'variant', rarity) }))
      return finish('full', pairs, [], [], [], [], true)
    }
  }

  // «السيد محمد علي» and «محمد علي»: a title, or a first name the other record leaves out.
  for (const [x, y, dropped] of [[S, L, 'a'], [L, S, 'b']] as const) {
    const lead = x[0] as NamePiece
    if (x.length > 1 && lead.part.script === 'arabic' && TITLE_WORDS.has(lead.part.key) && !(TITLE_WORDS.has((y[0] as NamePiece).part.key))) {
      const rest = dropped === 'a' ? align(reader, x.slice(1), y, rarity) : align(reader, y, x.slice(1), rarity)
      if (rest && rest.relation !== 'part-conflict' && rest.relation !== 'first-only') {
        ;(dropped === 'a' ? rest.onlyA : rest.onlyB).unshift(lead)
        rest.flags.push('title-as-name')
        return rest
      }
    }
  }

  // «أم سعود منيرة الدوسري» and «منيرة الدوسري»: what she is called by, then her name. «أم سعود» alone names nobody else.
  for (const [x, y, dropped] of [[S, L, 'a'], [L, S, 'b']] as const) {
    const lead = x[0] as NamePiece
    const next = x[1]?.part
    if (!next || next.family || !isKunya(lead) || isKunya(y[0] as NamePiece)) continue
    const rest = dropped === 'a' ? align(reader, x.slice(1), y, rarity) : align(reader, y, x.slice(1), rarity)
    if (!rest || rest.relation === 'part-conflict') continue
    ;(dropped === 'a' ? rest.onlyA : rest.onlyB).unshift(lead)
    rest.flags.push('kunya')
    // «أبو محمد خالد» may be the father of a محمد خالد.
    if (rest.relation === 'given-only') rest.flags.push('first-only')
    return rest
  }

  // The same names in another order.
  if (S.length === L.length && S.length > 1) {
    const order = permutation(reader, S, L)
    if (order) {
      const pairs = S.map((p, i) => pairOf(reader, p, L[order[i] as number] as NamePiece, rarity))
      const familyFirst = (S[0] as NamePiece).part.family !== (L[0] as NamePiece).part.family
      return finish(familyFirst ? 'family-first' : 'swapped', pairs, [], [], [], familyFirst ? [] : ['swapped'], false)
    }
  }

  // «أحمد حسن» inside «محمد أحمد حسن»: a father and his child.
  for (let from = 1; from < L.length && L.length - from >= S.length; from++) {
    const tail = align(reader, S, L.slice(from), rarity)
    if (S.length >= 2 && tail && (tail.relation === 'full' || tail.relation === 'missing-later')) {
      return finish('father-and-child', tail.pairs, [], L.slice(0, from), [], ['father-and-child'], false)
    }
    if (from === 1 && S.length >= 2 && !tail && matched(reader.compare((S[0] as NamePiece).part, (L[1] as NamePiece).part)) && matched(reader.compare((S[1] as NamePiece).part, (L[0] as NamePiece).part))) {
      return finish('swapped', [], [...S], [...L], [], ['swapped'], false)
    }
  }
  // «سالم راشد الدوسري» and «راشد سالم الدوسري».
  if (S.length >= 2 && L.length >= 2 && matched(reader.compare((S[0] as NamePiece).part, (L[1] as NamePiece).part)) && matched(reader.compare((S[1] as NamePiece).part, (L[0] as NamePiece).part))) {
    return finish('swapped', [], [...S], [...L], [], ['swapped'], false)
  }

  const first = { a: S[0] as NamePiece, b: L[0] as NamePiece, match: reader.compare((S[0] as NamePiece).part, (L[0] as NamePiece).part) }
  const later: PartPair[] = []
  const usedL = new Set<number>()
  for (const p of S.slice(1)) {
    const j = L.findIndex((q, k) => k > 0 && !usedL.has(k) && matched(reader.compare(p.part, q.part)))
    if (j > 0) {
      usedL.add(j)
      later.push({ ...pairOf(reader, p, L[j] as NamePiece, rarity), points: 0 })
    }
  }
  return finish('different', later, [], [], [first], ['first-different'], false)
}

/** Aligns two names whose first parts match, or returns null. */
function align(reader: NameReader, S: readonly NamePiece[], L: readonly NamePiece[], rarity: RarityOf): NameComparison | null {
  if (!matched(reader.compare((S[0] as NamePiece).part, (L[0] as NamePiece).part))) return null
  const n = S.length
  const m = L.length
  // Longest ordered match of the rest, weighing a sure match above a doubtful one.
  const best: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const gain = (i: number, j: number): number => {
    const match = reader.compare((S[i] as NamePiece).part, (L[j] as NamePiece).part)
    return matched(match) ? 100 + Math.round(PART_FACTOR[match.kind] * 50) : 0
  }
  for (let i = n - 1; i >= 1; i--) {
    for (let j = m - 1; j >= 1; j--) {
      const g = gain(i, j)
      const row = best[i] as number[]
      const below = best[i + 1] as number[]
      row[j] = Math.max(below[j] as number, row[j + 1] as number, g > 0 ? g + (below[j + 1] as number) : 0)
    }
  }
  const at: Array<[number, number]> = [[0, 0]]
  let i = 1
  let j = 1
  while (i < n && j < m) {
    const g = gain(i, j)
    if (g > 0 && (best[i] as number[])[j] === g + ((best[i + 1] as number[])[j + 1] as number)) {
      at.push([i, j])
      i++
      j++
    } else if ((best[i] as number[])[j] === (best[i] as number[])[j + 1]) j++
    else i++
  }

  const pairs = at.map(([x, y]) => pairOf(reader, S[x] as NamePiece, L[y] as NamePiece, rarity))
  const onlyA: NamePiece[] = []
  const onlyB: NamePiece[] = []
  const conflicts: NameComparison['conflicts'] = []
  const flags: IdentityFlag[] = []
  let incomparableTail = false
  at.forEach(([x, y], k) => {
    const next = at[k + 1]
    const gapS = S.slice(x + 1, next ? next[0] : n)
    const gapL = L.slice(y + 1, next ? next[1] : m)
    if (gapS.length === 0 || gapL.length === 0) {
      onlyA.push(...gapS)
      onlyB.push(...gapL)
      return
    }
    const endS = (gapS[gapS.length - 1] as NamePiece).part
    const endL = (gapL[gapL.length - 1] as NamePiece).part
    // One gives the grandfather, the other the family: nothing to compare. «آل سعود» and «السعود» are two families.
    if (!next && reader.compare(endS, endL).why !== 'aal' && endS.family !== endL.family && gapS.length + gapL.length <= 3 && Math.min(gapS.length, gapL.length) === 1) {
      const familySide = endS.family ? gapS : gapL
      if (familySide.length === 1) {
        incomparableTail = true
        onlyA.push(...gapS)
        onlyB.push(...gapL)
        return
      }
    }
    const a = gapS[0] as NamePiece
    const b = gapL[0] as NamePiece
    conflicts.push({ a, b, match: reader.compare(a.part, b.part) })
    onlyA.push(...gapS.slice(1))
    onlyB.push(...gapL.slice(1))
  })

  const firstMatch = (pairs[0] as PartPair).match
  if (firstMatch.kind === 'close') flags.push('close-first')
  const endings = [yaaEnding(S[0] as NamePiece), yaaEnding(L[0] as NamePiece)]
  if (endings[0] !== null && endings[1] !== null && endings[0] !== endings[1]) flags.push('yaa-or-alef')
  if (firstMatch.kind === 'article') flags.push('article-first')
  if (firstMatch.kind === 'ambiguous' || firstMatch.unlisted) flags.push('ambiguous-spelling')
  for (const p of pairs.slice(1)) {
    if (p.match.kind === 'close') flags.push('close-part')
    if (p.match.kind === 'ambiguous') flags.push('ambiguous-spelling')
  }
  if (pairs.some((p) => p.match.kind === 'nickname')) flags.push('nickname')
  if (pairs.some((p) => p.match.kind === 'initial')) flags.push('initial')
  if (pairs.some((p) => p.match.kind === 'shortened')) flags.push('shortened')

  let relation: NameRelation
  const fatherAgrees = at.length > 1 && (at[1] as [number, number])[0] === 1 && (at[1] as [number, number])[1] === 1
  if (conflicts.length > 0) {
    relation = 'part-conflict'
    flags.push('part-conflict')
  } else if (n === 1 || m === 1) {
    relation = 'given-only'
    flags.push('given-only')
  } else if (incomparableTail) {
    relation = fatherAgrees ? 'partial' : 'first-only'
    flags.push(fatherAgrees ? 'incomparable-tail' : 'first-only')
  } else if (onlyA.length === 0 && onlyB.length === 0) relation = 'full'
  // Each has a name the other lacks, in different places.
  else if (fatherAgrees && onlyA.length > 0 && onlyB.length > 0) {
    relation = 'partial'
    flags.push('incomparable-tail')
  }
  else if (fatherAgrees) relation = 'missing-later'
  else {
    relation = 'missing-father'
    flags.push('missing-father')
  }
  return finish(relation, pairs, onlyA, onlyB, conflicts, flags, false)
}

function pointsOf(p: PartInfo, q: PartInfo, kind: PartMatch['kind'], rarity: RarityOf): number {
  // The commoner reading of the two decides.
  const x = PART_POINTS[rarity(p)]
  const y = PART_POINTS[rarity(q)]
  return Math.round(Math.min(x, y) * PART_FACTOR[kind])
}

function pairOf(reader: NameReader, a: NamePiece, b: NamePiece, rarity: RarityOf): PartPair {
  const match = reader.compare(a.part, b.part)
  return { a, b, match, points: pointsOf(a.part, b.part, match.kind, rarity) }
}

/** One-to-one match of all parts, or null. Names are short, so a greedy search from the sure matches is enough. */
function permutation(reader: NameReader, S: readonly NamePiece[], L: readonly NamePiece[]): number[] | null {
  const used = new Set<number>()
  const order: number[] = []
  for (const p of S) {
    let found = -1
    let factor = 0
    L.forEach((q, j) => {
      if (used.has(j)) return
      const m = reader.compare(p.part, q.part)
      if (matched(m) && m.kind !== 'initial' && m.kind !== 'close' && m.kind !== 'nickname' && PART_FACTOR[m.kind] > factor) {
        found = j
        factor = PART_FACTOR[m.kind]
      }
    })
    if (found < 0) return null
    used.add(found)
    order.push(found)
  }
  return order
}

function finish(relation: NameRelation, pairs: PartPair[], onlyA: NamePiece[], onlyB: NamePiece[], conflicts: NameComparison['conflicts'], flags: IdentityFlag[], glued: boolean): NameComparison {
  const base = NAME_RELATION_POINTS[relation]
  // Where the names contradict each other, the parts that agree earn nothing: brothers share a father's name.
  if (base < 0 && relation !== 'first-only') pairs = pairs.map((p) => ({ ...p, points: 0 }))
  const parts = pairs.reduce((sum, p) => sum + p.points, 0)
  if (base >= 0 && relation !== 'unknown' && parts < COMMON_NAME_BELOW) flags.push('common-name')
  return { relation, points: Math.min(NAME_POINTS_MAX, base + parts), pairs, onlyA, onlyB, conflicts, flags, glued }
}
