/**
 * Who says what about which part of the message. Built once, before any field is read: the message is cut into bubbles,
 * paragraphs and clauses, and every word gets the frames it stands in (a question, a condition, a denial, somebody's
 * words, a complaint, an earlier order, an advert, a forwarded text). A reader never asks about a stance itself: every
 * value passes through {@link Scope.over}, so a frame reaches a whole list and not only the value beside its cue.
 *
 * A frame is opened by a cue and closed by structure (a mark, a line, a blank line, a new bubble) or by a cue of the
 * opposite kind («والحين», «ابعتوه»). Where the end cannot be told the frame goes on: a value that is wrongly doubted
 * costs a look, a value that is wrongly trusted costs a delivery.
 */
import { NUMBER_WORDS } from '../quantity/lexicon'
import type { Token } from '../quantity/fold'
import { isStop, withoutAnd, type Context } from './context'
import { ASKS_DELIVERY, FILLER, WANT } from './lexicon'
import type { Confidence, ReasonCode } from './types'

export type Frame = 'asked' | 'conditional' | 'negated' | 'reported' | 'complaint' | 'previous' | 'offer' | 'forwarded'

const BIT: Readonly<Record<Frame, number>> = { asked: 1, conditional: 2, negated: 4, reported: 8, complaint: 16, previous: 32, offer: 64, forwarded: 128 }
/** What a value may be at best inside a frame, strongest frame first, and whether a value outside it is preferred. */
const VERDICT: ReadonlyArray<{ frame: Frame; max: Confidence; reason: ReasonCode; yields: boolean }> = [
  { frame: 'offer', max: 'unsure', reason: 'in-an-offer', yields: true },
  { frame: 'previous', max: 'unsure', reason: 'earlier-order', yields: true },
  { frame: 'negated', max: 'likely', reason: 'ruled-out', yields: true },
  { frame: 'reported', max: 'unsure', reason: 'somebody-said', yields: true },
  { frame: 'complaint', max: 'likely', reason: 'reported', yields: true },
  { frame: 'asked', max: 'likely', reason: 'asked', yields: true },
  { frame: 'conditional', max: 'likely', reason: 'conditional', yields: false },
  { frame: 'forwarded', max: 'likely', reason: 'forwarded', yields: false },
]

export interface Standing {
  max: Confidence
  reason: ReasonCode | null
  yields: boolean
}

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/))

