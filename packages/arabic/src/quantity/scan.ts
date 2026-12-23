/**
 * The grammar of spoken quantities, over the tokens of ./fold.ts.
 *
 *   phrase   = [حوالي] quantity [تقريبا] | [من] quantity (ل | إلى | -) quantity | quantity (أو | ولا) quantity | كام [unit]
 *   quantity = number [unit] [tail] | unit [واحد] [tail] | dual [tail]
 *   tail     = و fraction | إلا fraction | و number smaller-unit
 *   number   = digits | words, then optional fraction, then optional ألف / مليون
 *
 * The longest reading that starts at a token wins. Where Arabic itself has two readings, both are returned.
 */
import { parseNumber } from '../number/parse'
import { type FoldedText, type Token } from './fold'
import { AFTER_PAIRS, APPROX_AFTER, APPROX_BEFORE, BEFORE_PAIRS, HOW_MANY, NUMBER_WORDS, OR_WORDS, RANGE_WORDS } from './lexicon'
import { addRatio, cmpRatio, fromDecimal, mulRatio, ratio, subRatio, type Ratio } from './rational'
import type { UnitDefinition, UnitTable, UnitWord } from './units'

export interface Amount {
  v: Ratio
  unit: UnitDefinition | null
  /** «كيلو طماطم»: the number one was not written. */
  implied: boolean
}

export type AmbiguityReason = 'comma' | 'thousand-and-half' | 'fraction-or-number' | 'alternatives' | 'missing-and' | 'descending-range' | 'spaced-digits'

export type Reading = { kind: 'exact'; amount: Amount } | { kind: 'range'; from: Amount; to: Amount }

export type PhraseBody =
  | { kind: 'exact'; amount: Amount }
  | { kind: 'range'; from: Amount; to: Amount }
  /** Said as an estimate («حوالي ٥», «تلاتة أربعة») or asked («كام كيلو»: `about` is null). */
  | { kind: 'approximate'; marker: string; about: Reading | null; unit: UnitDefinition | null }
  | { kind: 'ambiguous'; reason: AmbiguityReason; readings: Reading[] }

export interface Phrase {
  /** Token range [start, end). */
  start: number
  end: number
  body: PhraseBody
  /** The number was written with digits. */
  digits: boolean
}

const one = ratio(1n)
const isAnd = (t: Token | undefined): boolean => t?.kind === 'word' && t.text === 'و'

/**
 * Cuts the one-letter particles off number and unit words: «وعشرين» → «و» «عشرين», «بميتين» → «ب» «ميتين».
 * A word that is itself in the tables («واحد») is left whole.
 */
export function splitPrefixes(tokens: readonly Token[], units: UnitTable): Token[] {
  const out: Token[] = []
  for (const t of tokens) {
    if (t.kind !== 'word') {
      out.push(t)
      continue
    }
    let a = t.a
    let text = t.text
    let glued = t.glued
    for (let depth = 0; depth < 2 && text.length > 2; depth++) {
      if (NUMBER_WORDS.has(text) || units.has(text) || APPROX_BEFORE.has(text)) break
      const head = text.charAt(0)
      const rest = text.slice(1)
      const unit = units.get(rest)
      const number = NUMBER_WORDS.has(rest)
      const deeper = head === 'و' && (rest.startsWith('ب') || rest.startsWith('ل')) && (NUMBER_WORDS.has(rest.slice(1)) || units.get(rest.slice(1))?.form === 'dual')
      const cut = head === 'و' ? number || (unit !== undefined && unit.form !== 'short') || HOW_MANY.has(rest) || APPROX_BEFORE.has(rest) || deeper : (head === 'ب' || head === 'ل') && (number || unit?.form === 'dual' || (unit !== undefined && unit.form === 'any' && unit.unit.factor > 1))
      if (!cut) break
      out.push({ kind: 'word', text: head, a, b: a + 1, glued })
      a += 1
      text = rest
      glued = true
    }
    out.push(a === t.a ? t : { kind: 'word', text, a, b: t.b, glued })
  }
  return out
}

interface Num {
  /** One value, or several when the writing itself is ambiguous. */
  values: Ratio[]
  reason: AmbiguityReason | null
  next: number
  digits: boolean
  fraction: boolean
  /** Where a smaller number may still be added: 1000 after «ألف», 100 after «مية», 1 when nothing can. */
  open: bigint
}

export class Scanner {
  constructor(
    readonly folded: FoldedText,
    readonly tokens: readonly Token[],
    readonly units: UnitTable,
  ) {}

