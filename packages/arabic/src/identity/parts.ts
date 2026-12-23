/** Reading a name into comparable parts, and comparing two parts. Pure. */
import { splitName, detectNameScript } from '../names'
import { normalizeForSearch, type SearchOptions } from '../search'
import {
  arabicUnits,
  coarseArabic,
  coarseLatin,
  foldLatin,
  latinArabicCost,
  latinEdges,
  latinHabits,
  latinLatinCost,
  PLAIN_COST,
  UNUSUAL_COST,
  type ArabicUnit,
  type LatinEdge,
} from './lattice'
import { ABD_NAMES, ALLAH_NAMES, DIN_NAMES, FOREIGN_NAMES, LATIN_NICKNAMES, NAME_GROUPS, NICKNAMES, BUSINESS_WORDS, HAMZA_OFTEN_LEFT_OUT, RELATION_WORDS, SPELLING_GROUPS, TITLE_GENDER, WIFE_TITLES, type NameGender, type NameTier } from './lexicon'
import type { PART_FACTOR } from './rules'

const FOLD: SearchOptions = { hamza: true, alefMaqsura: true, taaMarbuta: true, ignoreSpaces: true, foldPersian: true, foldForms: true, ignoreBidiControls: true, ignoreZeroWidth: true }
const HAMZA_KEPT = '\ue000'
/** Letters borrowed for sounds of other languages, and the letter most people type instead: «چيهان» is «جيهان». */
const BORROWED: Readonly<Record<string, string>> = { چ: 'ج', ژ: 'ج', پ: 'ب', ڤ: 'ف' }

/**
 * One Arabic word → its comparison key: no marks or tatweel, hamza seats folded, ى → ي, ة → ه. A final or middle «ء»
 * is KEPT: «علاء» and «علا» are two people. «چ پ ڤ ژ» are read as «ج ب ف ج». `normalizeForSearch` drops it, so it is carried through as a private-use
 * character.
 */
export function foldArabicWord(word: string): string {
  const s = word.normalize('NFKC').replace(/ء(?=[\p{M}\u0640]*و)/gu, 'ؤ').replace(/ء/g, HAMZA_KEPT).replace(/[چژپڤ]/g, (c) => BORROWED[c] as string)
  return normalizeForSearch(s, FOLD).text.replace(/[^\p{L}\p{N}\ue000]/gu, '').replaceAll(HAMZA_KEPT, 'ء')
}

// ---------------------------------------------------------------------------------------------------------
// The lexicon, indexed once
// ---------------------------------------------------------------------------------------------------------

export interface KnownName {
  key: string
  /** As a person would write it, without vowels: for messages. */
  written: string
  tier: NameTier
  use: 'given' | 'family'
  gender: NameGender
  /** One reading for each way the name is vocalised: «نِزار» and «نَزار». Empty for a foreign name. */
  units: Array<readonly ArabicUnit[]>
}

interface Lexicon {
  byKey: ReadonlyMap<string, KnownName>
  byCoarse: ReadonlyMap<string, readonly KnownName[]>
  spelling: ReadonlyMap<string, string>
  /** «george» → جورج. */
  foreign: ReadonlyMap<string, readonly KnownName[]>
  /** The key of a pet name → the keys of the names it is used for; «عبد*» for every compound of «عبد». */
  nicknames: ReadonlyMap<string, ReadonlySet<string>>
  /** Keys that are a woman's name with «ى» and a man's with «ي»: «يسرى» and «يسري». */
  yaaPairs: ReadonlySet<string>
}

const MARKS = /[\u064b-\u0652]/g
const ANY_ABD = 'عبد*'