// The words below are already folded: ا for every alef, ه for ة, ي for ى, no hamza.
const LABEL = words('الاسم اسمي رقمي موبايلي جوالي تليفوني تلفوني واتسابي الموبايل موبايل الجوال جوال التليفون تليفون الهاتف هاتف ت العنوان عنوان عنواني المحافظه المدينه الاجمالي اجمالي المجموع المبلغ الحساب المطلوب name phone mobile address total')
const POLITE = /^(?:سمح\p{L}*|تكرم\p{L}*|امكن|تفضل\p{L}*)$/u
const WANTS = /^[فو]?(?:ابعت|ابعث|ارسل|هات|جهز|حضر|ضيف|اضيف|زود|نزل|هاخد|حاخد|هناخد|باخذ|ناخذ|بدنا|بدي$|نبي$|ابي$|نبغي|ابغ[يا]|تبغي|ودي$|ودنا|اريد|نريد|عا[يو]ز|عوز|محتاج|خل[يو]?ه|خليها|خلوها|خليهم|خلوهم|خلهم|خلها|وصلوه|وصلوها|وصلوا$|وصلولي|وصلها$|اعتمد|احجز|توصلو|يوصل|يوصلوا|يوصلي|يوصلني|سجل|سجلي|دون|(?:ما ?)?تنس(?:ا|و)ش|توريد|تزويد|تسليم|deliver|سجلوا|سجلي|طلبي$)/
/** «عايز أعرف», «ابي أسأل»: wanting to know is not wanting the goods; «عايز أرجع» is about goods already here. */
const WANTS_TO_KNOW = /^(?:ا|ن)(?:عرف|سال|ستفسر|شوف|ستعلم)|^(?:سوال|استفسار)$/
const WANTS_TO_UNDO = /^(?:ا|ن)?(?:رجع|سترجع|ستبدل|بدل|لغي|كنسل|شتكي|شكي)(?:ه|ها|هم)?$/
const NOW = words('الحين والحين الان والان دلوقتي ودلوقتي دلوقت حاليا وحاليا الجديد والجديد الجديده والجديده الحالي هالمره وهالمره نقلت ونقلت نقلنا ونقلنا اتغير تغير')
const TURNED = words('بقي وبقي بقت صار وصار صارت اصبح')
const PAST_NOUN = /^[وب]?(?:ال)?(?:طلب|طلبي|طلبيه|اوردر|اوردري|مره|فاتوره|حجز|شحنه|دفعه|شهر|اسبوع)$/
const PAST_WORD = /^و?(?:ال)?(?:سابق|سابقه|ماضي|ماضيه|فاتت|فات|فايت|فايته|قديم|قديمه|راحت)$/
const PAST_VERB = /^[وف]?(?:كان|كانت|كنت|كنا|طلبت|طلبنا|طلبته|طلبتها|طالب|طالبه|طالبين|اخدت|اخذت|اخدنا|اشتريت|زمان|سابقا|مقفول|اتقفل|اتسرق|ضاع|ملغي|لغيته|امبارح|مبارح|امس)$/
const KIN = /^(?:صاحب|صديق|زميل|اخو|اخ|اخت|ابن|بنت|زوج|جوز|مرات|جار|ام|ابو)(?:ي|تي|يا|نا)$/
const REPEATS = words('نفس زي مثل بنفس كنفس')
const IFS = words('لو اذا ولو واذا فلو if بشرط لوكان')
const ASK = /^[وف]?(?:بكام|بكم|كام|كم|هل|متي|امتي|ايمتي|ايه|ايش|وش|شو|وين|فين|مين|كيف|ازاي|ليه|ليش|how|what|when)$/
/** Asks only when a question mark closes it; otherwise it is a polite order. */
const ASK_SOFT = /^[وفهب]?(?:ممكن|ينفع|تقدر\p{L}*|بتقدر\p{L}*|بيكون|يكون|هيكون|عادي|تمام|صح|شغال|ساري|متاح|موجود)$/u
const PRICE_ASK = /^[وف]?(?:بكام|بكم|كام|كم)$/
const TAG = words('تمام ماشي اوك اوكي صح طيب ok مش كده كده مضبوط يا فندم')
const DEICTIC = words('ده دي دا هذا هذي هاذا دول العرض عرض الكلام')
const STILL = words('شغال شغاله ساري ساريه متاح متاحه متوفر موجود موجوده لسه مازال حقيقي صحيح بكام بكم كام صالح')
const DENY = words('لا مش مو موب مب ما ليس بدون بلا بلاش ماعدا مابي مابغي مفيش مافي مافيش not no without')
const DENY_VERB = /^و?م(?:ا)?(?:ت|ي|ب|ن)\p{L}{3,}ش$/u
/** «لا تنسوا», «مش مشكلة», «ما شاء الله», «مش عارف»: a denial that denies nothing that follows. */
const DENIES_NOTHING = /^(?:تنس\p{L}*|مشكله|مانع|باس|غير|مواخذه|اله|حول|شا|شاالله|هو|هي|لازم|مهم|بس|اقل|كده|كذا|عارف|عارفه|ادري|شكرا)$/u
const DENY_JOINED = /^و?مت?نس\p{L}*ش$/u
/** «قلتوا», «تقولون», «قالولي», «بيقولوا», «قلتلي»: one stem, so it is a pattern. «قلت» is the writer’s own. */
const SAID = /^[وف]?(?:(?:ب?[تي])?ق[او]?ل(?:تو|توا|تم|وا|و|ون)?(?:لي|ولي|يلي|لنا|ولنا)|(?:ب?[تي])قول(?:وا|و|ون)?|قا?لت?وا?|قلتم|قال|وعدت?و?ا?(?:ني|نا)|كتبتوا|كاتبين|مكتوب|كلامكم)$/
const WRONG = /^[وف]?(?:شكوي|اشتكي|متاخر|متاخره|اتاخر|اتاخرت|تاخر|تاخرتوا|ناقص|ناقصه|ناقصين|ناقصني|خربان|بايظ|بايظه|مكسور|مكسوره|تالف|محروق|وينه|فينه|وينها|مجاش|ماجاش|موصلش|موصلتش|جالي|جاني|وصلني|وصلتني|وصلت|وصلنا|استلمت|استلمنا|رجعوا|رجعولي|مرتجع|استرجاع|استرداد|استبدال|زعلان|سيء)$/
const OFFER = /^[وفب]?(?:ال)?(?:عرض|عروض|عرضنا|عروضنا|تخفيضات|تنزيلات|offer|offers|sale|promo)$/
const OFFER_PAIR = /(?:لفتره محدوده|الكميه محدوده|اطلب(?:وا)? ?الان|احجز(?:وا)? ?الان|اطلبها الان|واحصل علي|تواصلوا معنا|تواصل معنا|يسعدنا خدمتكم|تسوق(?:وا)? الان|لا يفوتك|لا تفوت(?:وا)?|للحجز والاستفسار|للطلب والاستفسار|limited time|order now)/u
const CHANGED = words('قصدي اقصد اقصدت sorry سوري عفوا استني استنا غلط الصح والصح غلطت عدل عدلها عدلوا تعديل تصحيح بدل')
const CHANGED_VERB = /^[وف]?(?:خل[يو]?ه|خليها|خلوها|خليهم|خلوهم|خلهم|خلها|غيروا|غيروه|غيرها|غيرت|غيرو)$/
const CANCEL = /^[وف]?(?:الغي|الغوا|الغو|كنسل|كنسلوا|كنسلو|لغي|لغوا|نلغي)$/
const WHOLE = /^(?:ال)?(?:طلب|اوردر|طلبيه|حجز|كل|كله|موضوع)$|^(?:حاجه|شي|شيء|خلاص)$/