  private word(i: number) {
    const t = this.tokens[i]
    return t?.kind === 'word' ? NUMBER_WORDS.get(t.text) : undefined
  }

  unitAt(i: number, afterDigits: boolean): (UnitWord & { next: number }) | null {
    const t = this.tokens[i]
    if (t?.kind !== 'word') return null
    const found = this.units.get(t.text)
    if (!found || (found.form === 'short' && !afterDigits)) return null
    let next = i + 1
    // «كيلو جرام», «ملي لتر» written as two words.
    const after = this.tokens[next]
    if (after?.kind === 'word' && ((t.text === 'كيلو' && /^[جغ]رام/.test(after.text)) || (/^مل+ي$/.test(t.text) && /^ل?ي?تر/.test(after.text)))) next++
    return { ...found, next }
  }

  /** Whole numbers in words. */
  private words(i: number): { v: bigint; next: number; open: bigint; odd: bigint | null } | null {
    let total = 0n
    let cur = 0n
    let hasUnit = false
    let hasTen = false
    let lastScale: bigint | null = null
    let open = 1n
    let odd: bigint | null = null
    let j = i
    for (let first = true; ; first = false) {
      const and = !first && isAnd(this.tokens[j])
      const k = and ? j + 1 : j
      const w = this.word(k)
      if (!w) break
      const joined = first || and
      const after = this.word(k + 1)
      let used = 1
      let unit: bigint | null = null
      if (w.k === 'unit') unit = w.v
      else if (w.k === 'teen-head' && after?.k === 'ten') unit = 1n
      else if (w.k === 'fraction-or-unit' && (after?.k === 'scale' || after?.k === 'base-hundred' || this.units.get(this.tokens[k + 1]?.text ?? '')?.form === 'plural')) unit = w.v
      else if (w.k === 'fraction' && w.r.n === 1n && after?.k === 'scale' && ['الاف', 'تلاف'].includes(this.tokens[k + 1]?.text ?? '')) unit = w.r.d
      if (unit !== null) {
        if (!joined) break
        if (after?.k === 'fraction-plural') break
        const next = this.tokens[k + 1]
        if (after?.k === 'ten' && next !== undefined && !next.glued && unit !== 10n) {
          if (hasUnit || hasTen) break
          cur += unit + 10n
          hasUnit = hasTen = true
          used = 2
          open = 1n
        } else if (after?.k === 'base-hundred' && unit >= 3n) {
          if (cur !== 0n) break
          cur = unit * 100n
          used = 2
          open = 100n
        } else {
          if (hasTen && !hasUnit && and && cur % 100n >= 20n) odd = total + cur + unit
          if (hasUnit || hasTen) break
          cur += unit
          hasUnit = true
          open = 1n
        }
      } else if (w.k === 'ten' || w.k === 'teen') {
        if (!joined || hasUnit || hasTen) break
        cur += w.v
        hasUnit = hasTen = true
        open = 1n
      } else if (w.k === 'tens') {
        if (!joined || hasTen) break
        cur += w.v
        hasTen = true
        open = hasUnit ? 1n : 10n
      } else if (w.k === 'hundred' || w.k === 'base-hundred') {
        if (!joined || cur !== 0n) break
        cur = w.k === 'hundred' ? w.v : 100n
        open = 100n
      } else if (w.k === 'scale' || (w.k === 'scale-word' && w.construct && cur > 0n && !joined)) {
        if (lastScale !== null && w.v >= lastScale) break
        if (!joined && cur > 0n) total += cur * w.v
        else if (joined && cur === 0n) total += w.v
        else break
        cur = 0n
        hasUnit = hasTen = false
        lastScale = w.v
        open = w.v
      } else if (w.k === 'scale-word') {
        if (!joined || cur !== 0n || (lastScale !== null && w.v >= lastScale)) break
        total += w.times * w.v
        lastScale = w.v
        open = w.v
      } else if (w.k === 'zero' && first) return { v: 0n, next: k + 1, open: 1n, odd: null }
      else break
      j = k + used
    }
    return j === i ? null : { v: total + cur, next: j, open, odd }
  }