function buildLexicon(): Lexicon {
  const spelling = new Map<string, string>()
  for (const group of SPELLING_GROUPS) {
    const [head, ...rest] = group.split(' ').map(foldArabicWord)
    for (const other of rest) if (other !== head) spelling.set(other, head as string)
  }
  const byKey = new Map<string, KnownName>()
  const endings = new Map<string, string>()
  const yaaPairs = new Set<string>()
  const add = (vocalised: string, tier: NameTier, use: 'given' | 'family', gender: NameGender): void => {
    const written = vocalised.replace(MARKS, '')
    const folded = foldArabicWord(written)
    const key = spelling.get(folded) ?? folded
    const ending = written.slice(-1)
    if (use === 'given' && /[ىي]/.test(ending)) {
      if ((endings.get(key) ?? ending) !== ending) yaaPairs.add(key)
      endings.set(key, ending)
    }
    const before = byKey.get(key)
    if (before) {
      if (gender !== before.gender) before.gender = 'u'
      if (tier < before.tier) before.tier = tier
      before.units.push(arabicUnits(vocalised, true))
      return
    }
    byKey.set(key, { key, written, tier, use, gender, units: [arabicUnits(vocalised, true)] })
  }
  for (const g of NAME_GROUPS) for (const name of g.names.split(' ')) add(name.replace(/_/g, ''), g.tier, g.use, g.gender)
  ABD_NAMES.split(' ').forEach((name, i) => add(`عَبد${name}`, i < 2 ? 1 : 2, 'given', 'm'))
  for (const name of DIN_NAMES.split(' ')) add(`${name}الدين`, 3, 'given', 'm')
  for (const name of ALLAH_NAMES.split(' ')) add(`${name}الله`, 3, 'given', 'u')
  add('سَيفالإِسلام', 3, 'given', 'm')
  add('عُبَيدالله', 3, 'given', 'm')
  add('أَبوبَكر', 3, 'given', 'm')
  add('عَبدُه', 3, 'given', 'm')
  const keyOf = (written: string): string => {
    const folded = foldArabicWord(written)
    return spelling.get(folded) ?? folded
  }
  const foreign = new Map<string, KnownName[]>()
  for (const row of FOREIGN_NAMES) {
    const [written, gender, latin] = row.split('|') as [string, NameGender, string]
    const key = keyOf(written)
    let name = byKey.get(key)
    if (!name) {
      name = { key, written, tier: 3, use: 'given', gender, units: [] }
      byKey.set(key, name)
    }
    for (const word of latin.split(' ')) foreign.set(word, [...(foreign.get(word) ?? []), name])
  }
  const nicknames = new Map<string, ReadonlySet<string>>()
  for (const row of NICKNAMES) {
    const [nick, names] = row.split('|') as [string, string]
    nicknames.set(keyOf(nick), new Set(names.split(' ').map((n) => (n === ANY_ABD ? n : keyOf(n)))))
  }
  const byCoarse = new Map<string, KnownName[]>()
  for (const k of byKey.values()) {
    const c = coarseArabic(k.key)
    const list = byCoarse.get(c)
    if (list) list.push(k)
    else byCoarse.set(c, [k])
  }
  return { byKey, byCoarse, spelling, foreign, nicknames, yaaPairs }
}

let lexicon: Lexicon | null = null
/** Built on first use; it depends on nothing but the data files. */
export function getLexicon(): Lexicon {
  return (lexicon ??= buildLexicon())
}

// ---------------------------------------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------------------------------------

export interface PartInfo {
  id: number
  script: 'arabic' | 'latin'
  key: string
  /** «آل حمدان»: a family, not the article. */
  aal: boolean
  /** Latin «Al Saud»: written apart, so it can stand for «آل» or «ال». */
  looseArticle: boolean
  /** «م.», «K.» */
  initial: boolean
  known: KnownName | null
  tier: NameTier | null
  /** Reads like a family name: «الشرقاوي», «آل حمدان». */
  family: boolean
  coarse: readonly string[]
  /** Sound units of an Arabic part, read when it first meets a Latin one (`unitsOf`). */
  units: ReadonlyArray<readonly ArabicUnit[]> | null
  edges: readonly LatinEdge[][] | null
  readings: readonly Reading[] | null
  /** The names a pet name is used for; null when the part is not a pet name. */
  nick: ReadonlySet<string> | null
}

export interface Reading {
  name: KnownName
  cost: number
  /** Read through a spelling habit of another language («Sherine»): never a sure match. */
  habit?: true
}

export interface NamePiece {
  part: PartInfo
  /** As written, for the evidence. */
  text: string
}

