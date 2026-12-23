/**
 * Latin spellings of Arabic names. «Mohamed», «Muhammad» and «Mo7amed» are not converted to an Arabic spelling:
 * a Latin word becomes a lattice holding every reading its letters allow, and an Arabic name is compared with the
 * whole lattice. Nothing here picks one spelling as the true one.
 *
 * Costs are small integers (tenths): 0 is an everyday reading, 10 an unusual one, PLAIN_COST the most two spellings
 * of one name may differ by.
 */

export interface LatinReading {
  /** Arabic letters this piece can stand for. '' = a short vowel, which Arabic does not write. */
  arabic: string
  cost: number
}

export interface LatticeEdge {
  /** Offsets in `LatinLattice.latin`. */
  from: number
  to: number
  latin: string
  readings: readonly LatinReading[]
}

export interface LatinLattice {
  /** The folded word the offsets refer to: lower case, no accents, hyphens or spaces. */
  latin: string
  edges: readonly LatticeEdge[]
}

/** The most two spellings of one name may differ by. */
export const PLAIN_COST = 10
/** From here on a reading is possible but unusual («Samer» for «سمير»), and is never treated as sure. */
export const UNUSUAL_COST = 6
const NEVER = 1000

// ---------------------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------------------

/** Latin consonant spellings → Arabic letters and their cost. Digits are the chat alphabet. */
const CONSONANTS: Readonly<Record<string, string>> = {
  b: 'ب0', p: 'ب0', t: 'ت0 ط0', th: 'ث0 ذ8', d: 'د0 ض0', dh: 'ذ0 ض4 ظ4', dz: 'ظ6',
  s: 'س0 ص0 ث4', sh: 'ش0', ch: 'ش3 خ5 ك6', sch: 'ش2', z: 'ز0 ظ3 ذ3 ض8', j: 'ج0', g: 'ج0 غ4 ق6', gh: 'غ0', dj: 'ج1',
  k: 'ك0 ق2 خ8', kh: 'خ0', q: 'ق0', c: 'ك2 س5', ck: 'ك2', h: 'ه0 ح0', f: 'ف0', ph: 'ف0', v: 'ف2', r: 'ر0', l: 'ل0', m: 'م0', n: 'ن0',
  '2': 'ء0 ق2', '3': 'ع0', "3'": 'غ0', '5': 'خ0', '6': 'ط0', "6'": 'ظ0', '7': 'ح0', "7'": 'خ0', '8': 'ق2 غ4', '9': 'ص0 ق3', "'": 'ء0 ع0',
}