  /** «نص», «ربع», «تلات أرباع», «نص وتمن». `tail`: something before it settles «تلت» as a third. */
  private fraction(i: number, tail: boolean): { r: Ratio; next: number; also: bigint | null } | null {
    const w = this.word(i)
    if (!w) return null
    let r: Ratio
    let next = i + 1
    let also: bigint | null = null
    if (w.k === 'fraction') r = w.r
    else if (w.k === 'fraction-or-unit') {
      // «وتمن التوصيل»: the price of the delivery, not an eighth.
      if (tail && this.tokens[i]?.text === 'تمن' && this.tokens[i + 1]?.text.startsWith('ال')) return null
      r = w.r
      if (!tail) also = w.v
    } else if (w.k === 'unit' && w.v >= 2n) {
      const plural = this.word(i + 1)
      if (plural?.k !== 'fraction-plural') return null
      r = ratio(w.v, plural.d)
      next = i + 2
    } else return null
    if (isAnd(this.tokens[next])) {
      const second = this.word(next + 1)
      if ((second?.k === 'fraction' || second?.k === 'fraction-or-unit') && cmpRatio(second.r, r) < 0 && !this.tokens[next + 2]?.text.startsWith('ال')) {
        r = addRatio(r, second.r)
        next += 2
        also = null
      }
    }
    return { r, next, also }
  }

  number(i: number): Num | null {
    const t = this.tokens[i]
    if (!t) return null
    let values: Ratio[] = []
    let reason: AmbiguityReason | null = null
    let next = i
    let fraction = false
    let open = 1n
    const digits = t.kind === 'num'

    if (digits) {
      const typed = this.folded.original.slice(this.folded.start[t.a], this.folded.end[t.b - 1])
      const parsed = parseNumber(t.text.startsWith('.') ? `0${typed}` : typed)
      if (parsed.value) values = [fromDecimal(parsed.value)]
      else if (parsed.suggestions.length > 0) {
        values = parsed.suggestions.map((s) => fromDecimal(s.value))
        reason = 'comma'
      } else return null
      next = i + 1
      const whole = /^\d+$/.test(t.text)
      const slash = this.tokens[next]
      const under = this.tokens[next + 1]
      if (this.tokens[next]?.text === '%') return null
      if (whole && slash?.text === '/' && slash.glued && under?.kind === 'num' && under.glued) {
        const d = BigInt(/^\d+$/.test(under.text) ? under.text : '0')
        if (d < 2n || d > 16n || BigInt(t.text) >= d || this.tokens[next + 2]?.text === '/') return null
        values = [ratio(BigInt(t.text), d)]
        fraction = true
        next += 2
      } else if (whole && under?.text === '/' && under.glued) {
        // «1 1/2»
        const half = this.number(next)
        if (half?.fraction && half.values.length === 1) {
          values = [addRatio(values[0] as Ratio, half.values[0] as Ratio)]
          fraction = true
          next = half.next
        }
      } else if (whole && t.text.length <= 3 && slash?.kind === 'num' && !slash.glued && /^\d{3}$/.test(slash.text) && this.tokens[next + 1]?.kind !== 'num') {
        values = [ratio(BigInt(t.text + slash.text))]
        reason = 'spaced-digits'
        next++
      }
      const vulgar = this.word(next)
      if (!fraction && reason === null && vulgar?.k === 'fraction' && /[¼-¾⅓-⅞]/.test(this.tokens[next]?.text ?? '')) {
        values = values.map((v) => addRatio(v, vulgar.r))
        fraction = true
        next++
      }
      const scale = this.word(next)
      if (scale?.k === 'scale') {
        values = values.map((v) => mulRatio(v, ratio(scale.v)))
        open = scale.v
        next++
      }
    } else {
      const lead = this.fraction(i, false)
      const w = this.words(i)
      if (lead && (!w || lead.next > w.next)) {
        values = lead.also === null ? [lead.r] : [lead.r, ratio(lead.also)]
        if (lead.also !== null) reason = 'fraction-or-number'
        next = lead.next
        fraction = true
        const scale = this.word(next)
        if (scale?.k === 'scale') {
          values = [mulRatio(lead.r, ratio(scale.v))]
          reason = null
          next++
        }
        return { values, reason, next, digits, fraction, open }
      }
      if (!w) return null
      values = [ratio(w.v)]
      next = w.next
      open = w.open
      if (w.odd !== null) {
        // «عشرين وخمسة»: 25 said backwards, or twenty and then five.
        values = [ratio(w.odd), ratio(w.v)]
        reason = 'alternatives'
        next += 2
      }
    }

    // «٥ آلاف و٥٠٠», «ألف و٢٥٠»
    if (open >= 1000n && isAnd(this.tokens[next])) {
      const more = this.tokens[next + 1]
      if (more?.kind === 'num' && /^\d{3,}$/.test(more.text) && BigInt(more.text) < open) {
        values = values.map((v) => addRatio(v, ratio(BigInt(more.text))))
        next += 2
        open = 1n
      } else if (digits) {
        const w = this.words(next + 1)
        if (w && w.v < open && w.v >= 100n) {
          values = values.map((v) => addRatio(v, ratio(w.v)))
          next = w.next
          open = w.open
        }
      }
    }

    if (!fraction && reason === null) {
      const minus = this.tokens[next]?.text === 'الا'
      if (minus || isAnd(this.tokens[next])) {
        const f = this.fraction(next + 1, true)
        const unitAfter = f ? this.unitAt(f.next, false) : null
        if (f && !(unitAfter?.form === 'dual')) {
          const base = values[0] as Ratio
          const apply = (part: Ratio): Ratio => (minus ? subRatio(base, part) : addRatio(base, part))
          const scale = this.word(f.next)
          if (open >= 1_000_000n) values = [apply(mulRatio(f.r, ratio(open)))]
          else if (open >= 1000n) {
            // «ألف ونص» is fifteen hundred to most speakers and a thousand and a half in arithmetic.
            values = [apply(mulRatio(f.r, ratio(open))), apply(f.r)]
            reason = 'thousand-and-half'
          } else values = [apply(f.r)]
          next = f.next
          fraction = true
          if (scale?.k === 'scale' && open === 1n) {
            values = values.map((v) => mulRatio(v, ratio(scale.v)))
            next++
          }
          open = 1n
        }
      }
    }
    return { values, reason, next, digits, fraction, open }
  }