export interface ReadName {
  raw: string
  pieces: readonly NamePiece[]
  titles: readonly string[]
  gender: 'm' | 'f' | null
  /** The word the gender was read from. */
  genderFrom: string | null
  hadLineage: boolean
  /** «د محمد علي»: a letter without its dot, which may be an initial. */
  bareTitle: boolean
  /** «مدام محمد علي»: the name after a wife's title is a man's, or not known to be a woman's. */
  wifeOf: 'man' | 'unknown' | null
  /** «بنت الحاج محمود», «حرم خالد حسن»: the record is a relative of the person it names. The word, folded. */
  relation: string | null
  /** «شركة النور», «Al Noor Trading»: a business. */
  business: boolean
  /** «العتيبي، خالد»: written family name first. */
  comma: boolean
}

export type PartMatchKind = keyof typeof PART_FACTOR
export interface PartMatch {
  kind: PartMatchKind
  /** Why two parts are different names. */
  why?: 'gender-mark' | 'aal' | 'both-known' | 'letters'
  /** Other names the Latin spelling can stand for. */
  alternatives?: readonly string[]
  /** A transliteration of a name the lexicon does not hold: nothing says which other names it could be. */
  unlisted?: boolean
}

const LINEAGE: Readonly<Record<string, 'm' | 'f'>> = { بن: 'm', ابن: 'm', ولد: 'm', بنت: 'f', ابنه: 'f', bin: 'm', ibn: 'm', ben: 'm', ould: 'm', bint: 'f', bent: 'f' }
const KUNYA = new Set(['ابو', 'ابي', 'ابا', 'بو'])
const HAMZA_LEFT_OUT = new Set(HAMZA_OFTEN_LEFT_OUT.map(foldArabicWord))
const BUSINESS = new Set(BUSINESS_WORDS.map(foldArabicWord))
const RELATIVES = new Set(RELATION_WORDS.map(foldArabicWord))
const NOT_ARTICLE = new Set(['الياس', 'الهام', 'الاء', 'الفت', 'الطاف', 'الماس', 'الين', 'اليسا', 'البير', 'الفريد'])

function stripArticle(p: PartInfo): string | null {
  if (p.script === 'arabic') return p.key.length >= 5 && p.key.startsWith('ال') && !NOT_ARTICLE.has(p.key) ? p.key.slice(2) : null
  const m = /^(?:al|el|ul)(?=.{3})/.exec(p.key)
  return m ? p.key.slice(2) : null
}

/** Shares the work of one job: every distinct part is read once and every pair of parts compared once. */
export class NameReader {
  readonly parts: PartInfo[] = []
  private readonly byKey = new Map<string, PartInfo>()
  private readonly pairs = new Map<number, PartMatch>()
  private readonly words = new Map<string, string>()

  /** `base`: a reader whose parts are shared and never added to. */
  constructor(private readonly base: NameReader | null = null) {}

  /** A reader for one query over a finished list: it knows the list's parts and keeps its own to itself. */
  child(): NameReader {
    return new NameReader(this)
  }

  private fold(word: string): string {
    let key = this.words.get(word)
    if (key === undefined) {
      key = foldArabicWord(word)
      this.words.set(word, key)
    }
    return key
  }

  private intern(script: 'arabic' | 'latin', key: string, aal: boolean, looseArticle: boolean): PartInfo {
    const id = `${script === 'latin' ? 'L' : 'A'}${aal ? '!' : ''}${looseArticle ? '~' : ''}${key}`
    const before = this.base?.byKey.get(id) ?? this.byKey.get(id)
    if (before) return before
    const lex = getLexicon()
    const known = script === 'arabic' && !aal ? (lex.byKey.get(key) ?? null) : null
    const part: PartInfo = {
      id: (this.base?.parts.length ?? 0) + this.parts.length,
      script,
      key,
      aal,
      looseArticle,
      initial: [...key].length === 1,
      known,
      tier: known ? known.tier : null,
      family: aal || known?.use === 'family' || (script === 'arabic' ? /^ال.{3,}ي$/.test(key) && known?.use !== 'given' : /^(?:al|el)[^aeiou].{2,}[iy]$/.test(key)),
      coarse: script === 'arabic' ? [coarseArabic(key)] : coarseLatin(key),
      units: known && known.units.length > 0 ? known.units : null,
      edges: script === 'latin' ? latinEdges(key) : null,
      readings: null,
      nick: aal ? null : (lex.nicknames.get(key) ?? null),
    }
    if (script === 'latin') {
      part.readings = this.readLatin(part)
      const nick = LATIN_NICKNAMES[key]
      if (nick !== undefined && !aal) part.nick = lex.nicknames.get(foldArabicWord(nick)) ?? null
      const best = part.readings[0]
      if (best) {
        part.tier = best.name.tier
        for (const r of part.readings) if (r.cost <= best.cost + 3 && r.name.tier < (part.tier as number)) part.tier = r.name.tier
      }
    }
    this.parts.push(part)
    this.byKey.set(id, part)
    return part
  }