const FORWARD_MARK = /(?<=^|\n)[^\S\n]*(?:>+[^\n]*|(?:-+[^\S\n]*)?(?:forwarded(?:[^\S\n]+(?:message|many times))?|(?:تمت? )?اعاده (?:ال)?توجيه(?:ها)?|معاد توجيهها|تم توجيهها|رساله محوله|منقول)[^\S\n]*[:-]*)(?=\n|$)/gu
const QUOTED = /«[^»\n]{8,}»|“[^”\n]{8,}”|"[^"\n]{8,}"/gu

export class Scope {
  private readonly bits: Uint8Array
  /** The word stands in a clause that asks for the goods («عايز», «ابعتوا»), or in the list that goes on from it. */
  private readonly wanted: Uint8Array
  /** Answers that cost a look around, kept: a message may repeat one word a thousand times. */
  private readonly memo: Record<'wants' | 'label' | 'now' | 'asks', Int8Array>
  private readonly backs: Int32Array
  /** The question mark that ends the sentence of token i, or -1. */
  private readonly marks: Int32Array
  /** Whether that mark closes a question of its own: by a word that asks, or by a softer one as well. */
  private readonly ownQuestion = new Map<number, { last: number; hard: boolean; soft: boolean }>()
  /** Where the last frame of each kind ends: a cue inside it opens nothing new. */
  private readonly until = new Map<string, number>()
  /** Tokens at which the writer changes something already said. */
  readonly changes: number[] = []
  /** Where the whole order is called off, or -1. */
  readonly cancelled: number

  constructor(private readonly ctx: Context) {
    const n = ctx.tokens.length
    this.bits = new Uint8Array(n)
    this.wanted = new Uint8Array(n)
    const blank = (): Int8Array => new Int8Array(n + 1).fill(-1)
    this.memo = { wants: blank(), label: blank(), now: blank(), asks: blank() }
    this.marks = new Int32Array(n + 1).fill(-1)
    for (let i = n - 1; i >= 0; i--) this.marks[i] = this.is(i, /^\?$/) ? i : this.gap(i) || this.is(i, /^[.!]$/) ? -1 : (this.marks[i + 1] as number)
    this.backs = new Int32Array(n + 1)
    for (let i = 1; i <= n; i++) this.backs[i] = this.line(i - 1) || this.is(i - 1, /^[,;.!?]$/) || this.bubble(i) || ctx.taken[i - 1] === 2 || this.now(i) || this.text(i) === 'بدل' ? i : (this.backs[i - 1] as number)
    this.cancelled = this.readChanges()
    this.readBlocks()
    this.readFrames()
    this.readQuestions()
  }