  private tails(v: Ratio, unit: UnitDefinition, j: number): { v: Ratio; next: number } {
    const t = this.tokens[j]
    const minus = t?.kind === 'word' && t.text === 'الا'
    if (!minus && !isAnd(t)) return { v, next: j }
    const f = this.fraction(j + 1, true)
    if (f) {
      const again = this.unitAt(f.next, false)
      // «علبة ونص كيلو جبنة»: the half belongs to the kilo, not to the box.
      if (again && again.unit !== unit) return { v, next: j }
      return { v: minus ? subRatio(v, f.r) : addRatio(v, f.r), next: again ? again.next : f.next }
    }
    if (minus) return { v, next: j }
    const n = this.number(j + 1)
    if (n && n.values.length === 1) {
      const small = this.unitAt(n.next, n.digits)
      if (small && small.form !== 'dual' && small.unit.dimension === unit.dimension && small.unit.factor < unit.factor) {
        return { v: addRatio(v, mulRatio(n.values[0] as Ratio, ratio(BigInt(small.unit.factor), BigInt(unit.factor)))), next: small.next }
      }
    }
    return { v, next: j }
  }

  /** One quantity: `amounts` has more than one entry when it is ambiguous. */
  quantity(i: number): { amounts: Amount[]; reason: AmbiguityReason | null; next: number; digits: boolean; open: bigint; whole: boolean } | null {
    const num = this.number(i)
    if (num) {
      const u = this.unitAt(num.next, num.digits)
      if (!u || u.form === 'dual') {
        return { amounts: num.values.map((v) => ({ v, unit: null, implied: false })), reason: num.reason, next: num.next, digits: num.digits, open: num.open, whole: !num.fraction }
      }
      let next = u.next
      let values = num.values
      if (!num.fraction && num.values.length === 1) {
        const tail = this.tails(num.values[0] as Ratio, u.unit, u.next)
        values = [tail.v]
        next = tail.next
      }
      return { amounts: values.map((v) => ({ v, unit: u.unit, implied: false })), reason: num.reason, next, digits: num.digits, open: 1n, whole: false }
    }
    const u = this.unitAt(i, false)
    if (!u || u.form === 'plural') return null
    let v = u.form === 'dual' ? ratio(2n) : one
    let next = u.next
    let implied = u.form !== 'dual'
    const said = this.word(next)
    if (said?.k === 'unit' && said.v === v.n && this.word(next + 1)?.k !== 'base-hundred') {
      implied = false
      next++
    }
    const tail = this.tails(v, u.unit, next)
    if (tail.next !== next) implied = false
    v = tail.v
    return { amounts: [{ v, unit: u.unit, implied }], reason: null, next: tail.next, digits: false, open: 1n, whole: false }
  }

  private approxAfter(i: number): { marker: string; next: number } | null {
    const t = this.tokens[i]
    if (t?.kind !== 'word') return null
    if (APPROX_AFTER.has(t.text)) return { marker: t.text, next: i + 1 }
    const second = this.tokens[i + 1]?.text
    for (const [a, b] of AFTER_PAIRS) if (t.text === a && second === b) return { marker: `${a} ${b}`, next: i + 2 }
    return null
  }

