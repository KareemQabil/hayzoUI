/** Shared state of one extraction: folded text, tokens, what is already claimed, and the hit type every reader returns. */
import { foldText, originalSpan, tokenize, type FoldedText, type Token } from '../quantity/fold'
import { splitPrefixes } from '../quantity/scan'
import type { UnitTable } from '../quantity/units'
import { scanText, type TextScan } from '../security/index'
import { OR_WORDS } from '../quantity/lexicon'
import { CORRECTION, HEDGE, STOP } from './lexicon'
import { REASONS, REJECTED } from './reasons'
import type { Confidence, FieldKind, Reason, ReasonCode, Rejected, RejectedCode, Span } from './types'

export interface Alt<V> {
  value: V
  /** Equal keys are the same value. */
  key: string
  a: number
  b: number
  reason: ReasonCode
}

/** Evidence for one value of one field. Offsets are in the folded text. */
export interface Hit<V> extends Alt<V> {
  conf: Confidence
  /** Between values that differ, a higher rank is the better claim. */
  rank: number
  label: [number, number] | null
  alts: Alt<V>[]
}

/** How many tokens away a word may be and still say something about a value. Keeps every reader linear. */
const REACH = 24

const ORDER: readonly Confidence[] = ['unsure', 'likely', 'certain']
export const weaker = (a: Confidence, b: Confidence): Confidence => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b)
export const reasonOf = (code: ReasonCode): Reason => ({ code, ...REASONS[code] })

/** «وليد» stays whole; «والتليفون» is «و» + «التليفون». */
export const withoutAnd = (word: string): string => (word.length > 3 && word.startsWith('و') ? word.slice(1) : word)
export const isStop = (word: string): boolean => STOP.has(word) || (word.length > 3 && word.startsWith('و') && STOP.has(word.slice(1)))

export class Context {
  readonly folded: FoldedText
  readonly tokens: Token[]
  readonly scan: TextScan
  /** Token claimed by a field or by message metadata: no other reader may use it. */
  readonly taken: Uint8Array
  readonly rejected: Rejected[] = []

  constructor(
    readonly message: string,
    readonly units: UnitTable,
  ) {
    this.scan = scanText(message)
    this.folded = foldText(message)
    this.tokens = splitPrefixes(mergeAbbreviations(tokenize(this.folded)), units)
    this.taken = new Uint8Array(this.tokens.length)
  }

  get text(): string {
    return this.folded.text
  }

  /** Index of the first token that ends after folded offset `a`. */
  tokenAt(a: number): number {
    let lo = 0
    let hi = this.tokens.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((this.tokens[mid] as Token).b > a) hi = mid
      else lo = mid + 1
    }
    return lo
  }

  take(a: number, b: number): void {
    for (let i = this.tokenAt(a); i < this.tokens.length && (this.tokens[i] as Token).a < b; i++) this.taken[i] = 1
  }

  isTaken(a: number, b: number): boolean {
    for (let i = this.tokenAt(a); i < this.tokens.length && (this.tokens[i] as Token).a < b; i++) if (this.taken[i]) return true
    return false
  }

  /** The word at token i, or '' for anything else, a claimed token included. */
  word(i: number): string {
    const t = this.tokens[i]
    return t?.kind === 'word' && !this.taken[i] ? t.text : ''
  }

  free(i: number): Token | null {
    const t = this.tokens[i]
    return t && !this.taken[i] ? t : null
  }

  /** The nearest `count` words before token i in the same line, nearest first, whether claimed or not. */
  before(i: number, count: number): string[] {
    const out: string[] = []
    for (let k = i - 1; k >= Math.max(0, i - REACH) && out.length < count; k--) {
      const t = this.tokens[k] as Token
      if (t.kind === 'nl') break
      if (t.kind === 'word') out.push(t.text)
    }
    return out
  }

  /** {@link before}, stopping at a number too: words that already belong to an earlier number say nothing here. */
  closeBefore(i: number, count: number): string[] {
    const out: string[] = []
    for (let k = i - 1; k >= Math.max(0, i - REACH) && out.length < count; k--) {
      const t = this.tokens[k] as Token
      if (t.kind === 'nl' || t.kind === 'num') break
      if (t.kind === 'word') out.push(t.text)
    }
    return out
  }

  /** Words after token i up to a number, a new clause with «و», or the end of the line. */
  closeAfter(i: number, count: number): string[] {
    const out: string[] = []
    for (let k = i; k < this.tokens.length && out.length < count; k++) {
      const t = this.tokens[k] as Token
      if (t.kind === 'nl' || t.kind === 'num' || (t.kind === 'word' && t.text.startsWith('و'))) break
      if (t.kind === 'word') out.push(t.text)
    }
    return out
  }

  after(i: number, count: number): string[] {
    const out: string[] = []
    for (let k = i; k < Math.min(this.tokens.length, i + REACH) && out.length < count; k++) {
      const t = this.tokens[k] as Token
      if (t.kind === 'nl') break
      if (t.kind === 'word') out.push(t.text)
    }
    return out
  }

  span(a: number, b: number): Span {
    const [start, end] = originalSpan(this.folded, a, b)
    return { start, end, text: this.message.slice(start, end) }
  }

  reject(kind: FieldKind, code: RejectedCode, a: number, b: number): void {
    this.rejected.push({ kind, code, ...REJECTED[code], ...this.span(a, b) })
  }

  /** What hidden characters allow at best for a value read from [a, b). */
  trust(a: number, b: number): { conf: Confidence; reason: ReasonCode | null } {
    const { start, end } = this.span(a, b)
    const { bidi, mixedDigits, invisibles } = this.scan
    // An override changes the order in which its whole paragraph is seen.
    for (const c of bidi.controls) {
      if (c.kind !== 'override') continue
      const from = c.index
      const to = c.pairIndex ?? this.message.length
      if (from < end && to >= start) return { conf: 'unsure', reason: 'hidden-characters' }
    }
    for (const inv of invisibles) if (inv.verdict === 'suspicious' && inv.index >= start && inv.index < end) return { conf: 'likely', reason: 'hidden-characters' }
    for (const m of mixedDigits) if (m.start < end && m.end > start) return { conf: 'likely', reason: 'mixed-digits' }
    return { conf: 'certain', reason: null }
  }
}