  /** The known names a Latin word can stand for, cheapest first. */
  private readLatin(part: PartInfo): Reading[] {
    const lex = getLexicon()
    const out: Reading[] = []
    if (part.initial) return out
    const seen = new Set<string>()
    for (const name of lex.foreign.get(part.key) ?? []) {
      seen.add(name.key)
      out.push({ name, cost: 0 })
    }
    // «Joseph» is written as in its own language: it is not read letter by letter as well.
    if (out.length > 0) return out
    for (const c of part.coarse) {
      for (const name of lex.byCoarse.get(c) ?? []) {
        if (seen.has(name.key)) continue
        seen.add(name.key)
        const cost = bestCost(part.edges as LatinEdge[][], part.key, name.units, true)
        if (cost <= PLAIN_COST) out.push({ name, cost })
      }
    }
    if (out.length === 0) {
      for (const word of latinHabits(part.key)) {
        const edges = latinEdges(word)
        for (const c of coarseLatin(word)) {
          for (const name of lex.byCoarse.get(c) ?? []) {
            const cost = Math.max(UNUSUAL_COST, bestCost(edges, word, name.units, true))
            if (cost > PLAIN_COST) continue
            const seenAt = out.findIndex((r) => r.name === name)
            if (seenAt < 0) out.push({ name, cost, habit: true })
            else if (cost < (out[seenAt] as Reading).cost) out[seenAt] = { name, cost, habit: true }
          }
        }
      }
    }
    return out.sort((x, y) => x.cost - y.cost || x.name.tier - y.name.tier || (x.name.key < y.name.key ? -1 : 1))
  }

  read(raw: string): ReadName {
    const words = raw.trim().split(/\s+/u)
    const said = this.fold(words[0] ?? '')
    // «بن حازم» is «ابن حازم».
    const lead = said === 'بن' ? 'ابن' : said
    const business = BUSINESS.has(lead.replace(/^ال(?=.{3})/, '')) || words.some((w, i) => i > 0 && /^(?:co|company|corp|ltd|llc|inc|est|trading|store|stores|shop|restaurant|pharmacy|group|market)\.?$/i.test(w))
    if (words.length > 1 && RELATIVES.has(lead)) return { ...this.readWhole(words.slice(1).join(' ')), raw, gender: null, genderFrom: null, wifeOf: null, relation: lead, business }
    return { ...this.readWhole(raw), business }
  }

  private readWhole(raw: string): ReadName {
    const comma = /^([^,،]+)[,،]([^,،]+)$/u.exec(raw)
    if (comma) {
      const head = this.readOrdered(comma[1] as string)
      const tail = this.readOrdered(comma[2] as string)
      if (head.pieces.length === 1 && tail.pieces.length >= 1) {
        return { ...tail, raw, pieces: [...tail.pieces, ...head.pieces], comma: true, gender: tail.gender ?? head.gender, genderFrom: tail.genderFrom ?? head.genderFrom, titles: [...head.titles, ...tail.titles] }
      }
    }
    return { ...this.readOrdered(raw.replace(/[,،]/gu, ' ')), raw }
  }