  private text(i: number): string {
    const t = this.ctx.tokens[i]
    return t?.kind === 'word' && this.ctx.taken[i] !== 2 ? t.text : ''
  }
  private is(i: number, marks: RegExp): boolean {
    const t = this.ctx.tokens[i] as Token | undefined
    // «د. سامي», a dot inside a link: not the end of anything.
    return t?.kind === 'punct' && !this.ctx.taken[i] && marks.test(t.text) && !(t.text === '.' && t.glued && ((this.ctx.tokens[i + 1]?.glued === true && this.ctx.tokens[i + 1]?.kind !== 'nl') || this.text(i - 1).length === 1))
  }
  private line(i: number): boolean {
    return this.ctx.tokens[i]?.kind === 'nl'
  }
  /** A blank line, or the first word of a new bubble. */
  private gap(i: number): boolean {
    return (this.line(i) && this.line(i + 1)) || this.bubble(i)
  }
  private bubble(i: number): boolean {
    return this.ctx.taken[i] === 2 && this.ctx.taken[i - 1] !== 2
  }
  private separated(i: number): boolean {
    let k = i - 1
    while (k >= 0 && this.ctx.tokens[k]?.kind === 'punct' && !this.is(k, /^[,;.!?:]$/)) k--
    return k < 0 || this.line(k) || this.is(k, /^[,;.!?:]$/) || this.ctx.taken[k] === 2
  }
  private once(kind: 'wants' | 'label' | 'now' | 'asks', i: number, find: () => boolean): boolean {
    const known = this.memo[kind][i]
    if (known === undefined) return false
    if (known < 0) this.memo[kind][i] = find() ? 1 : 0
    return this.memo[kind][i] === 1
  }
  private wants(i: number): boolean {
    return this.once('wants', i, () => this.readWants(i))
  }
  private label(i: number): boolean {
    return this.once('label', i, () => this.readLabel(i))
  }
  private now(i: number): boolean {
    return this.once('now', i, () => this.readNow(i))
  }
  private asks(i: number): boolean {
    return this.once('asks', i, () => this.readAsks(i))
  }
  private readWants(i: number): boolean {
    const w = this.text(i)
    if (w === '' || !(WANT.has(withoutAnd(w)) || WANTS.test(w))) return false
    const next = this.text(i + 1)
    if (WANTS_TO_KNOW.test(next) || WANTS_TO_UNDO.test(next)) return false
    const before = this.text(i - 1)
    return !(DENY.has(before) || DENY.has(this.text(i - 2)) && before === 'انا')
  }
  private readLabel(i: number): boolean {
    const w = this.text(i)
    return LABEL.has(withoutAnd(w)) && (this.separated(i) || w.startsWith('و') || LABEL.has(w) && this.ctx.tokens[i + 1]?.text === ':')
  }
  private readNow(i: number): boolean {
    const w = this.text(i)
    return NOW.has(w) || TURNED.has(w) || (/^[وب]?المره$/.test(w) && /^(?:دي|هذي|الجايه)$/.test(this.text(i + 1)))
  }
  private readAsks(i: number): boolean {
    const w = this.text(i)
    return ASK.test(w) || (ASKS_DELIVERY.test(w) && !/^(?:متوفر|متاح)$/.test(w)) || (w === 'سعر' && !/^\d/.test(this.ctx.tokens[i + 2]?.text ?? '') && this.separated(i) && (this.marks[i] as number) >= 0) || WANTS_TO_KNOW.test(w)
  }
  private denies(i: number): boolean {
    const w = this.text(i)
    const next = this.text(i + 1)
    if (/^و?من$/.test(w) && next === 'غير') return true
    // «invoice no 5561»
    if (w === 'no' && this.ctx.tokens[i + 1]?.kind !== 'word') return false
    if (DENY_VERB.test(w)) return !DENY_JOINED.test(w) && !WRONG.test(w)
    if (!DENY.has(withoutAnd(w)) && !DENY.has(w)) return false
    // «لا المنصورة» answers what came before; «لا ترسلونه», «لا ابي», «لا اليوم» deny what follows.
    if (w === 'لا' && !/^[تني]\p{L}{3,}/u.test(next) && !WANT.has(next) && !WANTS.test(next) && !/^(?:اليوم|النهارده|بكره|باكر|بكرا)$/.test(next)) return false
    // «٤٠٠ لا ٤٥٠», «لا الإجمالي ٤٥٠», «لا خليها ٣»: a no to what came before.
    return !DENIES_NOTHING.test(next) && !(w === 'لا' && (next === '' || LABEL.has(withoutAnd(next)) || CHANGED.has(next) || CHANGED_VERB.test(next)))
  }

  private paint(from: number, to: number, frame: Frame): void {
    for (let i = Math.max(0, from); i < Math.min(to, this.bits.length); i++) this.bits[i] = (this.bits[i] as number) | BIT[frame]
  }

  /** The end of a frame opened at i, unless a frame of the same kind already runs over it. */
  private reach(kind: string, i: number, from: number, stops: (k: number) => boolean): number {
    const running = this.until.get(kind) ?? -1
    if (i < running) return running
    let k = from
    while (k < this.bits.length && !this.bubble(k) && !stops(k)) k++
    this.until.set(kind, k)
    return k
  }

  /** «لو طلبت كده:», «الطلب السابق كان:»: the frame introduces everything that follows it, orders and labels included. */
  private introduces(i: number): number {
    for (let k = i; k < Math.min(this.bits.length, i + 9); k++) {
      if (this.ctx.tokens[k]?.kind === 'num' || (this.label(k) && k > i && this.ctx.tokens[k + 1]?.text === ':')) return -1
      if (this.is(k, /^:$/)) return LABEL.has(withoutAnd(this.text(k - 1))) ? -1 : k
      if (this.line(k) || this.is(k, /^[,;.!?]$/)) return -1
    }
    return -1
  }

  private bubbleEnd(i: number): number {
    let k = i
    while (k < this.bits.length && !this.bubble(k)) k++
    return k
  }

