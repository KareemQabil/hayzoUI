/**
 * Products of a caller-supplied catalogue, each tied to the quantity that belongs to it.
 *
 * Exact catalogue names are found first (longest wins), in the forms people write: with «ال», «و», «ب», «ل», in the
 * dual («عبايتين» is two) and the regular plural. A partial or misspelled name next to a quantity goes through the
 * tolerant search of ../search and is never `certain`.
 */
import { createSearchIndex, LENIENT_SEARCH, type SearchIndex } from '../search'
import { foldWord } from '../quantity/fold'
import { APPROX_AFTER, NUMBER_WORDS, OR_WORDS } from '../quantity/lexicon'
import { findingOf, type Quantity, type QuantityFinding } from '../quantity/parse'
import { ratio, rationalToDecimal, toRational } from '../quantity/rational'
import type { Phrase } from '../quantity/scan'
import { isStop, weaker, type Context, type Hit } from './context'
import { BROKEN_PLURALS } from './plurals'
import type { Scope } from './scope'
import { CORRECTION, COUNT_LABEL, FILLER, NEGATION, SIZE_WORDS, WANT } from './lexicon'
import { oneEdit } from './people'
import type { CatalogueEntry, ItemValue } from './types'

interface Form {
  words: string[]
  entry: number
  dual: boolean
}

interface Mention {
  start: number
  end: number
  entry: number
  /** Other entries the same words fit. */
  others: number[]
  match: 'exact' | 'partial' | 'misspelled'
  dual: boolean
}

const squeeze = (w: string): string => w.replace(/(.)\1+/gu, '$1')

/** «عباية» → «عبايتين», «عبايات»; «برجر» → «برجرين»; «كشكول» → «كشكولا». */
function inflections(word: string): Array<{ text: string; dual: boolean }> {
  const out = [{ text: word, dual: false }, ...(BROKEN_PLURALS.get(word) ?? []).map((text) => ({ text, dual: false }))]
  if (!/^[\u0621-\u064a]+$/.test(word) || word.length < 3) return out
  const stem = /[هاي]$/.test(word) ? word.slice(0, -1) : word
  if (word.endsWith('ه')) out.push({ text: `${stem}تين`, dual: true }, { text: `${stem}تان`, dual: true }, { text: `${stem}ات`, dual: false })
  else if (word.endsWith('ا')) out.push({ text: `${stem}تين`, dual: true }, { text: `${word}تين`, dual: true }, { text: `${stem}ات`, dual: false }, { text: `${word}ت`, dual: false }, { text: `${stem}ه`, dual: false })
  else if (word.endsWith('ين')) return out
  else out.push({ text: `${word}ين`, dual: true }, { text: `${word}ان`, dual: true }, { text: `${word}ات`, dual: false }, { text: `${word}ا`, dual: false })
  return out
}

export class Catalogue<T extends string | CatalogueEntry> {
  readonly names: string[] = []
  private readonly heads = new Map<string, Form[]>()
  private readonly squeezed = new Map<string, Form[]>()
  private readonly index: SearchIndex<{ text: string; entry: number }>
  private readonly singles: Array<{ key: string; entry: number }> = []

  constructor(readonly entries: readonly T[]) {
    const searchable: Array<{ text: string; entry: number }> = []
    entries.forEach((item, entry) => {
      const { name, aliases = [] } = typeof item === 'string' ? { name: item } : (item as CatalogueEntry)
      this.names.push(name)
      for (const written of [name, ...aliases]) {
        // Cut like the text is: «A54» is a word and a number.
        const words = foldWord(written).match(/\d+(?:[.,]\d+)*|[^\s\d-]+/g) ?? []
        const head = words[0]
        if (head === undefined) continue
        searchable.push({ text: written, entry })
        for (const { text, dual } of inflections(head)) {
          this.put(this.heads, text, { words, entry, dual })
          this.put(this.squeezed, squeeze(text), { words, entry, dual })
        }
        if (words.length === 1 && head.length >= 4) this.singles.push({ key: head, entry })
      }
    })
    this.index = createSearchIndex(searchable, (s) => s.text, { search: { ...LENIENT_SEARCH, taaMarbuta: true, alefMaqsura: true }, digits: false })
  }

  private put(map: Map<string, Form[]>, key: string, form: Form): void {
    const list = map.get(key) ?? []
    list.push(form)
    list.sort((a, b) => b.words.length - a.words.length || Number(a.dual) - Number(b.dual))
    map.set(key, list)
  }

  private lookup(ctx: Context, i: number, map: Map<string, Form[]>, norm: (w: string) => string): Mention | null {
    const w = ctx.word(i)
    if (w === '') return null
    for (const key of variants(w)) {
      for (const form of map.get(norm(key)) ?? []) {
        let k = i
        const fits = form.words.every((word, n) => {
          if (n === 0) return true
          k++
          if (ctx.free(k)?.text === '-') k++
          const said = ctx.word(k)
          if (/^\d/.test(word)) return ctx.free(k)?.text === word
          return variants(said).some((v) => norm(v) === norm(word)) || said === `${word}تين`
        })
        if (fits) return { start: i, end: k + 1, entry: form.entry, others: [], match: norm === squeeze ? 'misspelled' : 'exact', dual: form.dual }
      }
    }
    return null
  }