const ABBREVIATIONS: ReadonlyArray<readonly [string, string]> = [['ج', 'م'], ['ر', 'س'], ['l', 'e'], ['د', 'ك']]

/** «ج.م» arrives as three tokens; it is one word. */
function mergeAbbreviations(tokens: Token[]): Token[] {
  const out: Token[] = []
  for (let i = 0; i < tokens.length; i++) {
    const [x, dot, y, tail] = [tokens[i], tokens[i + 1], tokens[i + 2], tokens[i + 3]] as [Token, Token?, Token?, Token?]
    if (dot?.text === '.' && y && dot.glued && y.glued && ABBREVIATIONS.some(([p, q]) => x.text === p && y.text === q)) {
      const closed = tail?.text === '.' && tail.glued
      out.push({ kind: 'word', text: `${x.text}.${y.text}`, a: x.a, b: closed ? tail.b : y.b, glued: x.glued })
      i += closed ? 3 : 2
    } else out.push(x)
  }
  return out
}

/** Marks and words after which a new statement starts: what was denied or asked before them says nothing after them. */
const CLAUSE_WORDS = new Set(['بس', 'لكن', 'ولكن', 'انما', 'وانا', 'الجديد', 'والجديد', 'but'])
const INSTRUCTION = /^[وف]?(?:ابعت|وصلوا?ه|وصلوا?لي|وصلها|وصلهم|ارسل|خلوها|خليها|خلوه|خليه|خلها)/

/** The words before token i in its own clause, nearest first, claimed or not. An instruction («ابعتوه») is the last one. */
export function clauseBefore(ctx: Context, i: number): string[] {
  const out: string[] = []
  for (let k = i - 1; k >= Math.max(0, i - REACH); k--) {
    const t = ctx.tokens[k] as Token
    if (t.kind === 'nl' || (t.kind === 'punct' && /^[,;.?!]$/.test(t.text))) break
    if (t.kind !== 'word') continue
    if (CLAUSE_WORDS.has(t.text)) break
    out.push(t.text)
    if (INSTRUCTION.test(t.text)) break
  }
  return out
}

/** Whether the clause that goes on at token i ends with a question mark. */
export function endsAsQuestion(ctx: Context, i: number): boolean {
  for (let k = i; k < Math.min(ctx.tokens.length, i + REACH); k++) {
    const t = ctx.tokens[k] as Token
    if (t.text === '?') return true
    if (t.kind === 'nl' || (t.kind === 'punct' && /^[,;.!]$/.test(t.text))) return false
  }
  return false
}

export interface Phrase {
  a: number
  b: number
  next: number
  words: string[]
  /** The phrase ends at a line end, punctuation, a number or a known cue word, not merely at the word limit. */
  closed: boolean
}

/**
 * Words from token i up to something that ends a phrase: a new line, punctuation, a digit, a claimed token, a cue
 * word («الدور», «عايز») or `max` words. `allow` lets a cue word through where it is part of the phrase («خلف» in a name).
 */