  private readBlocks(): void {
    const { ctx } = this
    for (const m of ctx.text.matchAll(FORWARD_MARK)) {
      const from = ctx.tokenAt(m.index)
      if (/^\s*>/.test(m[0])) {
        this.paint(from, ctx.tokenAt(m.index + m[0].length), 'reported')
        continue
      }
      // A forwarded text has no closing mark: it runs to the next bubble.
      let start = from
      while (start < ctx.tokens.length && (ctx.tokens[start] as Token).a < m.index + m[0].length) start++
      this.paint(start, this.bubbleEnd(start + 1), 'forwarded')
    }
    for (const m of ctx.text.matchAll(QUOTED)) if (/\s/.test(m[0].trim())) this.paint(ctx.tokenAt(m.index), ctx.tokenAt(m.index + m[0].length), 'reported')
    // An advert: a paragraph that opens with an offer before anybody asks for anything.
    let start = 0
    for (let k = 0; k <= ctx.tokens.length; k++) {
      if (k < ctx.tokens.length && !this.gap(k)) continue
      const slice = ctx.text.slice(ctx.tokens[start]?.a ?? 0, ctx.tokens[k]?.a ?? ctx.text.length)
      let cue = -1
      for (let i = start; i < k && cue < 0; i++) {
        if ((this.wants(i) && !/^[وف]?احجز/.test(this.text(i))) || this.label(i)) break
        // «خصم ٢٠٪ على …», «وفر ٥٠ جنيه»: only where it opens the paragraph; «الإجمالي بعد الخصم» is a bill.
        if (i === start && /^(?:خصم|خصومات|وفر|وفري|وفروا)$/.test(this.text(i))) cue = i
        // «عرض ٢ متر» is a width, «عندكم عرض» a question, «العرض لحد ٣١/١٢» still an advert.
        if (OFFER.test(this.text(i)) && !(ctx.tokens[i + 1]?.kind === 'num' && ctx.units.get(this.text(i + 2))?.unit.dimension === 'length')) cue = i
      }
      const pair = cue < 0 ? OFFER_PAIR.exec(slice) : null
      if (cue >= 0 || pair) {
        let end = start
        let lines = 0
        while (end < k && !(this.wants(end) && lines > 0 && this.separated(end))) {
          if (this.line(end) || this.is(end, /^[.!?]$/)) lines++
          end++
        }
        this.paint(start, end, 'offer')
      }
      while (k < ctx.tokens.length && this.line(k + 1)) k++
      start = k + (this.line(k) ? 1 : 0)
    }
  }