  /** Whether the word itself, «و» included, opens a name («وافل»). */
  startsAName(word: string): boolean {
    return this.heads.has(word)
  }

  /** A whole catalogue name at token i. */
  exact(ctx: Context, i: number): Mention | null {
    return this.lookup(ctx, i, this.heads, (w) => w)
  }

  /** A partial or misspelled name at token i. Only asked next to a quantity or a word for wanting. */
  tolerant(ctx: Context, i: number): Mention | null {
    const w = ctx.word(i)
    if (w.length < 3 || isStop(w) || NUMBER_WORDS.has(w) || ctx.units.has(w) || FILLER.has(w)) return null
    const loose = this.lookup(ctx, i, this.squeezed, squeeze)
    if (loose) return loose
    // «جبنه بيضه»: the first word is exact, a later one is a letter off.
    for (const key of variants(w)) {
      const near = (this.heads.get(key) ?? []).filter((f) => f.words.length > 1 && f.words.slice(1).every((word, n) => word === ctx.word(i + n + 1) || (word.length >= 4 && oneEdit(ctx.word(i + n + 1), word))))
      const entries = [...new Set(near.map((f) => f.entry))]
      if (near[0]) return { start: i, end: i + near[0].words.length, entry: near[0].entry, others: entries.slice(1), match: 'misspelled', dual: near[0].dual }
    }
    const bare = variants(w).at(-1) as string
    for (const query of [`${bare} ${ctx.word(i + 1)}`, bare]) {
      if (query.endsWith(' ')) continue
      const entries = [...new Set(this.index.search(query, { ranges: false, limit: 12 }).filter((h) => h.kind !== 'substring').map((h) => h.item.entry))]
      if (entries.length > 0) return { start: i, end: i + (query === bare ? 1 : 2), entry: entries[0] as number, others: entries.slice(1), match: 'partial', dual: false }
    }
    const close = [...new Set(this.singles.filter((s) => oneEdit(bare, s.key)).map((s) => s.entry))]
    return bare.length >= 4 && close.length > 0 ? { start: i, end: i + 1, entry: close[0] as number, others: close.slice(1), match: 'misspelled', dual: false } : null
  }
}

/** The word as written, then without «و ب ل ف ك», then without «ال». Longest first. */
function variants(w: string): string[] {
  const out = [w]
  const push = (v: string): void => {
    if (v.length >= 3 && !out.includes(v)) out.push(v)
  }
  const strip = (v: string): void => {
    if (v.length > 4 && v.startsWith('ال')) push(v.slice(2))
    if (v.length > 4 && v.startsWith('لل')) push(v.slice(2))
  }
  strip(w)
  if (w.length > 3 && /^[وبلفك]/.test(w)) {
    push(w.slice(1))
    strip(w.slice(1))
  }
  return out
}

type Conf = Hit<never>['conf']
type Why = Hit<never>['reason']

export interface ItemHit<T> {
  value: ItemValue<T>
  /** Whole evidence: the item and the quantity tied to it. */
  a: number
  b: number
  conf: Conf
  reason: Why
  alts: Array<{ value: ItemValue<T>; a: number; b: number; reason: Why }>
  conflicts: Array<{ value: ItemValue<T>; a: number; b: number; reason: Why }>
  quantitySpan: [number, number] | null
  itemSpan: [number, number]
}

interface Q {
  kind: 'q'
  phrase: Phrase
  start: number
  end: number
  /** Written after «عدد» or «الكمية»: how many, and nothing else. */
  counted: boolean
}
interface M {
  kind: 'm'
  mention: Mention
  start: number
  end: number
}
type Element = Q | M

/** «شيلوا البرجر», «بلاش البيتزا»: taken out of the order. */
const TAKE_OUT = /^[وف]?(?:شيل|شيلو|شيلوا|شيلي|الغي|الغو|الغوا|احذف|احذفوا|كنسل|كنسلوا|امسح|امسحوا|بلاش|استغني|استغنوا)$/
/** A number after one of these describes something: a year, a measure, a price, a budget, a rating, a code, a duration. */
const DESCRIBES = /^[وب]?(?:ال)?(?:سنه|عام|اصدار|نسخه|مقاس|حجم|طول|عرض|ارتفاع|وزن|عمر|سن|ميزاني[هت]|تقييم|كود|رام|رامات|مساحه|سعه|ذاكره|ضمان|بطاريه|شاشه|خصم|ساعه|خلال|سعر|قوه|سرعه|قطر|عمق)(?:ي|ه|ها|ك|كم|نا|تي|ته|تها|تنا)?$|^(?:بعد|عنده|عندها|ب|موديل|موديله|اخري|اخرنا|حدودي|بحوالي|اقصي|ادني)$/
/** «٣ غرف», «١٢ سنة», «٣٠ دقيقة»: what the number counts, when it is not the item. */
const COUNTS_ELSE = /^(?:سنه|سنين|سنوات|عام|شهر|شهور|اشهر|يوم|ايام|اسبوع|اسابيع|دقيقه|دقايق|دقيقة|ساعه|ساعات|ثانيه|ثواني|جيجا|جيجابايت|ميجا|تيرا|gb|tb|بوصه|انش|واط|وات|فولت|امبير|حصان|درجه|نجوم|نجمه|اشخاص|شخص|افراد|فرد|نفر|انفار|ضيوف|اطفال|غرف|غرفه|اوض|اوضه|ادوار|حمامات)$/
const VOLUME_OR_MASS = new Set(['l', 'ml', 'kg', 'g', 'ton'])