  private readOrdered(raw: string): ReadName {
    const split = splitName(raw)
    let gender: 'm' | 'f' | null = null
    let genderFrom: string | null = null
    const titles: string[] = []
    for (const h of split.honorifics) {
      titles.push(h.text)
      const g = TITLE_GENDER[this.fold(h.text)] ?? TITLE_GENDER[h.text.toLowerCase().replace(/[^a-z]/g, '')]
      if (g && !gender) {
        gender = g
        genderFrom = h.text
      }
    }
    const bareTitle = split.honorifics.some((h) => h.text === 'د')
    const wife = split.honorifics.some((h) => WIFE_TITLES.includes(this.fold(h.text)) || WIFE_TITLES.includes(h.text.toLowerCase().replace(/[^a-z]/g, '')))
    let hadLineage = false
    const pieces: NamePiece[] = []
    split.parts.forEach((p, index) => {
      let words = p.text.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w))
      // «بن ماجد» → «ماجد». The first «بن» or «بنت» after the given name says whose child the person is, and so the
      // person's own gender; the ones after it speak of the father.
      let lineage: 'm' | 'f' | null = null
      let from = ''
      while (words.length > 1) {
        const w = words[0] as string
        const g = LINEAGE[this.fold(w)] ?? LINEAGE[w.toLowerCase()]
        if (!g) break
        if (!lineage) {
          lineage = g
          from = w
        }
        words = words.slice(1)
      }
      if (words.length === 0) return
      if (lineage) {
        if (!hadLineage && index === 1 && !gender) {
          gender = lineage
          genderFrom = from
        }
        hadLineage = true
      }
      const text = words.join(' ')
      const script = detectNameScript(text)
      if (script === 'arabic' || script === 'mixed' || script === 'other') {
        const part = this.arabicPart(words)
        if (part) pieces.push({ part, text })
      } else {
        const latin = foldLatin(text)
        if (latin === '') return
        const before = pieces[pieces.length - 1]
        // «Seif El Islam», «Nour El Din»: the second word belongs to the first.
        if (before && before.part.script === 'latin' && /^(?:al|el)(?:din|deen|dine|islam)$/.test(latin)) {
          const joined = `${before.text} ${text}`
          pieces[pieces.length - 1] = { part: this.intern('latin', foldLatin(joined), false, false), text: joined }
          return
        }
        const aal = /^aal$/i.test(words[0] as string) && words.length > 1
        const loose = !aal && words.length === 2 && /^al$/i.test(words[0] as string)
        pieces.push({ part: aal ? this.intern('latin', foldLatin(words.slice(1).join(' ')), true, false) : this.intern('latin', latin, false, loose), text })
      }
    })
    // «سالم با جنيد» is «سالم باجنيد».
    for (let i = pieces.length - 2; i >= 1; i--) {
      const [ba, next] = [pieces[i] as NamePiece, pieces[i + 1] as NamePiece]
      if (ba.part.script !== next.part.script || (ba.part.key !== 'با' && ba.part.key !== 'ba')) continue
      const text = `${ba.text} ${next.text}`
      const part = ba.part.script === 'arabic' ? this.arabicPart([`با${next.text.replace(/\s+/gu, '')}`]) : this.intern('latin', foldLatin(`ba${next.text}`), false, false)
      if (part) pieces.splice(i, 2, { part, text })
    }
    const first = pieces[0]?.part
    const firstGender = first ? (first.known ?? first.readings?.[0]?.name)?.gender : undefined
    const wifeOf = !wife || firstGender === 'f' ? null : firstGender === 'm' ? 'man' : 'unknown'
    return { raw, pieces, titles, gender, genderFrom, hadLineage, bareTitle, wifeOf, relation: null, business: false, comma: false }
  }

  private arabicPart(words: readonly string[]): PartInfo | null {
    const folded = words.map((w) => this.fold(w)).filter((w) => w !== '')
    const head = folded[0]
    if (head === undefined) return null
    const lex = getLexicon()
    if (folded.length > 1 && head === 'ال') {
      const rest = folded.slice(1).join('')
      return this.intern('arabic', lex.spelling.get(rest) ?? rest, true, false)
    }
    let key: string
    if (folded.length > 1 && KUNYA.has(head)) key = `ابو${folded.slice(1).join('')}`
    else {
      key = folded.join('')
      // «ابيطالب», «اباالخيل» typed joined: only when a known name or the article follows; «أباظة» is a family.
      const joined = /^اب[اي](.{3,})$/.exec(key)
      if (joined && joined[1] !== undefined && (lex.byKey.has(joined[1]) || joined[1].startsWith('ال'))) key = `ابو${joined[1]}`
    }
    return this.intern('arabic', lex.spelling.get(key) ?? key, false, false)
  }

  /** Symmetric: compare(p, q) is compare(q, p). */
  compare(p: PartInfo, q: PartInfo): PartMatch {
    if (p === q) return p.initial ? INITIAL : EXACT
    if ((p.nick !== null || q.nick !== null) && isNickname(p, q)) return NICKNAME
    // Cheaper than remembering it: a long list has millions of pairs.
    if (p.script === 'arabic' && q.script === 'arabic' && !p.initial && !q.initial) return compareArabicParts(p, q)
    const lo = p.id < q.id ? p : q
    const hi = p.id < q.id ? q : p
    const pairId = lo.id * 0x4000000 + hi.id
    let m = this.pairs.get(pairId)
    if (!m) {
      m = this.comparePair(p, q)
      this.pairs.set(pairId, m)
    }
    return m
  }

  private comparePair(p: PartInfo, q: PartInfo): PartMatch {
    if (p.initial || q.initial) return compareInitial(p, q)
    if (p.script === 'latin' && q.script === 'latin') return this.compareLatinParts(p, q)
    return p.script === 'latin' ? this.compareAcross(p, q) : this.compareAcross(q, p)
  }

  private compareAcross(l: PartInfo, a: PartInfo): PartMatch {
    const edges = l.edges as LatinEdge[][]
    const cost = a.aal
      ? l.aal
        ? latinArabicCost(edges, l.key, arabicUnits(a.key, false), false)
        : latinArabicCost(edges, l.key, arabicUnits(`ال${a.key}`, false), false)
      : l.aal
        ? 1000
        : a.known && a.known.units.length > 0 && l.readings
          ? (l.readings.find((r) => r.name === a.known)?.cost ?? 1000)
          : (l.readings?.find((r) => r.name === a.known)?.cost ?? (a.known && getLexicon().foreign.has(l.key) ? 1000 : bestCost(edges, l.key, unitsOf(a), a.units !== null && a.known !== null && a.known.units.length > 0)))
    if (cost <= PLAIN_COST) {
      // «Al Saud» may be «آل سعود» or «السعود».
      if ((a.aal && !l.aal) || (l.looseArticle && a.key.startsWith('ال') && !a.family)) return { kind: 'ambiguous', alternatives: [a.aal ? `ال${a.key}` : `آل ${a.key.slice(2)}`] }
      const others = (l.readings ?? []).filter((r) => r.name !== a.known && r.name.key !== a.key && r.cost <= cost + 3 && (a.tier === null || r.name.tier <= a.tier + 1))
      if (others.length > 0) return { kind: 'ambiguous', alternatives: others.slice(0, 4).map((r) => r.name.written) }
      if (cost >= UNUSUAL_COST) return { kind: 'ambiguous', alternatives: [] }
      return a.known && (a.known.units.length > 0 || l.readings?.some((r) => r.name === a.known)) ? TRANSLITERATION : { kind: 'transliteration', unlisted: true }
    }
    if (a.aal || l.aal) return { kind: 'distinct', why: 'letters' }
    // «Serine» for a «سيرين» the lexicon does not hold.
    if (!a.known && (l.readings?.length ?? 0) === 0 && latinHabits(l.key).some((w) => latinArabicCost(latinEdges(w), w, arabicUnits(a.key, false), false) <= PLAIN_COST)) return { kind: 'ambiguous', alternatives: [] }
    // «Menna» for «منة الله».
    const head = headOfAllah(a.key)
    if (head !== null && near(l.readings ?? []).some((r) => r.name.key === head)) return SHORTENED
    // «Sharkawy» for «الشرقاوي», «Elsharkawy» for «شرقاوي».
    const bareArabic = stripArticle(a)
    if (bareArabic !== null && latinArabicCost(edges, l.key, arabicUnits(bareArabic, false), false) <= 5) return ARTICLE
    const bareLatin = stripArticle(l)
    if (bareLatin !== null && bareArabic === null && bestCost(latinEdges(bareLatin), bareLatin, unitsOf(a), a.known !== null) <= 5) return ARTICLE
    if (a.known && (l.readings?.length ?? 0) > 0) return { kind: 'distinct', why: 'both-known' }
    // A spelling no table explains, a little past what one name usually allows: a question, not an answer.
    return cost <= DOUBTFUL_COST && a.key.length >= 4 && l.key.length >= 5 ? CLOSE : { kind: 'distinct', why: 'letters' }
  }

  private compareLatinParts(p: PartInfo, q: PartInfo): PartMatch {
    if (p.key === q.key) return p.aal === q.aal ? EXACT : { kind: 'distinct', why: 'aal' }
    if (p.aal !== q.aal) return { kind: 'distinct', why: 'aal' }
    const a = near(p.readings ?? [])
    const b = near(q.readings ?? [])
    if (a.length > 0 && b.length > 0) {
      const common = a.filter((r) => b.some((s) => s.name === r.name))
      const all = new Set([...a, ...b].map((r) => r.name))
      if (common.length > 0) {
        const best = common.reduce((x, y) => (y.name.tier < x.name.tier ? y : x))
        const others = [...all].filter((n) => n !== best.name && n.tier <= best.name.tier + 1)
        if (others.length === 0 && [...a, ...b].some((r) => r.habit)) return { kind: 'ambiguous', alternatives: [] }
        return others.length === 0 ? VARIANT : { kind: 'ambiguous', alternatives: [...all].map((n) => n.written).sort().slice(0, 4) }
      }
      return { kind: 'distinct', why: 'both-known' }
    }
    const pa = stripArticle(p)
    const qa = stripArticle(q)
    if ((pa !== null && pa === q.key) || (qa !== null && qa === p.key)) return ARTICLE
    if (p.key === `${q.key}a` || q.key === `${p.key}a`) return { kind: 'distinct', why: 'gender-mark' }
    if (p.coarse.some((c) => q.coarse.includes(c)) && latinLatinCost(p.edges as LatinEdge[][], p.key, q.edges as LatinEdge[][], q.key) <= 6) return { kind: 'variant', unlisted: true }
    return isClose(p.key, q.key) && Math.min(p.key.length, q.key.length) >= 5 ? CLOSE : { kind: 'distinct', why: 'letters' }
  }
}