  private readFrames(): void {
    const n = this.bits.length
    for (let i = 0; i < n; i++) {
      const w = this.text(i)
      if (w === '') continue
      const next = this.text(i + 1)
      const intro = this.introduces(i)

      if (this.wants(i) || (/^و?(?:ال)?(?:طلب|اوردر)$/.test(w) && (this.ctx.tokens[i + 1]?.text === ':' || this.ctx.tokens[i + 1]?.kind === 'num'))) {
        const to = this.reach('wanted', i, i, (k) => this.gap(k) || this.is(k, /^[.!?]$/))
        for (let k = i; k < to && !this.wanted[k]; k++) this.wanted[k] = 1
      }

      if ((IFS.has(w) || (/^حاله?$/.test(w) && this.text(i - 1) === 'في')) && !POLITE.test(next)) {
        // «لو مفيش …», «لو ينفع بكرة»: the rest of the sentence hangs on it all the same.
        this.paint(i, this.reach('conditional', i, i, (k) => intro < 0 && (this.gap(k) || this.is(k, /^[.!?]$/) || (this.line(k) && (this.label(k + 1) || this.wants(k + 1)) && !this.questionCloses(k + 1)))), 'conditional')
        // «هاخد ٢ برجر لو التوصيل ببلاش»: said after what hangs on it.
        // «يوصلوا بكرة لو ينفع» doubts the day, not the goods. «هات ٥ عيش ولو مفيش …» doubts neither.
        if (!this.separated(i) && w !== 'ولو' && this.text(i - 1) !== 'و') this.paint(ASK_SOFT.test(next) ? Math.max(this.back(i), i - 3) : this.back(i), i, 'conditional')
      }

      const pastPhrase = (PAST_WORD.test(w) && !NOW.has(w)) || (PAST_NOUN.test(w) && (PAST_WORD.test(next) || (next === 'اللي' && /^(?:فات|فاتت|قبل|قبله|قبلها|راح|راحت)$/.test(this.text(i + 2)))))
      const theirs = /^(?:طلب|جاب|اخد|اخذ)$/.test(w) && KIN.test(this.text(i - 1))
      // «رقمي 010… مش بيرن»
      const dead = /^(?:مقفول|اتقفل|اتسرق|ضاع)$/.test(w) || /^(?:بيرن|بيجمع|شغال|شغاله|شغالين)$/.test(w) && /^(?:مش|مو|ما)$/.test(this.text(i - 1)) && !IFS.has(this.text(i - 2)) && (this.marks[i] as number) < 0
      const wish = (this.wants(i + 1) || WANT.has(next)) && !PAST_NOUN.test(next)
      // «واتس 012… القديم 010…»: the word looks forward, to the second number.
      const forward = PAST_WORD.test(w) && this.ctx.tokens[i - 1]?.kind === 'num' && this.ctx.tokens[i + 1]?.kind === 'num'
      const repeats = REPEATS.has(this.text(i - 1)) || REPEATS.has(this.text(i - 2))
      // «كنت عايز ٢ برجر»: a polite order, or one that was given up. It is not told which.
      if (wish && /^و?كن(?:ت|ا)$/.test(w)) this.paint(i, this.reach('complaint', i, i + 2, (k) => this.gap(k) || this.is(k, /^[,;.!?]$/) || this.wants(k)), 'complaint')
      if ((pastPhrase || (PAST_VERB.test(w) && !wish) || theirs || dead) && !repeats && !(/^(?:طلبت|طلبنا|اخدت|اخذت|اخدنا|اشتريت)$/.test(w) && (this.bits[i] as number) & (BIT.conditional | BIT.asked))) {
        // «رقمي 010… اتسرق كلموني على 012…»: it says something of what stands before it, and nothing of what follows.
        if (!dead) this.paint(i, this.reach('previous', i, i + 1, (k) => {
          if (this.now(k) && k > i + 1) return true
          if (intro >= 0) return false
          if (k > i + 1 && this.wants(k)) return true
          return pastPhrase ? this.gap(k) || (this.is(k, /^[.!?]$/) && !this.separatedList(k)) : this.is(k, /^[.!?]$/) || this.gap(k) || (this.line(k) && this.label(k + 1))
        }), 'previous')
        // «العنوان القديم», «٣ بيتزا طلبتهم امبارح», «رقم 010 المقفول».
        if (!this.separated(i) && !forward) this.paint(this.back(i), i, 'previous')
      }

      // «عندي ٢ شاحن»: what the writer has, not what they want.
      const owns = /^و?(?:عندي|عندنا|معايا|معي)$/.test(w) && (this.ctx.tokens[i + 1]?.kind === 'num' || NUMBER_WORDS.has(next))
      if (SAID.test(w) && w !== 'قلت' || owns || (WRONG.test(w) && !DENY.has(this.text(i - 1)) && this.text(i - 1) !== 'غير')) {
        const frame = SAID.test(w) && !owns ? 'reported' : 'complaint'
        this.paint(i, this.reach(frame, i, i + 1, (k) => this.gap(k) || this.is(k, /^[.!?]$/) || this.wants(k) || this.now(k) || (this.separated(k) && this.label(k)) || (/^و?انا$/.test(this.text(k)) && this.separated(k))), frame)
        if (frame === 'complaint' && !this.label(this.back(i))) this.paint(this.back(i), i, frame)
      }
      if (WANTS_TO_UNDO.test(w) && WANT.has(withoutAnd(this.text(i - 1)))) this.paint(i, this.reach('complaint', i, i, (k) => this.gap(k) || this.is(k, /^[.!?]$/)), 'complaint')

      if (this.denies(i)) {
        let k = i + (next === 'غير' ? 2 : 1)
        // «مش عايز», «ما ابي»: the wish itself is what is denied.
        if (WANT.has(this.text(k)) || WANTS.test(this.text(k))) k++
        // «بدون بصل و٣ بيتزا»: what is left out is one thing, and the list goes on after it.
        const without = next === 'غير' || /^و?(?:بدون|بلا|ماعدا)$/.test(w)
        const listGoesOn = (j: number): boolean => {
          const word = this.text(j)
          if (!word.startsWith('و') || word === 'ولا') return false
          if (/^و(?:علي|الي|التوصيل|توصيل|العنوان|عنوان|الاسم)/.test(word)) return true
          const rest = word.slice(1)
          return without && (rest === '' ? this.ctx.tokens[j + 1]?.kind === 'num' || NUMBER_WORDS.has(this.text(j + 1)) : NUMBER_WORDS.has(rest) || this.ctx.units.has(rest))
        }
        this.paint(i, this.reach('negated', i, k, (j) => listGoesOn(j) || this.line(j) || this.is(j, /^[,;.!?]$/) || /^(?:بس|لكن|ولكن|انما|وانا|ده|دي|هذا|هذي)$/.test(this.text(j)) || this.wants(j) || this.now(j) || (this.label(j) && this.text(j).startsWith('و'))), 'negated')
      }
    }
  }

  /** A list that goes on over full stops: the next line opens neither with a label nor with a wish. */
  private separatedList(k: number): boolean {
    return !this.label(k + 1) && !this.wants(k + 1) && (this.ctx.tokens[k + 1]?.kind === 'num' || this.line(k + 1))
  }