export function readItems<T extends string | CatalogueEntry>(ctx: Context, catalogue: Catalogue<T>, phrases: readonly Phrase[], scope: Scope): ItemHit<T>[] {
  const tokens = ctx.tokens
  const quantities: Q[] = []
  const refused = new Set<number>()
  for (const p of phrases) {
    const single = p.end === p.start + 1 ? ctx.word(p.start) : ''
    // «مية» is a hundred and also water: with nothing counted after it, it is left to the catalogue.
    if (single === 'ميه' && catalogue.exact(ctx, p.start)) continue
    const before = ctx.closeBefore(p.start, 1)[0] ?? ''
    // «من كل واحد», «لكل واحد»
    if (/^[وف]?ل?كل$/.test(before)) continue
    if (SIZE_WORDS.has(before) || (p.digits && /^\d{7,}$/.test(tokens[p.start]?.text ?? ''))) continue
    // «مش ٣ كيلو رز»: neither the quantity nor what follows it is ordered.
    if (isNegation(before)) {
      refused.add(p.end)
      for (let i = p.start; i < p.end; i++) ctx.taken[i] = 1
      continue
    }
    if (!COUNT_LABEL.has(before) && describes(ctx, p, (i) => catalogue.exact(ctx, i) !== null)) {
      if (p.body.kind === 'exact' || p.digits) ctx.reject('items', 'not-a-quantity', (tokens[p.start] as { a: number }).a, (tokens[p.end - 1] as { b: number }).b)
      continue
    }
    quantities.push({ kind: 'q', phrase: p, start: p.start, end: p.end, counted: COUNT_LABEL.has(before) || COUNT_LABEL.has(ctx.word(p.start)) })
  }
  const covered = new Uint8Array(tokens.length)
  for (const q of quantities) for (let i = q.start; i < q.end; i++) covered[i] = 1

  const mentions: M[] = []
  const negated = new Set<number>()
  const excluded: Array<{ entry: number; at: number; whole: boolean }> = []
  const wants = (i: number): boolean => WANT.has((ctx.before(i, 1)[0] ?? '').replace(/^و/, ''))
  /** «البيتزا لا», «البيتزا الغوها», «البيتزا مش عايزها». */
  const dropped = (end: number): boolean => {
    const [one, two, three] = [ctx.word(end), ctx.word(end + 1), ctx.word(end + 2)]
    const k = one === 'خلاص' ? 1 : 0
    const [x, y, z] = k ? [two, three, ctx.word(end + 3)] : [one, two, three]
    return (x === 'لا' && y === '') || (/^[وف]?(?:شيل|الغ|احذف|كنسل)و?ه[ام]?$/.test(x)) || (/^(?:مش|مو|ما|مابي)$/.test(x) && /^(?:عا[يو]ز|ابغ|ابي|نبي|نبغ|محتاج)\p{L}*ه[ام]?$/u.test(y) && z === '')
  }
  const starts = new Map(quantities.map((q) => [q.start, q]))
  const ends = new Map(quantities.map((q) => [q.end, q]))
  for (let i = 0; i < tokens.length; i++) {
    if (covered[i] || ctx.taken[i]) continue
    const linked = ends.has(i) || (ends.has(i - 1) && ctx.word(i - 1) === 'من') || wants(i) || (starts.has(i + 1) && !catalogue.exact(ctx, (starts.get(i + 1) as Q).end))
    const m = catalogue.exact(ctx, i) ?? (linked ? catalogue.tolerant(ctx, i) : null)
    if (!m) {
      if (ends.has(i) && ctx.word(i) !== '' && !isStop(ctx.word(i)) && !FILLER.has(ctx.word(i))) {
        const q = ends.get(i) as Q
        if (q.phrase.body.kind === 'exact' && q.phrase.body.amount.unit) ctx.reject('items', 'not-in-catalogue', (tokens[q.start] as { a: number }).a, (tokens[i] as { b: number }).b)
      }
      continue
    }
    const near = ctx.before(i, 2)
    const no = refused.has(i) || isNegation(near[0]) || TAKE_OUT.test(near[0] ?? '') || dropped(m.end) || (isNegation(near[1]) && (WANT.has(near[0] ?? '') || near[0] === 'اي' || near[0] === 'فيها'))
    if (no) {
      negated.add(i)
      // «… بس من غير بيتزا», «خلاص شيلوا البرجر»: a clause of its own takes back what was listed. «برجر من غير جبنة» describes the burger.
      const after = !isNegation(near[0]) && !TAKE_OUT.test(near[0] ?? '') && dropped(m.end)
      const cue = i - 1 - (ctx.word(i - 1) !== near[0] ? 1 : 0)
      const opens = ctx.word(cue - 1) === 'من' ? cue - 1 : WANT.has(near[0] ?? '') || near[0] === 'اي' ? cue - 1 : cue
      const prior = tokens[opens - 1]
      excluded.push({ entry: m.entry, at: m.start, whole: after || !prior || prior.kind !== 'word' || /^(?:بس|لكن|خلاص|لا|و|معلش|طيب)$/.test(prior.text) || /^و/.test(tokens[opens]?.text ?? '') })
      ctx.reject('items', 'negated', (tokens[m.start] as { a: number }).a, (tokens[m.end - 1] as { b: number }).b)
    } else mentions.push({ kind: 'm', mention: m, start: m.start, end: m.end })
    i = m.end - 1
  }
  if (mentions.length === 0) return []
  // «ايفون 13» in the catalogue: that 13 is part of the name.
  for (const m of mentions) for (let k = quantities.length - 1; k >= 0; k--) if ((quantities[k] as Q).start < m.end && (quantities[k] as Q).end > m.start) quantities.splice(k, 1)

  const all: Element[] = [...quantities, ...mentions].sort((x, y) => x.start - y.start)
  const corrected = tokens.map((t, i) => (t.kind === 'word' && CORRECTION.has(t.text) && !negated.has(i + 1) ? i : -1)).filter((i) => i >= 0)
  const renewed = tokens.map((t, i) => (t.kind === 'word' && (/^و?(?:خلوه|خلوها|خلوهم)$/.test(t.text) || (/^و?(?:الحين|الان|دلوقتي|هالمره)$/.test(t.text) && scope.after(i, 'previous'))) ? i : -1)).filter((i) => i >= 0)
  const wordsBetween = (from: number, to: number): number => {
    let n = 0
    for (let i = from; i < to; i++) if (tokens[i]?.kind === 'word' && !FILLER.has(tokens[i]?.text ?? '')) n++
    return n
  }
  /** A line, a comma, or «و» in front of the next element. */
  const separated = (left: Element, right: Element): boolean => {
    for (let i = left.end; i < right.start; i++) {
      const t = tokens[i] as { kind: string; text: string }
      if (t.kind === 'nl' || (t.kind === 'punct' && /^[,;+.!?|•\u0000]$|\p{Extended_Pictographic}/u.test(t.text)) || (t.kind === 'word' && (t.text === 'و' || t.text === 'and' || t.text === 'كمان'))) return true
      if (ctx.taken[i] && t.kind !== 'punct') return true
    }
    const t = tokens[right.start] as { text: string }
    return right.kind === 'm' && t.text.startsWith('و') && !catalogue.startsAName(t.text)
  }
  const groups: Element[][] = []
  for (const e of all) {
    const group = groups[groups.length - 1]
    const last = group?.[group.length - 1]
    if (group && last && !separated(last, e)) group.push(e)
    else groups.push([e])
  }

  interface Bound {
    m: M
    q: Q | null
    conf: Conf
    reason: Why
    /** A second number that could be the quantity as well. */
    other?: Q | null
  }
  const bound: Bound[] = []
  const loose: Q[] = []
  for (const group of groups) {
    const ms = group.filter((e): e is M => e.kind === 'm')
    const qs = group.filter((e): e is Q => e.kind === 'q')
    if (ms.length === 0) {
      loose.push(...qs)
      continue
    }
    const first = group[0] as Element
    const last = group[group.length - 1] as Element
    const alternating = group.every((e, i) => i === 0 || e.kind !== (group[i - 1] as Element).kind)
    const quantityFirst = first.kind === 'q'
    const paired = alternating && first.kind !== last.kind
    const used = new Set<Q>()
    ms.forEach((m) => {
      const i = group.indexOf(m)
      const left = group[i - 1]
      const right = group[i + 1]
      const free = (e: Element | undefined): Q | null => (e?.kind === 'q' && !used.has(e) ? e : null)
      const l = free(left)
      let r = free(right)
      if (m.mention.dual && !(l && wordsBetween(l.end, m.start) === 0)) {
        bound.push({ m, q: null, conf: 'certain', reason: 'item-and-quantity' })
        return
      }
      const take = quantityFirst || (l && !r) ? l : r
      if (!take) {
        bound.push({ m, q: null, conf: 'likely', reason: 'item-no-quantity' })
        return
      }
      let q = take
      // «ايفون 13 عدد 2», «٣٠٥ تيشيرت عدد ٢»: the number after «عدد» counts, the other one is a model or a size.
      let said: Q | null = null
      for (let n = i + 1; n < group.length && group[n]?.kind === 'q'; n++) if ((group[n] as Q).counted && !used.has(group[n] as Q) && !(take === l && group[n + 1]?.kind === 'm')) said ??= group[n] as Q
      const outvoted = said !== null && said !== q && !q.counted
      if (said && outvoted) q = said
      const gap = q === l ? wordsBetween(q.end, m.start) : wordsBetween(m.end, q.start)
      const unit = q.phrase.body.kind === 'exact' ? q.phrase.body.amount.unit : null
      if (q === l && gap > 0 && !unit) {
        // «٤ أفراد فراخ»: the number counts another noun.
        bound.push({ m, q: null, conf: 'likely', reason: 'item-no-quantity' })
        return
      }
      let conf: Conf = 'certain'
      let reason: Why = 'item-and-quantity'
      let other: Q | null = null
      const limit = (why: Why, to: Conf = 'likely'): void => {
        if (conf === 'certain' || to === 'unsure') {
          conf = to
          reason = why
        }
      }
      if (gap > 0) limit('loose-link')
      if (outvoted) {
        // «٢ كيلو رز عدد ٣», «٢ تيشيرت عدد ٣»: two amounts that both could be the quantity.
        const measured = take.phrase.body.kind === 'exact' && take.phrase.body.amount.unit !== null
        if (measured || take === l) {
          limit('size-or-quantity')
          other = take
        }
      } else if (!paired && group.length > 2) limit('loose-link')
      // «تنظيف ٣ مكيفات», «برجر ٢ بيتزا»: the number stands between two things and touches both.
      if (group.length === 3 && ms.length === 2 && left === undefined && right?.kind === 'q' && right.end === (group[2] as Element).start && gap === 0) limit('loose-link', 'unsure')
      if (paired && !quantityFirst && ms.length > 1) limit('loose-link')
      if (q === r) {
        const next = group[i + 2]
        // «بيبسي ٢ لتر ٣ حبات»: a size, then how many.
        const count = next?.kind === 'q' && ms.length === 1 && next.phrase.body.kind === 'exact' && !VOLUME_OR_MASS.has(next.phrase.body.amount.unit?.id ?? '') ? next : null
        // «بيتزا ٣٠ سم», «بيتزا ٨ قطع»
        // «كابل ٢ متر», «ستارة ٣ متر»: how long each one is, or how much of it.
        if (unit?.dimension === 'length') limit('size-or-quantity', 'unsure')
        if (unit?.id === 'piece') limit('size-or-quantity')
        if (unit && VOLUME_OR_MASS.has(unit.id) && count) {
          r = count
          q = count
          limit('size-or-quantity')
          // «مكيف ٢ طن»: what it cools, or how much of it.
        } else if (unit?.id === 'l' || unit?.id === 'ml' || unit?.id === 'ton') limit('size-or-quantity')
        // «تيشيرت ٢ أسود», «رز ٤ أفراد»: something else is right after the number.
        else if (!unit && wordAfter(ctx, q.end)) limit('loose-link')
        // «جزمة ٤٢» is a shoe size, not forty-two pairs.
        const n = q.phrase.body.kind === 'exact' ? q.phrase.body.amount.v : null
        // «شنطة لبنتي في الجامعة ٣٠»: a large number that does not touch the item.
        if (gap > 0 && !unit && n && !q.counted && n.n >= 10n * n.d) limit('loose-link', 'unsure')
        if (!unit && n && !q.counted && n.n >= 10n * n.d && q.start === m.end) limit('size-or-quantity', n.n >= 20n * n.d ? 'unsure' : 'likely')
      }
      if (unit && q.phrase.body.kind === 'exact' && q.phrase.body.amount.implied && q !== l) limit('loose-link')
      used.add(q)
      bound.push({ m, q, conf, reason, other })
    })
    for (const q of qs) if (!used.has(q)) loose.push(q)
  }

  // «ستة، خلها ستة كيلو»: a quantity after a correction, with no item of its own, replaces the last one.
  const pos = (i: number): { a: number; b: number } => tokens[i] as { a: number; b: number }
  const valueOf = (b: Bound, q: Q | null, entry: number): ItemValue<T> => {
    const base = { item: catalogue.entries[entry] as T, name: catalogue.names[entry] as string }
    if (b.m.mention.dual && !q) {
      const two = toRational(ratio(2n))
      return { ...base, quantity: { value: two, decimal: rationalToDecimal(two), unit: null, implied: false }, quantityStatus: 'stated', reading: null }
    }
    if (!q) return { ...base, quantity: null, quantityStatus: 'missing', reading: null }
    const f: QuantityFinding = findingOf(q.phrase)
    if (f.quantity) return { ...base, quantity: f.quantity as Quantity, quantityStatus: 'stated', reading: null }
    // «1,5 كيلو»: only one reading of the comma is a number, so it is offered as the value, for review.
    const only = f.candidates.length === 1 && f.candidates[0]?.kind === 'exact' && f.ambiguity?.code === 'comma' ? f.candidates[0].quantity : null
    if (only) return { ...base, quantity: only, quantityStatus: 'stated', reading: f }
    return { ...base, quantity: null, quantityStatus: f.status === 'valid' ? 'stated' : f.status, reading: f }
  }
  const hits: ItemHit<T>[] = bound.map((b) => {
    const { mention } = b.m
    const value = valueOf(b, b.q, mention.entry)
    let { conf, reason } = b
    const cap = (to: Conf, why: Why): void => {
      if (conf === 'certain' || to === 'unsure') {
        conf = to
        reason = why
      }
    }
    if (mention.match === 'partial') cap(mention.others.length > 0 ? 'unsure' : 'likely', 'partial-name')
    // «ايفون ١٥» with «ايفون 13» in the list: another model, and not fifteen of it.
    if (mention.match === 'partial' && b.q && b.q.start === b.m.end && /\d/.test(foldWord(catalogue.names[mention.entry] ?? ''))) cap('unsure', 'size-or-quantity')
    if (mention.match === 'misspelled') cap(mention.others.length > 0 ? 'unsure' : 'likely', 'misspelled')
    if (b.q && value.quantity === null) cap('unsure', value.quantityStatus === 'approximate' ? 'estimate' : 'ambiguous-number')
    else if (value.reading) cap('likely', 'separator-read')
    if (OR_WORDS.has(ctx.word(Math.min(b.m.start, b.q?.start ?? b.m.start) - 1)) || OR_WORDS.has(ctx.word(Math.max(b.m.end, b.q?.end ?? b.m.end)))) cap('unsure', 'several-values')
    // «1.000 كيلو» is one kilo or a thousand.
    if (b.q && b.q.phrase.digits && /^\d{1,3}\.\d{3}$/.test(tokens[b.q.start]?.text ?? '')) cap('likely', 'separator-read')
    // «نص كيلو قهوة تقريبا»
    if (b.q && APPROX_AFTER.has(ctx.word(b.m.end))) cap('likely', 'estimate')
    if (corrected.length > 0 && b.q) cap('likely', 'corrected')
    const from = Math.min(b.m.start, b.q?.start ?? b.m.start)
    const to = Math.max(b.m.end, b.q?.end ?? b.m.end)
    const trust = ctx.trust(pos(from).a, pos(to - 1).b)
    if (trust.reason) cap(trust.conf, trust.reason)
    return {
      value, conf, reason, a: pos(from).a, b: pos(to - 1).b,
      alts: mention.others.map((o) => ({ value: valueOf(b, b.q, o), a: pos(from).a, b: pos(to - 1).b, reason: 'partial-name' as const })),
      conflicts: b.other ? [{ value: valueOf(b, b.other, mention.entry), a: pos(b.other.start).a, b: pos(b.other.end - 1).b, reason: 'size-or-quantity' as const }] : [],
      quantitySpan: b.q ? [pos(b.q.start).a, pos(b.q.end - 1).b] : null,
      itemSpan: [pos(b.m.start).a, pos(b.m.end - 1).b],
    }
  })

  // «رز وسكر وشاي كله كيلو كيلو», «كيلو من كل نوع»: one quantity for each of them.
  const paragraph = new Int32Array(tokens.length + 1)
  const row = new Int32Array(tokens.length + 1)
  for (let i = 1; i <= tokens.length; i++) {
    const ends = tokens[i - 1]?.kind === 'nl'
    row[i] = (row[i - 1] as number) + (ends ? 1 : 0)
    paragraph[i] = (paragraph[i - 1] as number) + (ends && tokens[i - 2]?.kind === 'nl' ? 1 : 0)
  }
  const sameRow = (h: ItemHit<T>, i: number): boolean => row[ctx.tokenAt(h.b - 1)] === row[i]
  const byStart = new Map(quantities.map((q) => [q.start, q]))
  for (const q of quantities) {
    if (q.phrase.body.kind !== 'exact' || hits.length === 0) continue
    const next = byStart.get(q.end)
    const twice = next?.phrase.body.kind === 'exact' && ctx.text.slice(pos(q.start).a, pos(q.end - 1).b) === ctx.text.slice(pos(next.start).a, pos(next.end - 1).b)
    const each = /^(?:كله|كلهم|كلها|الكل|كلو)$/.test(ctx.before(q.start, 1)[0] ?? '') || /^(?:من )?(?:كل|لكل)(?: |$)/.test(ctx.after(q.end, 3).join(' '))
    if (!twice && !(each && !/^كل كيلو/.test(ctx.after(q.end, 2).join(' ')))) continue
    let nearest: ItemHit<T> | null = null
    const far = (h: ItemHit<T>): number => Math.max(h.itemSpan[0] - pos(q.start).a, pos(q.start).a - h.itemSpan[1])
    for (const h of hits) {
      const own = h.quantitySpan && h.quantitySpan[0] !== pos(q.start).a && h.quantitySpan[0] !== (next ? pos(next.start).a : -1)
      if (own || h.value.quantityStatus !== 'missing' && !h.quantitySpan || paragraph[ctx.tokenAt(h.b - 1)] !== paragraph[q.start]) continue
      h.value = { ...h.value, quantity: findingOf(q.phrase).quantity as Quantity, quantityStatus: 'stated', reading: null }
      h.quantitySpan = [pos(q.start).a, pos((twice && next ? next.end : q.end) - 1).b]
      if (h.conf !== 'unsure') h.conf = 'likely'
      h.reason = 'distributed'
      if (!nearest || far(h) < far(nearest)) nearest = h
    }
    // The words of the quantity belong to the evidence of the item beside them.
    if (nearest?.quantitySpan) {
      nearest.a = Math.min(nearest.a, nearest.quantitySpan[0])
      nearest.b = Math.max(nearest.b, nearest.quantitySpan[1])
    }
  }

  for (const q of loose) {
    // «اتنين برجر لحمة وواحد فراخ»: a second kind of the same thing, which the catalogue does not tell apart.
    if (!q.counted && q.phrase.body.kind === 'exact' && !q.phrase.body.amount.unit) {
      const of = ctx.word(q.end)
      const target = hits.filter((h) => h.b <= pos(q.start).a && sameRow(h, q.start)).pop()
      if (target?.quantitySpan && of !== '' && !isStop(of) && !FILLER.has(of) && !NUMBER_WORDS.has(of) && !CORRECTION.has(of)) {
        ctx.reject('items', 'not-in-catalogue', pos(q.start).a, pos(q.end).b)
        target.conflicts.push({ value: { ...target.value, quantity: findingOf(q.phrase).quantity as Quantity }, a: pos(q.start).a, b: pos(q.end - 1).b, reason: 'several-values' })
        target.conf = 'unsure'
        target.reason = 'several-values'
      }
    }
    // «جبنة ب١٠٠ جنيه عدد ٢», «تيشيرت\nالعدد: ٢»: the count stands apart from its item.
    if (q.counted && q.phrase.body.kind === 'exact') {
      const target = hits.filter((h) => h.b <= pos(q.start).a && ctx.text.slice(h.b, pos(q.start).a).split('\n').length <= 2).pop()
      const known = target?.value.quantity ?? null
      if (target && !target.value.reading && (known === null || known.unit === null)) {
        if (known !== null) target.conflicts.push({ value: target.value, a: target.a, b: target.b, reason: 'size-or-quantity' })
        const open = hits.some((h) => h !== target && h.b <= pos(q.start).a && h.value.quantityStatus === 'missing')
        target.value = { ...target.value, quantity: findingOf(q.phrase).quantity as Quantity, quantityStatus: 'stated' }
        target.quantitySpan = [pos(q.start).a, pos(q.end - 1).b]
        target.conf = open ? 'unsure' : 'likely'
        target.reason = 'loose-link'
        continue
      }
    }
    // «كيلو رز وكيلو كمان»: a second quantity that names nothing may belong to the item before it.
    if (q.phrase.body.kind === 'exact' && q.phrase.body.amount.unit) {
      const last = hits.filter((h) => h.b <= pos(q.start).a && !ctx.text.slice(h.b, pos(q.start).a).includes('\n')).pop()
      if (last?.conf === 'certain') {
        last.conf = 'likely'
        last.reason = 'loose-link'
      }
    }
    // «خمسة، عشرين كيلو رز»: a bare number right before may be part of it, or another try at it.
    const after = hits.find((h) => h.quantitySpan && h.quantitySpan[0] >= pos(q.end - 1).b && /^[\s,،.]{1,3}$/.test(ctx.text.slice(pos(q.end - 1).b, h.quantitySpan[0])) && !ctx.text.slice(pos(q.end - 1).b, h.quantitySpan[0]).includes('\n'))
    if (after?.conf === 'certain') {
      after.conf = 'likely'
      after.reason = 'loose-link'
    }
    // «كانت ٥ برجر خلوها ٣», «طلبي السابق ٣ كرسي وابي هالمرة ٥»
    const cue = [...corrected, ...renewed].filter((i) => i < q.start && q.start - i <= 3).sort((x, y) => x - y).pop()
    // «٥ كيلو رز بدل ٣ كيلو»: the later figure is the old one.
    if (cue === undefined || tokens[cue]?.text === 'بدل' || q.phrase.body.kind !== 'exact') continue
    const target = hits.filter((h) => h.b <= pos(cue).a).pop()
    if (!target || target.value.quantity === null && target.value.quantityStatus === 'missing') continue
    const f = findingOf(q.phrase)
    const old = { value: target.value, a: target.a, b: target.b, reason: 'corrected' as const }
    const quantity = f.quantity as Quantity
    target.value = { ...target.value, quantity: quantity.unit === null && old.value.quantity ? { ...quantity, unit: old.value.quantity.unit } : quantity, quantityStatus: 'stated', reading: null }
    target.quantitySpan = [pos(q.start).a, pos(q.end - 1).b]
    target.conflicts.push(old)
    target.conf = 'likely'
    target.reason = 'corrected'
  }

  // The stance of the clause and of the block, and what a later clause takes back.
  const named = new Uint8Array(tokens.length)
  for (const m of mentions) named.fill(1, m.start, m.end)
  const listed = (i: number): boolean => ctx.taken[i] !== 0 || covered[i] === 1 || negated.has(i) || named[i] === 1
  const yields = new Set<ItemHit<T>>()
  for (const h of [...hits]) {
    // «مش عايز ٣ بيتزا ولا ٢ برجر»
    if (scope.in(ctx.tokenAt(h.itemSpan[0]), 'negated')) {
      hits.splice(hits.indexOf(h), 1)
      ctx.reject('items', 'negated', h.a, h.b)
      continue
    }
    const from = ctx.tokenAt(Math.min(h.a, h.itemSpan[0]))
    const to = ctx.tokenAt(Math.max(h.b, h.itemSpan[1]))
    const s = scope.over(from, to, true)
    if (s.reason && weaker(h.conf, s.max) !== h.conf) {
      h.conf = weaker(h.conf, s.max)
      h.reason = s.reason
    }
    if (s.yields) yields.add(h)
    if (h.conf === 'certain' && !scope.listed(from, to, listed)) {
      h.conf = 'likely'
      h.reason = 'stance-unknown'
    }
  }
  for (const x of excluded) {
    for (const h of [...hits]) {
      if (h.value.name !== catalogue.names[x.entry] || h.b > pos(x.at).a) continue
      if (x.whole) hits.splice(hits.indexOf(h), 1)
      else {
        h.conf = 'unsure'
        h.reason = 'corrected'
      }
    }
  }

  // «شيلوا آخر واحد», «الغي التاني»: something listed is taken back, and which one is not said.
  for (let i = 0; i < tokens.length; i++) {
    if (!TAKE_OUT.test(ctx.word(i)) || scope.in(i, 'conditional') || negated.has(i + 1) || negated.has(i + 2) || ctx.word(i) === 'بلاش' && ctx.word(i + 1) !== '') continue
    for (const h of hits) if (h.b <= pos(i).a && h.conf === 'certain') [h.conf, h.reason] = ['likely', 'corrected']
  }

  // The same product twice: a correction keeps the later quantity, anything else is left open.
  const out: ItemHit<T>[] = []
  for (const h of hits) {
    const seen = out.find((o) => o.value.name === h.value.name && o.alts.length === 0 && h.alts.length === 0)
    if (!seen) {
      out.push(h)
      continue
    }
    // «الطلب السابق كان ٤ برجر والحين نبي ٦»: the one that is ordered counts, and the other is shown.
    if (yields.has(seen) !== yields.has(h) && (h.value.quantityStatus !== 'missing' || yields.has(seen))) {
      const [keep, drop] = yields.has(seen) ? [h, seen] : [seen, h]
      keep.conflicts.push({ value: drop.value, a: drop.a, b: drop.b, reason: drop.reason }, ...drop.conflicts)
      if (keep.conf === 'certain') {
        keep.conf = 'likely'
        keep.reason = 'several-values'
      }
      out[out.indexOf(seen)] = keep
      continue
    }
    if (h.value.quantityStatus === 'missing') continue
    if (seen.value.quantityStatus === 'missing') {
      out[out.indexOf(seen)] = h
      continue
    }
    const fixed = corrected.some((i) => pos(i).a > seen.b && pos(i).a < h.a)
    if (fixed) {
      h.conflicts.push({ value: seen.value, a: seen.a, b: seen.b, reason: 'corrected' }, ...seen.conflicts)
      h.conf = 'likely'
      h.reason = 'corrected'
      out[out.indexOf(seen)] = h
      continue
    }
    // Two mentions may be added together or be the same order said twice: nothing is chosen.
    seen.conflicts.push({ value: seen.value, a: seen.a, b: seen.b, reason: 'repeated' }, { value: h.value, a: h.a, b: h.b, reason: 'repeated' })
    seen.value = { ...seen.value, quantity: null, quantityStatus: 'ambiguous', reading: null }
    seen.conf = 'unsure'
    seen.reason = 'repeated'
  }
  return out
}