function unitsOf(a: PartInfo): ReadonlyArray<readonly ArabicUnit[]> {
  return (a.units ??= [arabicUnits(a.key, false)])
}

function bestCost(edges: readonly LatinEdge[][], latin: string, readings: ReadonlyArray<readonly ArabicUnit[]>, vocalised: boolean): number {
  let best = Infinity
  for (const units of readings) best = Math.min(best, latinArabicCost(edges, latin, units, vocalised))
  return best
}

const EXACT: PartMatch = { kind: 'exact' }
const VARIANT: PartMatch = { kind: 'variant' }
const TRANSLITERATION: PartMatch = { kind: 'transliteration' }
const ARTICLE: PartMatch = { kind: 'article' }
const INITIAL: PartMatch = { kind: 'initial' }
const CLOSE: PartMatch = { kind: 'close' }
const SHORTENED: PartMatch = { kind: 'shortened' }
const NICKNAME: PartMatch = { kind: 'nickname' }
/** Past PLAIN_COST two spellings are not one name; up to here they are not surely two. */
const DOUBTFUL_COST = 20

/** «منةالله» → «منة», «عبدالله» → «عبد»; null for anything else. */
function headOfAllah(key: string): string | null {
  return key.length >= 6 && key.endsWith('الله') ? key.slice(0, -4) : null
}