export function phraseFrom(ctx: Context, i: number, max: number, stopAt: (word: string, index: number) => boolean = () => false, allow: (word: string, index: number) => boolean = () => false): Phrase | null {
  const words: string[] = []
  let k = i
  let b = -1
  let closed = true
  for (; k < ctx.tokens.length; k++) {
    const t = ctx.free(k)
    if (!t) break
    // «د. سامي», «م/ سامي»: the mark belongs to the title before it.
    if (t.kind === 'punct' && (t.text === '.' || t.text === '/') && t.glued && words.length > 0 && (words[words.length - 1] as string).length <= 2 && ctx.free(k + 1)?.kind === 'word') continue
    if (t.kind !== 'word' || (isStop(t.text) && !allow(t.text, k)) || stopAt(t.text, k)) break
    if (words.length === max) {
      closed = false
      break
    }
    words.push(t.text)
    b = t.b
  }
  const first = ctx.tokens[i]
  return words.length === 0 || !first ? null : { a: first.a, b, next: k, words, closed }
}

/** Skips «:», «/», «-», arrows and emoji after a label. `line`: whether the next line may hold the value. */
export function afterLabel(ctx: Context, i: number, line: boolean): { next: number; marked: boolean } {
  let k = i
  let marked = false
  while (ctx.free(k)?.kind === 'punct') {
    marked = true
    k++
  }
  if (line && ctx.free(k)?.kind === 'nl') return { next: k + 1, marked }
  return { next: k, marked }
}

export function lineStart(ctx: Context, i: number): boolean {
  for (let k = i - 1; k >= 0; k--) {
    const t = ctx.tokens[k] as Token
    if (t.kind === 'nl' || ctx.taken[k] === 2) return true
    if (t.kind !== 'punct') return false
  }
  return true
}

export interface Picked<V> {
  hit: Hit<V>
  conf: Confidence
  reason: ReasonCode
  conflicts: Hit<V>[]
}

/**
 * One value out of the evidence. Two different values are a conflict: the better claim is returned, the others are
 * listed, and the answer is never `certain`.
 */
export function pick<V>(ctx: Context, hits: readonly Hit<V>[], several: boolean): Picked<V> | null {
  const byKey = new Map<string, Hit<V>>()
  for (const h of hits) {
    const seen = byKey.get(h.key)
    if (!seen || h.rank > seen.rank || (h.rank === seen.rank && ORDER.indexOf(h.conf) > ORDER.indexOf(seen.conf))) byKey.set(h.key, h)
  }
  const list = [...byKey.values()].sort((x, y) => y.rank - x.rank || ORDER.indexOf(y.conf) - ORDER.indexOf(x.conf) || x.a - y.a)
  const hit = list[0]
  if (!hit) return null
  const conflicts = list.slice(1)
  let { conf, reason } = hit
  const cap = (limit: Confidence, why: ReasonCode): void => {
    if (weaker(conf, limit) !== conf) reason = why
    conf = weaker(conf, limit)
  }
  if (conflicts.length > 0) cap((conflicts[0] as Hit<V>).rank < hit.rank ? 'likely' : 'unsure', 'several-values')
  const trust = ctx.trust(hit.a, hit.b)
  if (trust.reason) cap(trust.conf, trust.reason)
  // «هبة أو نورا», «5512 أو 5521»: another value was offered, whether or not it could be read.
  const next = ctx.tokens[ctx.tokenAt(hit.b)]
  // «ولاء» folds to «ولا».
  if (next && OR_WORDS.has(next.text) && !ctx.span(next.a, next.b).text.includes('ء')) cap('unsure', 'several-values')
  const from = ctx.tokenAt(hit.label ? Math.min(hit.label[0], hit.a) : hit.a)
  const before = ctx.closeBefore(from, 3)
  if (OR_WORDS.has(before[0] ?? '')) cap('likely', 'several-values')
  if (/^[^\S\n]*[؟?]/.test(ctx.text.slice(hit.b, hit.b + 4))) cap('likely', 'asked')
  // «سارة، لا قصدي سمر». «٤٥٠ بدل ٥٠٠» keeps the 450.
  if (ctx.closeAfter(ctx.tokenAt(hit.b), 2).some((w) => CORRECTION.has(w) && w !== 'بدل')) cap('likely', 'corrected')
  if (before.some((w) => HEDGE.has(w))) cap('likely', 'hedged')
  if (several) cap('unsure', 'several-people')
  return { hit, conf, reason, conflicts }
}