/** Latin vowel spellings → class and cost against each Arabic vowel. a/i/u are short; ا ي و are written. */
const VOWELS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  a: { a: 0, i: 15, u: 15, ا: 0, ي: NEVER, و: NEVER },
  e: { a: 0, i: 0, u: 12, ا: 5, ي: 8, و: NEVER },
  i: { a: 15, i: 0, u: 15, ا: 15, ي: 0, و: NEVER },
  y: { a: 15, i: 3, u: 15, ا: NEVER, ي: 0, و: NEVER },
  o: { a: 15, i: 15, u: 0, ا: 12, ي: NEVER, و: 0 },
  u: { a: 15, i: 15, u: 0, ا: 15, ي: NEVER, و: 0 },
  w: { a: NEVER, i: NEVER, u: 5, ا: NEVER, ي: NEVER, و: 0 },
  yy: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  ww: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: NEVER, و: 0 },
  aa: { a: 8, i: NEVER, u: NEVER, ا: 0, ي: NEVER, و: NEVER },
  ae: { a: 5, i: NEVER, u: NEVER, ا: 1, ي: NEVER, و: NEVER },
  ee: { a: NEVER, i: 8, u: NEVER, ا: 12, ي: 0, و: NEVER },
  ea: { a: NEVER, i: 8, u: NEVER, ا: 6, ي: 2, و: NEVER },
  ie: { a: NEVER, i: 5, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  ei: { a: NEVER, i: 6, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  ey: { a: NEVER, i: 6, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  ai: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  ay: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  iy: { a: NEVER, i: 6, u: NEVER, ا: NEVER, ي: 0, و: NEVER },
  oo: { a: NEVER, i: NEVER, u: 6, ا: NEVER, ي: NEVER, و: 0 },
  ou: { a: NEVER, i: NEVER, u: 2, ا: NEVER, ي: NEVER, و: 0 },
  ow: { a: NEVER, i: NEVER, u: 6, ا: NEVER, ي: NEVER, و: 0 },
  au: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: NEVER, و: 1 },
  aw: { a: NEVER, i: NEVER, u: NEVER, ا: NEVER, ي: NEVER, و: 0 },
}

type EdgeKind = 'consonant' | 'vowel' | 'article' | 'abu' | 'allah' | 'final-a'

interface Edge {
  from: number
  to: number
  latin: string
  kind: EdgeKind
  letters?: Readonly<Record<string, number>>
  vowels?: Readonly<Record<string, number>>
}

const CONSONANT_TABLE: ReadonlyMap<string, Readonly<Record<string, number>>> = new Map(
  Object.entries(CONSONANTS).map(([latin, list]) => [latin, Object.fromEntries(list.split(' ').map((r) => [r[0] as string, Number(r.slice(1))]))]),
)

// ---------------------------------------------------------------------------------------------------------
// Folding a Latin word
// ---------------------------------------------------------------------------------------------------------

const DIN = /^(.{3,}?)(?:[aeu]?l|[aeiu]d)?d(?:i|ee|e|y)ne?$/
const DIN_HEAD = /(?:r|h|s|z|l|m|n|f|a|d)$/

/** Lower case, no accents; assimilated articles («Ash-Sharqawi», «Abdurrahman») are written «al». */
export function foldLatin(word: string): string {
  let s = word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  s = s.replace(/[ʿʾ‘’`´ʼ]/gu, "'").replace(/x/g, 'ks').replace(/ß/g, 'ss')
  // «As-Sayed», «Ar Rashid», «Ash-Sharqawi», «Abd ar-Rahman»: the article before a sun letter.
  s = s.replace(/(^|[\s-])[ae](sh|[srdntz])[\s-]+(?=\2)/g, '$1al')
  // Between letters, an apostrophe is a sign for ء or ع; elsewhere it is punctuation. After 3, 6 and 7 it is a dot.
  s = s.replace(/[^\p{L}\p{N}']/gu, '').replace(/^'+/, '')
  s = s.replace(/^(3?abd)[aeiou]{1,2}(sh(?=sh)|([rsndtz])(?=\3))/, '$1al')
  const din = DIN.exec(s)
  if (din && din[1] !== undefined && s.length >= 7 && /(?:l|d)d(?:i|ee|e|y)ne?$/.test(s) && DIN_HEAD.test(din[1])) s = `${din[1]}aldin`
  return s
}

// ---------------------------------------------------------------------------------------------------------
// The lattice
// ---------------------------------------------------------------------------------------------------------

/** Edges by the offset they start at. */
export function latinEdges(latin: string): Edge[][] {
  const n = latin.length
  const out: Edge[][] = []
  for (let i = 0; i < n; i++) {
    const here: Edge[] = []
    for (let len = Math.min(3, n - i); len >= 1; len--) {
      const piece = latin.slice(i, i + len)
      const letters = CONSONANT_TABLE.get(piece)
      if (letters) {
        here.push({ from: i, to: i + len, latin: piece, kind: 'consonant', letters })
        // A doubled consonant is one letter with shadda: «mm», «ss», «shsh».
        if (latin.startsWith(piece, i + len)) here.push({ from: i, to: i + 2 * len, latin: piece + piece, kind: 'consonant', letters })
      }
      const vowels = VOWELS[piece]
      if (vowels) here.push({ from: i, to: i + len, latin: piece, kind: 'vowel', vowels })
    }
    const rest = latin.slice(i)
    const article = /^(?:[aeiou]l|ou?l|l)/.exec(rest)
    if (article && rest.length > article[0].length + 1) here.push({ from: i, to: i + article[0].length, latin: article[0], kind: 'article' })
    // «ell» of «Abdellatif» may be the article and the first letter of the name, which the edges above give.
    if (i === 0) {
      const abu = /^ab(?:ou|oo|o|u|i|a)/.exec(rest)
      if (abu && rest.length > abu[0].length + 1) here.push({ from: 0, to: abu[0].length, latin: abu[0], kind: 'abu' })
    } else {
      if (/^[aeou]?ll?(?:ah|a|h)?$/.test(rest)) here.push({ from: i, to: n, latin: rest, kind: 'allah' })
      if (/^(?:ah?|eh?|at|et|aa)$/.test(rest)) here.push({ from: i, to: n, latin: rest, kind: 'final-a' })
    }
    out.push(here)
  }
  return out
}

function readingsOf(edge: Edge): LatinReading[] {
  if (edge.kind === 'article') return [{ arabic: 'ال', cost: 0 }]
  if (edge.kind === 'abu') return [{ arabic: 'ابو', cost: 0 }]
  if (edge.kind === 'allah') return [{ arabic: 'الله', cost: 0 }]
  if (edge.kind === 'final-a') return [{ arabic: 'ة', cost: 0 }, { arabic: 'ا', cost: 0 }, { arabic: 'ى', cost: 0 }, { arabic: 'اء', cost: 3 }]
  if (edge.letters) return Object.entries(edge.letters).map(([arabic, cost]) => ({ arabic, cost }))
  const v = edge.vowels as Readonly<Record<string, number>>
  const short = Math.min(v.a as number, v.i as number, v.u as number)
  const out: LatinReading[] = []
  if (short < NEVER) out.push({ arabic: '', cost: short })
  for (const letter of ['ا', 'ي', 'و']) if ((v[letter] as number) <= PLAIN_COST) out.push({ arabic: letter, cost: v[letter] as number })
  return out
}

/**
 * Every reading of a Latin word, as a graph: a path from offset 0 to the end is one way to read it. «Mohamed» holds
 * «محمد», «محامد» and «موهمد» alike. «ع» and «ء» are often left out of Latin; the comparison allows for that, the
 * lattice shows only what is written.
 */
export function latinLattice(word: string): LatinLattice {
  const latin = foldLatin(word)
  const edges: LatticeEdge[] = []
  for (const here of latinEdges(latin)) for (const e of here) edges.push({ from: e.from, to: e.to, latin: e.latin, readings: readingsOf(e) })
  return { latin, edges }
}

// ---------------------------------------------------------------------------------------------------------
// The Arabic side
// ---------------------------------------------------------------------------------------------------------

type Unit =
  | { k: 'letter'; ch: string }
  | { k: 'short'; v: 'a' | 'i' | 'u'; throat: boolean; beforeGlide: boolean }
  /** A place where an unvocalised name may have a vowel. */
  | { k: 'any' }
  | { k: 'hamza' }
  | { k: 'ayn' }
  /** `afterI`: a pure long vowel («عيسى»), not the glide of «زَينب». */
  | { k: 'long'; v: 'ا' | 'ي' | 'و'; afterI?: boolean }
  | { k: 'taa' }
  | { k: 'final-ya'; dotted: boolean }
  | { k: 'final-alef'; hamza: boolean }
  | { k: 'silent-waw' }
  | { k: 'article' }
  | { k: 'abu' }
  | { k: 'allah' }

const SHORT: Readonly<Record<string, 'a' | 'i' | 'u'>> = { '\u064e': 'a', '\u0650': 'i', '\u064f': 'u' }

/**
 * The sound units of an Arabic word. `vocalised`: the word carries its short vowels (a lexicon entry), so a missing
 * mark means no vowel. Otherwise any vowel may stand between two consonants.
 */
export function arabicUnits(word: string, vocalised: boolean): Unit[] {
  const units: Unit[] = []
  let s = word
  const allah = s.length > 4 && /الله$/.test(s)
  if (allah) s = s.slice(0, -4)
  const bare = s.replace(/[\u064b-\u0652]/g, '')
  if (/^ا?بو(?=.{2})/.test(bare) && bare.startsWith('ابو')) {
    units.push({ k: 'abu' })
    s = s.slice(s.indexOf('و') + 1)
  }
  const chars = [...s]
  const isMark = (c: string | undefined): boolean => c !== undefined && c >= '\u064b' && c <= '\u0652'
  const nextLetter = (i: number): string | undefined => {
    let j = i + 1
    while (isMark(chars[j])) j++
    return chars[j]
  }
  const push = (u: Unit): void => void units.push(u)
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i] as string
    if (isMark(c)) {
      // A sukun in the lexicon stands for a vowel that varies: «يوسْف».
      if (c === '\u0652') push({ k: 'any' })
      const v = SHORT[c]
      if (!v) continue
      const next = nextLetter(i)
      if (next === undefined && !allah) continue
      // The short vowel before its own long letter, and before «ة», is not heard twice.
      if ((v === 'a' && (next === 'ا' || next === 'ة' || next === 'ى')) || (v === 'i' && next === 'ي' && nextIsVowelLetter(i)) || (v === 'u' && next === 'و' && nextIsVowelLetter(i))) continue
      push({ k: 'short', v, throat: next !== undefined && 'عأءئؤ'.includes(next), beforeGlide: next === 'ي' || next === 'و' })
      continue
    }
    const last = nextLetter(i) === undefined && !allah
    const first = i === 0 && units.length === 0
    const two = c === 'ا' && nextLetter(i) === 'ل'
    // «ال» at the start, after «عبد», «ابو» and before «دين»: written «el», «al», «ul».
    if (two && (first || endsCompoundHead(units) || /^الدين/.test(chars.slice(i).join('').replace(/[\u064b-\u0652]/g, ''))) && chars.length - i > 3) {
      push({ k: 'article' })
      i += chars.slice(i + 1).findIndex((x) => x === 'ل') + 1
      continue
    }
    if (c === 'أ' || c === 'إ' || c === 'ٱ' || c === 'ء' || c === 'ؤ' || c === 'ئ') push({ k: 'hamza' })
    else if (c === 'آ') push({ k: 'long', v: 'ا' })
    else if (c === 'ا') {
      if (first) push({ k: 'hamza' })
      else if (last) push({ k: 'final-alef', hamza: false })
      else if (nextLetter(i) === 'ء' && nextLetter(chars.indexOf('ء', i)) === undefined && !allah) {
        push({ k: 'final-alef', hamza: true })
        break
      } else push({ k: 'long', v: 'ا' })
    } else if (c === 'ع') push({ k: 'ayn' })
    // «منة الله»: the ة is heard as a ت.
    else if (allah && nextLetter(i) === undefined && (c === 'ة' || (!vocalised && c === 'ه' && units.length > 1))) {
      if (vocalised) push({ k: 'short', v: 'a', throat: false, beforeGlide: false })
      push({ k: 'letter', ch: 'ت' })
    }
    else if (c === 'ة' || (!vocalised && c === 'ه' && last && units.length > 1)) push({ k: 'taa' })
    else if (c === 'ى' || (c === 'ي' && last && !vocalised)) push({ k: 'final-ya', dotted: c === 'ي' })
    else if (c === 'و' && last && bare.length === 4 && bare === 'عمرو') push({ k: 'silent-waw' })
    else if (c === 'ي' || c === 'و') push({ k: 'long', v: c, afterI: vocalised && (chars[i - 1] === (c === 'ي' ? '\u0650' : '\u064f') || chars[i - 1] === 'إ') })
    else push({ k: 'letter', ch: c })
    if (!vocalised && !last && c !== 'ة' && !'اوية'.includes(nextLetter(i) ?? '')) push({ k: 'any' })
    else if (!vocalised && !last && 'وي'.includes(nextLetter(i) ?? '')) push({ k: 'any' })
  }
  if (allah) push({ k: 'allah' })
  return units

  /** «ِي» is one long vowel; the ي of «سَيِّد» is a consonant and comes after another vowel. */
  function nextIsVowelLetter(i: number): boolean {
    let j = i + 1
    while (isMark(chars[j])) j++
    return !isMark(chars[j + 1])
  }
}

function endsCompoundHead(units: readonly Unit[]): boolean {
  if (units.length === 1 && (units[0] as Unit).k === 'abu') return true
  const letters = units.filter((u) => u.k === 'letter' || u.k === 'ayn')
  return letters.length === 3 && letters[0]?.k === 'ayn' && isLetter(letters[1], 'ب') && isLetter(letters[2], 'د') && units.every((u) => u.k !== 'long')
}

function isLetter(u: Unit | undefined, ch: string): boolean {
  return u !== undefined && u.k === 'letter' && u.ch === ch
}

// ---------------------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------------------

function pairCost(e: Edge, u: Unit, atEnd: boolean): number {
  switch (u.k) {
    case 'letter':
      return e.letters?.[u.ch] ?? NEVER
    case 'hamza':
      return e.letters?.['ء'] ?? NEVER
    case 'ayn':
      return e.letters?.['ع'] ?? NEVER
    case 'short':
      if (!e.vowels) return NEVER
      return u.throat && e.latin === 'aa' && u.v === 'a' ? 0 : (e.vowels[u.v] as number)
    case 'any':
      if (!e.vowels) return NEVER
      return Math.min(e.vowels.a as number, e.vowels.i as number, e.vowels.u as number)
    case 'long':
      if (e.latin === '2') return u.v === 'ا' ? NEVER : 5
      if (!e.vowels) return NEVER
      if (u.afterI && /^a[iywu]$/.test(e.latin)) return 8
      // «Eman», «Eslam»: a first «e» is an ordinary spelling of «إي».
      return u.v === 'ي' && e.latin === 'e' && e.from === 0 ? 2 : (e.vowels[u.v] as number)
    case 'taa':
      return e.kind === 'final-a' ? (e.latin === 'aa' ? 6 : 0) : atEnd && e.latin === 'h' ? 0 : NEVER
    case 'final-ya':
      if (e.vowels) {
        if (u.dotted) return e.latin === 'e' ? 6 : e.latin === 'a' ? 10 : (e.vowels['ي'] as number)
        return Math.min(e.vowels['ا'] as number, (e.vowels['ي'] as number) + 5)
      }
      return e.kind === 'final-a' ? (u.dotted ? 10 : 0) : NEVER
    case 'final-alef':
      if (e.kind === 'final-a') return u.hamza ? (e.latin === 'aa' ? 0 : 3) : e.latin === 'aa' ? 6 : 0
      return e.vowels && !u.hamza ? (e.vowels['ا'] as number) : NEVER
    case 'silent-waw':
      return e.latin === 'o' || e.latin === 'u' ? 0 : NEVER
    case 'article':
      return e.kind === 'article' ? 0 : NEVER
    case 'abu':
      return e.kind === 'abu' ? 0 : NEVER
    case 'allah':
      return e.kind === 'allah' ? 0 : NEVER
  }
}

/** The cost of an Arabic unit that the Latin spelling leaves out. */
function skipUnit(u: Unit, noVowels: boolean): number {
  switch (u.k) {
    case 'any':
    case 'hamza':
    case 'ayn':
    case 'silent-waw':
      return 0
    case 'short':
      return noVowels ? 1 : u.beforeGlide ? 4 : 5
    case 'long':
      return noVowels ? 4 : u.v === 'ا' ? 12 : 15
    case 'final-alef':
      return u.hamza && noVowels ? 5 : 15
    case 'taa':
      return 20
    default:
      return NEVER
  }
}

const isVowelLetter = /[aeiouy]/

/**
 * The lowest cost at which a folded Latin word reads as an Arabic word. 0 = an everyday spelling of it; above
 * PLAIN_COST the two are treated as different names.
 */
export function latinArabicCost(edges: readonly Edge[][], latin: string, units: readonly Unit[], vocalised: boolean): number {
  const n = latin.length
  const m = units.length
  const noVowels = !isVowelLetter.test(latin.replace(/^3?a(?=bd)/, ''))
  const width = m + 1
  const best = new Float64Array((n + 1) * width).fill(NEVER)
  best[0] = 0
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const cost = best[i * width + j] as number
      if (cost > 2 * PLAIN_COST) continue
      if (j < m) {
        const skipped = cost + skipUnit(units[j] as Unit, noVowels)
        if (skipped < (best[i * width + j + 1] as number)) best[i * width + j + 1] = skipped
      }
      if (i === n) continue
      for (const e of edges[i] as Edge[]) {
        const at = e.to * width
        if (j < m) {
          const total = cost + pairCost(e, units[j] as Unit, e.to === n)
          if (total < (best[at + j + 1] as number)) best[at + j + 1] = total
        }
        // A vowel Arabic has no place for: «Bader» for «بَدر». At the end it makes another name («Amina»).
        if (e.kind === 'vowel' && e.latin.length === 1 && e.latin !== 'w' && e.latin !== 'y') {
          const extra = cost + (e.to === n ? (e.latin === 'e' && i > 0 ? 5 : 20) : vocalised ? 7 : 4)
          if (extra < (best[at + j] as number)) best[at + j] = extra
        } else if (e.latin === "'") {
          if (cost + 2 < (best[at + j] as number)) best[at + j] = cost + 2
        }
      }
    }
  }
  return best[n * width + m] as number
}

/** How far apart two Latin spellings are when neither is a name we know: same letters, same kind of vowels. */
export function latinLatinCost(ea: readonly Edge[][], a: string, eb: readonly Edge[][], b: string): number {
  const n = a.length
  const m = b.length
  const width = m + 1
  const best = new Float64Array((n + 1) * width).fill(NEVER)
  best[0] = 0
  const relax = (at: number, cost: number): void => {
    if (cost < (best[at] as number)) best[at] = cost
  }
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const cost = best[i * width + j] as number
      if (cost > 2 * PLAIN_COST) continue
      const ha = i < n ? (ea[i] as Edge[]) : []
      const hb = j < m ? (eb[j] as Edge[]) : []
      for (const e of ha) {
        for (const f of hb) {
          if (e.letters && f.letters) {
            let c = NEVER
            for (const ch in e.letters) {
              const other = f.letters[ch]
              if (other !== undefined) c = Math.min(c, (e.letters[ch] as number) + other)
            }
            if (c < NEVER) relax(e.to * width + f.to, cost + c)
          } else if (e.vowels && f.vowels) {
            let c = e.latin === f.latin ? 0 : NEVER
            for (const v of ['a', 'i', 'u', 'ا', 'ي', 'و']) c = Math.min(c, (e.vowels[v] as number) + (f.vowels[v] as number))
            relax(e.to * width + f.to, cost + c)
          } else if (e.kind === f.kind && (e.kind === 'article' || e.kind === 'abu' || e.kind === 'allah')) relax(e.to * width + f.to, cost)
        }
        if (e.kind === 'vowel' && 'aeiou'.includes(e.latin)) relax(e.to * width + j, cost + (e.to === n ? 20 : 6))
        else if (e.latin === "'" || e.latin === '3' || e.latin === '2') relax(e.to * width + j, cost + 2)
      }
      for (const f of hb) {
        if (f.kind === 'vowel' && 'aeiou'.includes(f.latin)) relax(i * width + f.to, cost + (f.to === m ? 20 : 6))
        else if (f.latin === "'" || f.latin === '3' || f.latin === '2') relax(i * width + f.to, cost + 2)
      }
    }
  }
  return best[n * width + m] as number
}

export type { Edge as LatinEdge, Unit as ArabicUnit }

// ---------------------------------------------------------------------------------------------------------
// Coarse keys, for finding candidates only
// ---------------------------------------------------------------------------------------------------------

const COARSE: Readonly<Record<string, string>> = {
  ب: 'B', ت: 'S', ط: 'S', ث: 'S', س: 'S', ص: 'S', ش: 'S', د: 'D', ض: 'D', ذ: 'D', ظ: 'D', ز: 'D',
  ج: 'K', غ: 'K', ق: 'K', ك: 'K', خ: 'K', گ: 'K', چ: 'K', ف: 'F', ڤ: 'F', م: 'M', ن: 'N', ل: 'L', ر: 'R', پ: 'B',
}

function collapse(s: string): string {
  return (s.replace(/(.)\1+/g, '$1') || '_')
}

export function coarseArabic(key: string): string {
  const s = (key.length >= 5 && key.startsWith('ال') ? key.slice(2) : key).replace(/هالله$/, 'تالله')
  let out = ''
  for (const ch of s) out += COARSE[ch] ?? ''
  return collapse(out)
}

/** A Latin word can have several coarse keys: «ch» is ش or خ, «2» is ء or ق, «el» may be the article or the name. */
/**
 * Habits of French and English spelling that the sound tables do not hold: the silent last «e» of «Sherine», the «J»
 * of «Jasmine» and «Joussef», «Dj» in «Djamal», the «s» of «Susan», the «c» of «Cyrine». Each gives another spelling
 * to read, asked for only when the word as written reads as no name.
 */
export function latinHabits(latin: string): string[] {
  const out = new Set([latin])
  const also = (pattern: RegExp, to: string): void => {
    for (const w of [...out]) out.add(w.replace(pattern, to))
  }
  also(/^dj/, 'j')
  also(/^ch/, 'sh')
  also(/^j/, 'y')
  also(/(?<=[aeiouy][^aeiouy]{1,2})e$/, '')
  also(/(?<=[aeiouy])s(?=[aeiouy])/g, 'z')
  also(/c(?=[eiy])/g, 's')
  out.delete(latin)
  return [...out].filter((w) => w.length >= 3)
}

export function coarseLatin(latin: string): string[] {
  const variants = new Set<string>()
  const heads = /^(?:al|el|ul|il|ol)/.test(latin) && latin.length >= 5 ? [latin, latin.slice(2)] : [latin]
  for (const word of heads) {
    for (const ch of word.includes('ch') ? ['s', 'k'] : ['']) {
      for (const two of word.includes('2') ? ['', 'k'] : ['']) {
        const s = word
          .replace(/ch/g, ch)
          .replace(/2/g, two)
          .replace(/ph/g, 'f')
          .replace(/7'/g, 'k')
          .replace(/3'/g, 'k')
          .replace(/6'/g, 'd')
          .replace(/[aeiouwyh37']/g, '')
          .replace(/p/g, 'b')
          .replace(/[tsc69]/g, 's')
          .replace(/z/g, 'd')
          .replace(/[jgkq58]/g, 'k')
          .replace(/v/g, 'f')
        variants.add(collapse(s.toUpperCase()))
      }
    }
  }
  return [...variants]
}