function isNickname(p: PartInfo, q: PartInfo): boolean {
  if (p.aal || q.aal || p.initial || q.initial) return false
  const names = (x: PartInfo): string[] => (x.script === 'arabic' ? [x.key] : near(x.readings ?? []).map((r) => r.name.key))
  const covers = (nick: ReadonlySet<string> | null, x: PartInfo): boolean => nick !== null && names(x).some((k) => nick.has(k) || (nick.has(ANY_ABD) && /^عبد(?:ال.{2,})?$/.test(k)))
  if (covers(p.nick, q) || covers(q.nick, p)) return true
  // «ميدو» and «حمادة» can both be محمد.
  return p.nick !== null && q.nick !== null && [...p.nick].some((k) => (q.nick as ReadonlySet<string>).has(k))
}

/**
 * How a first name that is a woman's with «ى» and a man's with «ي» was written: 'a' for «يسرى» and «Yosra», 'y' for
 * «يسري» and «Yousry». null for every other name, where the two endings are one spelling habit.
 */
export function yaaEnding(piece: NamePiece): 'a' | 'y' | null {
  const { part, text } = piece
  const key = part.script === 'arabic' ? part.key : (part.readings?.[0]?.name.key ?? '')
  if (!getLexicon().yaaPairs.has(key)) return null
  if (part.script === 'latin') return /[iy]e?$|ee$/.test(part.key) ? 'y' : 'a'
  const last = text.normalize('NFKC').replace(/[^\p{L}]|\u0640/gu, '').slice(-1)
  return last === 'ى' ? 'a' : 'y'
}