  /** Start of the clause that token i closes. */
  private back(i: number): number {
    return this.backs[i] as number
  }

  /** Whether a question mark ahead closes what began before token k, and not a question of its own. */
  private questionCloses(k: number): boolean {
    const mark = this.marks[k] ?? -1
    if (mark < 0) return false
    let own = this.ownQuestion.get(mark)
    if (!own) {
      let last = mark
      while (last > 0 && !this.line(last - 1) && !this.is(last - 1, /^[,;.!?]$/)) last--
      own = { last, hard: this.anyIn(last, mark, (j) => this.asks(j)), soft: this.anyIn(last, mark, (j) => ASK_SOFT.test(this.text(j))) }
      this.ownQuestion.set(mark, own)
    }
    return !own.hard && !(own.soft && own.last > k)
  }
  private anyIn(from: number, to: number, test: (k: number) => boolean): boolean {
    for (let k = from; k < to; k++) if (test(k)) return true
    return false
  }

  /** Back over a list without an owner: lines and commas, up to a clause that orders, labels or ends something. */
  private listBefore(i: number, blank: boolean): number {
    let from = this.back(i)
    if (this.wanted[from] || this.anyIn(from, i, (k) => this.wants(k))) return from
    while (from > 0 && !this.in(from - 1, 'asked')) {
      let end = from - 1
      if (this.is(end, /^[.!?]$/) || this.ctx.taken[end] === 2) break
      if (this.line(end) && this.line(end - 1)) {
        if (!blank) break
        while (end > 0 && this.line(end - 1)) end--
      }
      const start = this.back(end)
      if (start >= from || this.wanted[start] || this.anyIn(start, end, (k) => this.wants(k) || this.label(k))) break
      from = start
    }
    return from
  }

  private readQuestions(): void {
    const n = this.bits.length
    for (let i = 0; i < n; i++) {
      if (!this.asks(i)) continue
      const intro = this.introduces(i)
      const mark = this.marks[i] as number
      if (this.in(i, 'asked') && this.in(i - 1, 'asked') && intro < 0) continue
      let k = i + 1
      while (k < n && !this.bubble(k)) {
        if (this.is(k, /^\?$/)) break
        if (intro < 0) {
          if (this.gap(k) || this.is(k, /^[.!]$/)) break
          const opens = this.wants(k) || (this.separated(k) && this.label(k))
          if (opens && !(mark > k && this.questionCloses(k))) break
        }
        k++
      }
      this.paint(i, k, 'asked')
      // «رقمي 010… عندكم برجر؟»: a value with a label of its own is not what is asked about.
      const start = PRICE_ASK.test(this.text(i)) ? this.listBefore(i, false) : this.back(i)
      if (!this.label(start)) this.paint(start, i, 'asked')
    }
    for (let q = 0; q < n; q++) {
      if (!this.is(q, /^\?$/)) continue
      let last = q
      while (last > 0 && !this.line(last - 1) && !this.is(last - 1, /^[,;.!?]$/) && this.ctx.taken[last - 1] !== 2) last--
      const said = [...Array(q - last).keys()].map((k) => this.text(last + k)).filter(Boolean)
      // «ده لسه شغال؟», «العرض ساري؟»: asks about what stands above it.
      if (said.length > 0 && said.length <= 7 && said.some((w) => DEICTIC.has(w) || w === 'لسه') && said.some((w) => STILL.has(w))) {
        this.paint(this.listBefore(last, true), q, 'asked')
        continue
      }
      if (this.anyIn(last, q, (k) => this.asks(k))) continue
      const tag = said.length > 0 && said.every((w) => TAG.has(w))
      let from = last
      // With no word that asks, the mark is about its whole line; a wish earlier in the line stays a wish.
      while (from > 0 && !this.line(from - 1) && !this.is(from - 1, /^[.!?]$/) && this.ctx.taken[from - 1] !== 2) from--
      const soft = this.anyIn(last, q, (k) => ASK_SOFT.test(this.text(k)))
      this.paint(!tag && last > from && (soft || this.anyIn(from, last, (k) => this.wants(k) || this.label(k))) ? last : from, q, 'asked')
    }
  }

  /** «زود واحد»: a number and nothing that it counts. */
  private bareNumber(i: number): boolean {
    const after = this.ctx.tokens[i + 1]
    return (this.ctx.tokens[i]?.kind === 'num' || NUMBER_WORDS.has(this.text(i))) && (after?.kind !== 'word' || /^(?:كمان|بس|تاني|زياده)$/.test(after.text))
  }