  phrase(i: number): Phrase | null {
    const t = this.tokens[i]
    if (!t || (t.kind !== 'word' && t.kind !== 'num')) return null
    let j = i
    let marker: string | null = null
    if (t.kind === 'word') {
      if (HOW_MANY.has(t.text)) {
        const u = this.unitAt(i + 1, false)
        return { start: i, end: u ? u.next : i + 1, digits: false, body: { kind: 'approximate', marker: t.text, about: null, unit: u ? u.unit : null } }
      }
      const second = this.tokens[i + 1]
      if (BEFORE_PAIRS.some(([x, y]) => t.text === x && second?.text === y)) {
        marker = `${t.text} ${second?.text ?? ''}`
        j = i + 2
      } else if (APPROX_BEFORE.has(t.text)) {
        marker = t.text
        j = i + 1
      } else if (t.text === 'عدد' && (second?.kind === 'num' || NUMBER_WORDS.has(second?.text ?? ''))) j = i + 1
    }
    const from = this.tokens[j]?.kind === 'word' ? (this.tokens[j] as Token).text : ''
    const opened = from === 'من' || from === 'بين' ? from : null
    const at = opened ? j + 1 : j
    const q = this.quantity(at)
    if (!q) return null
    const body = this.compose(q, opened, at)
    if (!body) return null
    let { next } = body
    const after = this.approxAfter(next)
    if (after) {
      marker ??= after.marker
      next = after.next
    }
    const b = body.body
    if (marker === null || b.kind === 'approximate') return { start: i, end: next, digits: q.digits, body: b }
    const about: Reading | null = b.kind === 'ambiguous' ? null : b
    return { start: i, end: next, digits: q.digits, body: { kind: 'approximate', marker, about, unit: b.kind === 'exact' ? b.amount.unit : b.kind === 'range' ? b.to.unit : null } }
  }

  /** What may follow the first quantity: the end of a range, another option, or a number said without «و». */
  private compose(q: NonNullable<ReturnType<Scanner['quantity']>>, opened: string | null, at: number): { body: PhraseBody; next: number } | null {
    const first = q.amounts[0] as Amount
    const exact = (a: Amount): Reading => ({ kind: 'exact', amount: a })
    const alone = { next: q.next, body: (q.reason !== null ? { kind: 'ambiguous', reason: q.reason, readings: q.amounts.map(exact) } : { kind: 'exact', amount: first }) as PhraseBody }
    const link = this.tokens[q.next]
    if (link && q.reason === null) {
      const word = link.kind === 'word'
      const dash = link.text === '-' && this.tokens[at]?.kind === 'num' && this.tokens[q.next + 1]?.kind === 'num'
      const isRange = (word && RANGE_WORDS.has(link.text)) || dash || (opened === 'بين' && isAnd(link))
      const isOr = word && OR_WORDS.has(link.text)
      if (isRange || isOr) {
        const second = this.quantity(q.next + 1)
        const b = second?.amounts[0]
        if (second && b && second.reason === null && !b.implied) {
          const unitsAgree = !first.unit || !b.unit || first.unit === b.unit
          const x: Amount = { ...first, unit: first.unit ?? b.unit }
          const y: Amount = { ...b, unit: b.unit ?? first.unit }
          if (isOr) return { next: second.next, body: { kind: 'ambiguous', reason: 'alternatives', readings: [exact(x), exact(y)] } }
          if (unitsAgree) {
            const order = cmpRatio(x.v, y.v)
            if (order < 0) return { next: second.next, body: { kind: 'range', from: x, to: y } }
            // «٥-٣»: typed the other way round, or something that is not a range.
            return { next: second.next, body: { kind: 'ambiguous', reason: 'descending-range', readings: order === 0 ? [exact(x)] : [{ kind: 'range', from: y, to: x }] } }
          }
        }
      }
      if (opened) return null
      if (!q.digits && q.whole && first.unit === null && word && this.tokens[at]?.kind === 'word') {
        const second = this.quantity(q.next)
        const b = second?.amounts[0]
        if (second && b && !second.digits && second.reason === null && !b.implied && b.v.d === 1n && first.v.d === 1n) {
          const x: Amount = { ...first, unit: b.unit }
          if (first.v.n <= 10n && b.v.n === first.v.n + 1n) {
            return { next: second.next, body: { kind: 'approximate', marker: 'juxtaposed', about: { kind: 'range', from: x, to: b }, unit: b.unit } }
          }
          if (q.open >= 100n && b.v.n < q.open) {
            return { next: second.next, body: { kind: 'ambiguous', reason: 'missing-and', readings: [exact({ ...b, v: addRatio(first.v, b.v) })] } }
          }
        }
      }
    }
    return opened ? null : alone
  }
}