const isNegation = (w: string | undefined): boolean => w !== undefined && NEGATION.has(w)
function wordAfter(ctx: Context, i: number): boolean {
  const w = ctx.word(i)
  return w !== '' && !isStop(w) && w !== 'و' && !w.startsWith('و')
}

/** Whether the number says something other than how many: its neighbours name what it measures, or it reads as a year. */
function describes(ctx: Context, p: Phrase, isItem: (i: number) => boolean): boolean {
  if (isItem(p.end)) return false
  const { tokens } = ctx
  const digits = p.end === p.start + 1 ? (tokens[p.start]?.text ?? '') : ''
  if (/^(?:19[5-9]\d|20[0-4]\d)$/.test(digits)) return true
  const next = ctx.word(p.end)
  if (COUNTS_ELSE.test(next) || /^[%٪]$/.test(tokens[p.end]?.text ?? '')) return true
  // «٨ من ١٠», «4/5»
  const outOf = (i: number): boolean => ctx.word(i) === 'من' && tokens[i + 1]?.kind === 'num'
  if (outOf(p.end) || (ctx.word(p.start - 1) === 'من' && tokens[p.start - 2]?.kind === 'num')) return true
  const unit = p.body.kind === 'exact' ? p.body.amount.unit : null
  if (!unit && p.digits && p.body.kind === 'exact' && (p.body.amount.v.d === 5n || p.body.amount.v.d === 10n) && tokens.slice(p.start, p.end).some((t) => t.text === '/')) return true
  // «سماعة 5.3»: a version. «رز 1.5» is an amount.
  if (!unit && /^\d+[.,]\d+$/.test(digits) && !/[.,](?:5|25|75|50|0+)$/.test(digits) && !/[.,]\d{3}$/.test(digits)) return true
  let k = p.start - 1
  while (k >= 0 && (tokens[k]?.text === ':' || /^(?:رقم|حوالي|تقريبا|هو|هي|حدود|في)$/.test(ctx.word(k)))) k--
  const word = ctx.word(k)
  // «بعد ٣ برجر» does not arise: a number right before an item was let through above.
  // «كنافة وزن ٢ كيلو» is an amount as well.
  if (word === 'وزن' && unit) return false
  return DESCRIBES.test(word) && !(word === 'بعد' && next === '')
}