  private readChanges(): number {
    let cancelled = -1
    for (let i = 0; i < this.bits.length; i++) {
      const w = this.text(i)
      if (w === '') continue
      const next = this.text(i + 1)
      if (CHANGED.has(w) || /^محتاره?$/.test(w) || (/^متاكده?$/.test(w) && DENY.has(this.text(i - 1))) || (/^و?(?:زود|زودوا|زودي|ضيف|ضيفوا|نقص|نقصوا)$/.test(w) && this.bareNumber(i + 1)) || (/^اقولك/.test(w) && /^و?لا$/.test(this.text(i - 1))) || CHANGED_VERB.test(w) || (w === 'لا' && i > 0 && (this.separated(i) || this.ctx.tokens[i + 1]?.kind === 'punct') && !/^ت/.test(next) && !DENIES_NOTHING.test(next))) this.changes.push(i)
      if ((CANCEL.test(w) || (/^(?:عايز|عايزه|ابي|ابغي|عاوز)$/.test(w) && DENY.has(this.text(i - 1)))) && (WHOLE.test(next) || (next === '' && this.ctx.word(i + 1) === '' && !/^\d/.test(this.ctx.tokens[i + 1]?.text ?? '')))) cancelled = i
    }
    return cancelled
  }

  /** What the frames around tokens [from, to) allow. */
  over(from: number, to: number): Standing {
    let bits = 0
    for (let i = from; i < to; i++) bits |= this.bits[i] ?? 0
    const all = VERDICT.filter((v) => bits & BIT[v.frame])
    const worst = all.find((v) => v.max === 'unsure') ?? all[0]
    return { max: worst?.max ?? 'certain', reason: worst?.reason ?? null, yields: all.some((v) => v.yields) }
  }
  /** Whether the frame was opened anywhere before token i. */
  after(i: number, frame: Frame): boolean {
    const first = (this.firstOf[frame] ??= this.bits.findIndex((b) => (b & BIT[frame]) !== 0))
    return first >= 0 && first < i
  }
  private readonly firstOf: Partial<Record<Frame, number>> = {}
  wantsAfter(i: number): boolean {
    return this.anyIn(i, this.bits.length, (k) => this.wants(k))
  }
  in(i: number, frame: Frame): boolean {
    return ((this.bits[i] ?? 0) & BIT[frame]) !== 0
  }

  /**
   * Whether [from, to) can be told to be part of an order: its clause holds nothing but goods, numbers and small words up
   * to a wish or to its ends. A wish elsewhere in the clause is not enough: in «عيد ميلاد بنتي بكرة وعايز ٢ برجر» nobody
   * said that tomorrow is the day of delivery, and in «صاحبي طلب ٢ برجر وانا عايز ٣ بيتزا» the burgers are a friend's.
   */
  ordered(from: number, to: number, known: (i: number) => boolean): boolean {
    if (this.plainFor !== known) {
      this.plainFor = known
      this.plain = new Int8Array(this.bits.length).fill(-1)
    }
    const plain = (k: number): boolean => {
      if ((this.plain[k] as number) < 0) this.plain[k] = placed(k) ? 1 : 0
      return this.plain[k] === 1
    }
    const placed = (k: number): boolean => {
      const w = this.text(k)
      return w === '' || known(k) || isStop(w) || FILLER.has(w) || NUMBER_WORDS.has(w) || SMALL.has(withoutAnd(w)) || this.ctx.units.has(w)
    }
    const edge = (k: number): boolean => k < 0 || k >= this.bits.length || this.line(k) || this.is(k, /^[,;.!?:+]$/) || this.ctx.taken[k] === 2
    for (let k = from - 1; !edge(k); k--) {
      if (this.wants(k)) return true
      if (!plain(k)) return false
    }
    for (let k = to; !edge(k); k++) {
      if (this.wants(k)) return true
      if (!plain(k)) return false
    }
    return true
  }
  private plainFor: ((i: number) => boolean) | null = null
  private plain = new Int8Array(0)

  /** For goods a wish before them carries over the words in between: «عايز للعيال ٢ برجر». */
  listed(from: number, to: number, known: (i: number) => boolean): boolean {
    return this.wanted[from] === 1 || this.ordered(from, to, known)
  }
}

/** Greetings, thanks and forms of address: they stand in an order and say nothing about it. */
const SMALL = words('ان شا شاالله انشالله انشاالله باذن الله السلام سلام عليكم ورحمه رحمه الله وبركاته بركاته اهلا مرحبا هلا هاي الو الخير النور يا فندم استاذ حضرتك انا معاك معاكي معك فضلك سمحت سمحتوا تكرمت امكن شكرا جزيلا وايضا ايضا كمان وكمان عدد مقاس موديل لون رقم الموافق بالظبط فقط حياكم الله تسلم تسلمي طلبي الاوردر التوريد التوصيل الدفع نقدا كاش لارج ميديم سمول كبير كبيره صغير صغيره وسط التسليم الاستلام استلام تسليم الموعد موعد المعاد hi hello')