function near(readings: readonly Reading[]): readonly Reading[] {
  const best = readings[0]
  return best ? readings.filter((r) => r.cost <= best.cost + 3) : []
}

function compareInitial(p: PartInfo, q: PartInfo): PartMatch {
  const one = p.initial ? p : q
  const other = p.initial ? q : p
  if (one.script === other.script) return (stripArticle(other) ?? other.key).startsWith(one.key) || other.key.startsWith(one.key) ? INITIAL : { kind: 'distinct', why: 'letters' }
  const latin = one.script === 'latin' ? one : other
  const arabic = one.script === 'latin' ? other : one
  const letter = (stripArticle(arabic) ?? arabic.key)[0] as string
  const fits = (latin.edges?.[0] ?? []).some((e) => (e.letters ? letter in e.letters : 'اعيو'.includes(letter)))
  return fits ? INITIAL : { kind: 'distinct', why: 'letters' }
}

const DISTINCT_GENDER: PartMatch = { kind: 'distinct', why: 'gender-mark' }

function compareArabicParts(p: PartInfo, q: PartInfo): PartMatch {
  if (p.aal !== q.aal) return { kind: 'distinct', why: (p.aal ? stripArticle(q) : stripArticle(p)) === (p.aal ? p.key : q.key) ? 'aal' : 'letters' }
  const [short, long] = p.key.length <= q.key.length ? [p.key, q.key] : [q.key, p.key]
  if (HAMZA_LEFT_OUT.has(long) && long === `${short}ء`) return CLOSE
  // «أمين/أمينة», «نور/نورا», «علاء/علا», «علياء/عليا». Spellings of one name (إسراء/إسرا) already share a key.
  if (long === `${short}ه` || long === `${short}ا` || long === `${short}ء` || long === `${short}اء`) return DISTINCT_GENDER
  if ((long === `${short}الدين` || long === `${short}الله`) && !short.startsWith('ال')) return SHORTENED
  const pa = stripArticle(p)
  const qa = stripArticle(q)
  if ((pa !== null && pa === q.key) || (qa !== null && qa === p.key)) return ARTICLE
  if (p.known && q.known) return { kind: 'distinct', why: 'both-known' }
  return short.length >= 4 && isClose(short, long) ? CLOSE : { kind: 'distinct', why: 'letters' }
}

/** One letter added, dropped or changed, or two neighbours swapped. */
export function isClose(a: string, b: string): boolean {
  const [s, t] = a.length <= b.length ? [a, b] : [b, a]
  if (t.length - s.length > 1) return false
  let i = 0
  while (i < s.length && s[i] === t[i]) i++
  if (s.length === t.length) {
    if (s.slice(i + 1) === t.slice(i + 1)) return true
    return s[i] === t[i + 1] && s[i + 1] === t[i] && s.slice(i + 2) === t.slice(i + 2)
  }
  return s.slice(i) === t.slice(i + 1)
}
